/**
 * In-memory chat log + "inbox" used by the auto-reply engine, the REST API and the MCP server.
 * Keeps the last N messages per chat, a queue of messages waiting for an agent reply,
 * and the IDs of messages the bot itself sent (to detect when a human takes over a chat).
 */
const EventEmitter = require('events');
const fs = require('fs');
const path = require('path');
const botConfig = require('./botConfig');

const events = new EventEmitter();
events.setMaxListeners(50);

const MAX_PER_CHAT = 60;
const MAX_CHATS = 1000;
const MAX_PENDING = 500;
const PENDING_FILE = path.join(botConfig.DATA_DIR, 'pending.json');

const chats = new Map(); // jid -> { jid, name, isGroup, lastTs, unread, messages: [] }
const raw = new Map(); // messageId -> raw Baileys message (for quoting / reacting); bounded
let pending = new Map(); // messageId -> entry
const botSent = new Set();

const CHATS_FILE = path.join(botConfig.DATA_DIR, 'chatlog.json');

try {
    const saved = JSON.parse(fs.readFileSync(PENDING_FILE, 'utf8'));
    pending = new Map(saved.map(e => [e.id, e]));
} catch { }

// Chat history survives restarts (DATA_DIR/chatlog.json, saved every 30s and on shutdown)
try {
    for (const c of JSON.parse(fs.readFileSync(CHATS_FILE, 'utf8'))) chats.set(c.jid, c);
} catch { }
let chatsDirty = false;
function flush() {
    if (chatsDirty) {
        try { fs.writeFileSync(CHATS_FILE, JSON.stringify([...chats.values()])); chatsDirty = false; } catch (e) { console.error('chatlog save error:', e.message); }
    }
    try { fs.writeFileSync(PENDING_FILE, JSON.stringify([...pending.values()])); } catch { }
}
setInterval(() => { if (chatsDirty) flush(); }, 30000).unref();

let saveTimer = null;
function persistPending() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
        try { fs.writeFileSync(PENDING_FILE, JSON.stringify([...pending.values()])); } catch { }
    }, 1000);
}

function unwrap(m) {
    if (!m) return m;
    return m.ephemeralMessage?.message || m.viewOnceMessage?.message || m.viewOnceMessageV2?.message ||
        m.viewOnceMessageV2Extension?.message || m.documentWithCaptionMessage?.message || m.editedMessage?.message || m;
}

/** Best-effort text of any message type. */
function getText(message) {
    const m = unwrap(message?.message || message);
    if (!m) return '';
    return (
        m.conversation ||
        m.extendedTextMessage?.text ||
        m.imageMessage?.caption ||
        m.videoMessage?.caption ||
        m.documentMessage?.caption ||
        m.buttonsResponseMessage?.selectedDisplayText ||
        m.listResponseMessage?.title ||
        m.templateButtonReplyMessage?.selectedDisplayText ||
        m.interactiveResponseMessage?.body?.text ||
        m.pollCreationMessage?.name ||
        m.protocolMessage?.editedMessage?.conversation ||
        ''
    );
}

function getType(message) {
    const m = unwrap(message?.message || message) || {};
    const k = Object.keys(m).find(x => x !== 'messageContextInfo' && x !== 'senderKeyDistributionMessage') || 'unknown';
    return k.replace(/Message$/, '');
}

function describe(message) {
    const text = getText(message);
    const type = getType(message);
    if (['conversation', 'extendedText'].includes(type)) return text;
    const label = { image: '📷 image', video: '🎥 video', audio: '🎤 voice/audio', sticker: 'sticker', document: '📄 document', location: '📍 location', contact: '👤 contact', reaction: 'reaction' }[type] || type;
    return text ? `[${label}] ${text}` : `[${label}]`;
}

function record(msg, extra = {}) {
    try {
        const jid = msg.key?.remoteJid;
        if (!jid || jid === 'status@broadcast' || jid.endsWith('@newsletter')) return null;
        const type = getType(msg);
        if (['protocol', 'reaction', 'senderKeyDistribution'].includes(type)) return null;
        const entry = {
            id: msg.key.id,
            chatId: jid,
            sender: msg.key.fromMe ? 'me' : (msg.key.participant || jid),
            senderName: msg.key.fromMe ? 'me' : (msg.pushName || ''),
            fromMe: !!msg.key.fromMe,
            byBot: msg.key.fromMe ? botSent.has(msg.key.id) : false,
            type,
            text: describe(msg),
            timestamp: Number(msg.messageTimestamp || Math.floor(Date.now() / 1000)) * 1000,
            ...extra
        };
        let chat = chats.get(jid);
        if (!chat) {
            chat = { jid, name: '', isGroup: jid.endsWith('@g.us'), lastTs: 0, unread: 0, messages: [] };
            chats.set(jid, chat);
            if (chats.size > MAX_CHATS) chats.delete(chats.keys().next().value);
        }
        if (!entry.fromMe && msg.pushName && !chat.isGroup) chat.name = msg.pushName;
        if (chat.messages.some(m => m.id === entry.id)) return entry;
        chat.messages.push(entry);
        if (chat.messages.length > MAX_PER_CHAT) chat.messages.shift();
        chat.lastTs = entry.timestamp;
        chat.unread = entry.fromMe ? 0 : chat.unread + 1;
        chatsDirty = true;
        raw.set(entry.id, msg);
        if (raw.size > 3000) raw.delete(raw.keys().next().value);
        events.emit('message', entry);
        return entry;
    } catch (e) {
        console.error('chatLog.record error:', e.message);
        return null;
    }
}

function setChatName(jid, name) { const c = chats.get(jid); if (c && name && c.name !== name) { c.name = name; chatsDirty = true; } }

/** Replace a logged message's text (e.g. with a voice-note transcript). */
function annotate(jid, id, text) {
    const m = chats.get(jid)?.messages.find(x => x.id === id);
    if (m) { m.text = text; chatsDirty = true; }
}

function listChats({ limit = 30, onlyUnread = false } = {}) {
    return [...chats.values()]
        .filter(c => !onlyUnread || c.unread > 0)
        .sort((a, b) => b.lastTs - a.lastTs)
        .slice(0, limit)
        .map(c => ({
            jid: c.jid, name: c.name, isGroup: c.isGroup, unread: c.unread,
            lastMessage: c.messages[c.messages.length - 1]?.text?.slice(0, 120) || '',
            lastTs: new Date(c.lastTs).toISOString(),
            paused: botConfig.isChatPaused(c.jid),
            business: botConfig.get().chatBusiness[c.jid] || botConfig.get().activeBusiness
        }));
}

function getMessages(jid, limit = 20) {
    const c = chats.get(jid);
    if (!c) return [];
    c.unread = 0;
    return c.messages.slice(-limit);
}

function getRaw(id) { return raw.get(id); }

// ---- pending inbox (agent mode) ------------------------------------------------------------
function addPending(entry) {
    pending.set(entry.id, { ...entry, queuedAt: Date.now() });
    if (pending.size > MAX_PENDING) pending.delete(pending.keys().next().value);
    persistPending();
    events.emit('pending', entry);
}
function listPending(limit = 50) { return [...pending.values()].slice(0, limit); }
function isPending(id) { return pending.has(id); }
function resolvePending(idOrChat) {
    let n = 0;
    if (pending.delete(idOrChat)) n = 1;
    else for (const [id, e] of pending) if (e.chatId === idOrChat) { pending.delete(id); n++; }
    if (n) persistPending();
    return n;
}

// ---- bot-sent tracking ------------------------------------------------------------------------
function markBotSent(id) {
    if (!id) return;
    botSent.add(id);
    if (botSent.size > 5000) botSent.delete(botSent.values().next().value);
}
function isBotSent(id) { return botSent.has(id); }

module.exports = {
    events, flush, record, annotate, getText, getType, describe, unwrap, setChatName, listChats, getMessages, getRaw,
    addPending, listPending, isPending, resolvePending, markBotSent, isBotSent
};
