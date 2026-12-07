/**
 * Every management action, in one place. The MCP server and the REST API are thin wrappers around these.
 */
const botConfig = require('../lib/botConfig');
const chatLog = require('../lib/chatLog');
const runtime = require('../lib/runtime');
const autoReply = require('../lib/autoReply');
const ai = require('../lib/ai');

/** Accept "254712345678", "+254 712 345 678", "254712345678@s.whatsapp.net", "1203...@g.us". */
function toJid(to) {
    const s = String(to || '').trim();
    if (!s) throw new Error('Missing chat / phone number');
    if (s.includes('@')) return s;
    const digits = s.replace(/[^0-9]/g, '');
    if (digits.length < 7) throw new Error(`"${to}" is not a valid phone number (use full international format, e.g. 254712345678)`);
    return `${digits}@s.whatsapp.net`;
}

const SETTINGS_MAP = {
    prefix: 'prefix',
    botName: 'botName',
    ownerNumber: 'ownerNumber',
    mode: 'mode',
    timezone: 'timezone',
    statusAutoView: 'status.autoView',
    statusAutoReact: 'status.autoReact',
    statusEmoji: 'status.emoji',
    statusRandomEmoji: 'status.randomEmoji',
    statusEmojiList: 'status.emojiList',
    statusIgnore: 'status.ignore',
    antiDelete: 'antiDelete.enabled',
    antiDeleteSendTo: 'antiDelete.sendTo',
    antiViewOnce: 'antiViewOnce.enabled',
    antiViewOnceSendTo: 'antiViewOnce.sendTo',
    alwaysOnline: 'alwaysOnline',
    alwaysTyping: 'presence.typing',
    alwaysRecording: 'presence.recording',
    autoRead: 'presence.autoRead',
    antiCall: 'antiCall.enabled',
    antiCallBlock: 'antiCall.block',
    antiCallMessage: 'antiCall.message',
    autoReplyMessage: 'autoReply.message',
    autoReplyMessageEveryHours: 'autoReply.messageEveryHours',
    autoReply: 'autoReply.enabled',
    autoReplyMode: 'autoReply.mode',
    autoReplyGroups: 'autoReply.groups',
    autoReplyCooldownSeconds: 'autoReply.cooldownSeconds',
    humanTakeoverMinutes: 'autoReply.humanTakeoverMinutes',
    autoReplyTyping: 'autoReply.typing',
    autoReplyReadMessages: 'autoReply.readMessages',
    autoReplyIgnore: 'autoReply.ignore',
    autoReplyOnly: 'autoReply.only',
    agentAckMessage: 'autoReply.agentAckMessage',
    agentFallbackSeconds: 'autoReply.agentFallbackSeconds',
    autoReplyErrorMessage: 'autoReply.errorMessage',
    understandMedia: 'autoReply.understandMedia',
    webhookUrl: 'webhook.url',
    webhookSecret: 'webhook.secret'
};

function validateSettings(s) {
    if (s.prefix !== undefined && (!s.prefix || /\s/.test(s.prefix) || s.prefix.length > 3)) throw new Error('Prefix must be 1-3 characters with no spaces');
    if (s.autoReplyMode !== undefined && !['ai', 'agent', 'keywords', 'message'].includes(s.autoReplyMode)) throw new Error('autoReplyMode must be ai, agent, keywords or message');
    if (s.alwaysTyping && s.alwaysRecording) throw new Error('Choose either always typing or always recording, not both');
    if (s.mode !== undefined && !['public', 'private'].includes(s.mode)) throw new Error('mode must be public or private');
    for (const k of ['antiDeleteSendTo', 'antiViewOnceSendTo']) if (s[k] !== undefined && !['owner', 'chat'].includes(s[k])) throw new Error(`${k} must be owner or chat`);
    if (s.ownerNumber !== undefined) s.ownerNumber = String(s.ownerNumber).replace(/[^0-9]/g, '');
}

const actions = {
    status() {
        const st = runtime.state;
        const cfg = botConfig.get();
        return {
            botName: cfg.botName,
            connection: st.connection,
            user: st.user ? { id: st.user.id, name: st.user.name } : null,
            pairingCodeAvailable: !!st.pairingCode,
            uptimeSeconds: Math.round((Date.now() - st.startedAt) / 1000),
            connectedAt: st.connectedAt ? new Date(st.connectedAt).toISOString() : null,
            stats: st.stats,
            prefix: cfg.prefix,
            autoReply: { enabled: cfg.autoReply.enabled, mode: cfg.autoReply.mode },
            activeBusiness: cfg.activeBusiness,
            pendingMessages: chatLog.listPending(1000).length,
            ai: { provider: botConfig.getAiSettings().provider, model: botConfig.getAiSettings().model, hasKey: !!botConfig.getAiSettings().apiKey }
        };
    },

    getSettings() { return botConfig.getPublic(); },

    updateSettings(s) {
        validateSettings(s);
        const changed = [];
        for (const [k, v] of Object.entries(s)) {
            if (v === undefined || !SETTINGS_MAP[k]) continue;
            botConfig.set(SETTINGS_MAP[k], v);
            changed.push(k);
        }
        if (s.mode) {
            // keep the legacy public/private flag in sync
            try {
                const fs = require('fs');
                const p = require('path').join(__dirname, '../data/messageCount.json');
                const d = JSON.parse(fs.readFileSync(p, 'utf8'));
                d.isPublic = s.mode === 'public';
                fs.writeFileSync(p, JSON.stringify(d, null, 2));
            } catch { }
        }
        return { changed, settings: botConfig.getPublic() };
    },

    setAi({ provider, apiKey, model, baseUrl, maxTokens, temperature, historyLength, effort, vision, transcriptionProvider, transcriptionApiKey, transcriptionModel }) {
        const patch = {};
        if (vision !== undefined) patch.vision = vision;
        const tr = {};
        if (transcriptionProvider !== undefined) tr.provider = transcriptionProvider;
        if (transcriptionApiKey !== undefined) tr.apiKey = transcriptionApiKey;
        if (transcriptionModel !== undefined) tr.model = transcriptionModel;
        if (Object.keys(tr).length) patch.transcription = tr;
        if (provider) patch.provider = provider.toLowerCase();
        if (apiKey !== undefined) patch.apiKey = apiKey;
        if (model !== undefined) patch.model = model;
        if (baseUrl !== undefined) patch.baseUrl = baseUrl;
        if (maxTokens !== undefined) patch.maxTokens = maxTokens;
        if (temperature !== undefined) patch.temperature = temperature;
        if (historyLength !== undefined) patch.historyLength = historyLength;
        if (effort !== undefined) patch.effort = effort;
        if (patch.provider && model === undefined && patch.provider !== botConfig.get().ai.provider) patch.model = '';
        botConfig.update({ ai: patch });
        return botConfig.getPublic().ai;
    },

    listBusinesses() {
        const c = botConfig.get();
        return {
            activeBusiness: c.activeBusiness,
            businesses: Object.values(c.businesses).map(b => ({ id: b.id, name: b.name, faqs: (b.faqs || []).length, hoursEnabled: !!b.hours?.enabled, instructions: (b.instructions || '').slice(0, 200) })),
            chatAssignments: c.chatBusiness
        };
    },

    getBusiness(id) {
        const b = botConfig.get().businesses[id || botConfig.get().activeBusiness];
        if (!b) throw new Error(`No business "${id}"`);
        return b;
    },

    upsertBusiness(b) { return botConfig.upsertBusiness(b); },

    deleteBusiness(id) { if (!botConfig.deleteBusiness(id)) throw new Error(`No business "${id}"`); return actions.listBusinesses(); },

    setActiveBusiness(id) {
        if (!botConfig.get().businesses[id]) throw new Error(`No business "${id}"`);
        botConfig.set('activeBusiness', id);
        return { activeBusiness: id };
    },

    assignBusiness(chat, businessId) {
        const jid = toJid(chat);
        const c = botConfig.get();
        if (businessId) {
            if (!c.businesses[businessId]) throw new Error(`No business "${businessId}"`);
            c.chatBusiness[jid] = businessId;
        } else delete c.chatBusiness[jid];
        botConfig.save();
        return { chat: jid, business: businessId || c.activeBusiness };
    },

    listChats(opts) { return chatLog.listChats(opts); },
    getMessages(chat, limit) { return chatLog.getMessages(toJid(chat), limit || 20); },
    listPending(limit) { return chatLog.listPending(limit || 50); },
    markHandled(idOrChat) {
        // a pending message id, otherwise a chat (all pending messages of that chat)
        const key = chatLog.isPending(idOrChat) ? idOrChat : toJid(idOrChat);
        return { resolved: chatLog.resolvePending(key) };
    },

    async reply(chat, text, quoteMessageId) {
        const sock = runtime.getSock();
        const sent = await autoReply.agentReply(sock, toJid(chat), text, { quotedId: quoteMessageId });
        return { sent: true, messageId: sent?.key?.id, chat: toJid(chat) };
    },

    async sendMessage(to, text) {
        const sock = runtime.getSock();
        const jid = toJid(to);
        const sent = await autoReply.sendText(sock, jid, text, { simulateTyping: false });
        return { sent: true, messageId: sent?.key?.id, chat: jid };
    },

    async sendMedia(to, { url, type = 'image', caption = '', fileName, mimetype }) {
        const sock = runtime.getSock();
        const jid = toJid(to);
        const content = type === 'document'
            ? { document: { url }, fileName: fileName || 'file', mimetype: mimetype || 'application/octet-stream', caption }
            : type === 'audio' ? { audio: { url }, mimetype: mimetype || 'audio/mpeg' }
                : { [type]: { url }, caption };
        const sent = await sock.sendMessage(jid, content);
        if (sent) chatLog.record(sent);
        return { sent: true, messageId: sent?.key?.id, chat: jid };
    },

    async react(chat, messageId, emoji) {
        const sock = runtime.getSock();
        const jid = toJid(chat);
        const raw = chatLog.getRaw(messageId);
        const key = raw?.key || { remoteJid: jid, id: messageId, fromMe: false };
        await sock.sendMessage(jid, { react: { text: emoji, key } });
        return { reacted: true };
    },

    pauseChat(chat, minutes) { const jid = toJid(chat); botConfig.pauseChat(jid, minutes || 0); return { chat: jid, paused: true, minutes: minutes || 'until resumed' }; },
    resumeChat(chat) { const jid = toJid(chat); botConfig.resumeChat(jid); return { chat: jid, paused: false }; },

    async draftReply(chat, text) {
        const jid = chat ? toJid(chat) : null;
        const business = botConfig.getBusinessForChat(jid);
        const turns = jid ? ai.getHistory(jid) : [];
        if (text) turns.push({ role: 'user', content: text });
        const draft = await ai.generate({ system: autoReply.buildSystemPrompt(business, { jid, isGroup: !!jid?.endsWith('@g.us') }), turns });
        return { business: business.id, draft };
    },

    // ---- linking ------------------------------------------------------------------------------
    linkInfo(withQrImage) { return runtime.linkInfo({ withQrImage }); },
    async requestPairingCode(number) {
        const code = await runtime.requestPairing(number);
        return { pairingCode: code, howTo: 'WhatsApp → Settings → Linked devices → Link a device → Link with phone number instead → enter the code' };
    },

    /** Log the bot out of WhatsApp; the session is wiped and a new QR / pairing code becomes available. */
    async unlink() {
        const sock = runtime.getSock();
        await sock.logout().catch(() => { });
        return { ok: true, message: 'Unlinked. A new QR code will appear in a few seconds.' };
    },

    /** Send one message to every group the bot is in, one by one with a pause (runs in the background). */
    async broadcastGroups({ text, delaySeconds = 4 } = {}) {
        if (!text || !String(text).trim()) throw new Error('text is required');
        if (runtime.state.broadcast?.running) throw new Error('A broadcast is already running');
        const sock = runtime.getSock();
        const groups = Object.values(await sock.groupFetchAllParticipating())
            .filter(g => !(g.announce && !g.participants?.find(p => p.id?.split(':')[0].split('@')[0] === sock.user.id.split(':')[0] && p.admin)));
        const b = runtime.state.broadcast = { running: true, total: groups.length, sent: 0, failed: 0, startedAt: new Date().toISOString(), text: String(text).slice(0, 200) };
        const wait = Math.max(2, Math.min(60, Number(delaySeconds) || 4)) * 1000;
        (async () => {
            for (const g of groups) {
                try { await sock.sendMessage(g.id, { text: String(text) }); b.sent++; runtime.bump('broadcastsSent'); } catch { b.failed++; }
                await new Promise(r => setTimeout(r, wait));
            }
            b.running = false; b.finishedAt = new Date().toISOString();
        })();
        return { started: true, groups: groups.length, secondsEstimate: Math.round(groups.length * wait / 1000) };
    },
    broadcastStatus() { return runtime.state.broadcast || { running: false, total: 0, sent: 0, failed: 0 }; },

    /** SESSION_ID for hosts that wipe the disk (Heroku). Secret: gives full access to the WhatsApp account. */
    exportSession() {
        const fs = require('fs');
        const p = require('path').join(process.env.SESSION_DIR || './session', 'creds.json');
        if (!fs.existsSync(p)) throw new Error('Not linked yet: no creds.json');
        return { SESSION_ID: require('zlib').gzipSync(fs.readFileSync(p)).toString('base64') };
    },
    /** BOT_CONFIG for hosts that wipe the disk. Contains API keys: keep it secret. */
    exportConfig() { return { BOT_CONFIG: botConfig.exportConfig() }; },

    async getMessageMedia(messageId) {
        const msg = chatLog.getRaw(messageId);
        if (!msg) throw new Error('Message not found (media is only kept in memory since the last restart)');
        const media = await autoReply.extractMedia(msg);
        if (!media.image && media.transcript === undefined) throw new Error('This message has no image or voice note');
        return media;
    },

    clearMemory(chat) { ai.clearHistory(chat ? toJid(chat) : undefined); return { cleared: chat || 'all' }; }
};

module.exports = { actions, toJid, SETTINGS_MAP };
