/**
 * Central, persisted bot configuration.
 *
 * Precedence (lowest -> highest):  built-in defaults  ->  environment variables  ->  data/botconfig.json
 * Everything changed from WhatsApp commands, the REST API or MCP is written to data/botconfig.json,
 * so it survives restarts on a VPS / Railway volume. On Heroku (ephemeral disk) use env vars for
 * anything that must survive a dyno restart.
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const settings = require('../settings');

const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(__dirname, '../data');
const CONFIG_PATH = path.join(DATA_DIR, 'botconfig.json');

const bool = (v, d) => (v === undefined || v === '' ? d : /^(1|true|on|yes)$/i.test(String(v)));
const num = (v, d) => (v === undefined || v === '' || isNaN(Number(v)) ? d : Number(v));

const DEFAULT_PROVIDER_MODELS = {
    anthropic: 'claude-opus-5-5',
    openai: 'gpt-4o-mini',
    gemini: 'gemini-2.0-flash',
    groq: 'llama-3.3-70b-versatile',
    openrouter: 'openrouter/auto',
    deepseek: 'deepseek-chat',
    ollama: 'llama3.1',
    custom: ''
};

const DEFAULT_BUSINESS = {
    id: 'default',
    name: process.env.BUSINESS_NAME || 'My Business',
    instructions: process.env.BUSINESS_INSTRUCTIONS ||
        'You are a friendly, professional customer-support assistant for this business on WhatsApp. ' +
        'Answer briefly (1-4 short sentences), be polite, and never invent prices, stock or policies you were not given. ' +
        'If you do not know something, say a human team member will follow up.',
    greeting: '',
    language: '',
    faqs: [], // [{ keywords: ['price','cost'], reply: 'Our prices start at ...', match: 'contains'|'exact' }]
    hours: {
        enabled: false,
        timezone: process.env.TIMEZONE || 'UTC',
        // 24h "HH:MM-HH:MM", empty string = closed all day
        schedule: { mon: '09:00-17:00', tue: '09:00-17:00', wed: '09:00-17:00', thu: '09:00-17:00', fri: '09:00-17:00', sat: '', sun: '' },
        awayMessage: 'Thanks for your message! We are currently closed and will reply during business hours.'
    }
};

function envDefaults() {
    const provider = (process.env.AI_PROVIDER || (process.env.ANTHROPIC_API_KEY ? 'anthropic' : process.env.OPENAI_API_KEY ? 'openai' : process.env.GEMINI_API_KEY ? 'gemini' : process.env.GROQ_API_KEY ? 'groq' : 'anthropic')).toLowerCase();
    return {
        prefix: process.env.PREFIX || '.',
        botName: process.env.BOT_NAME || settings.botName,
        ownerNumber: (process.env.OWNER_NUMBER || settings.ownerNumber || '').replace(/[^0-9]/g, ''),
        mode: process.env.MODE || 'public',
        timezone: process.env.TIMEZONE || 'UTC',

        status: {
            autoView: bool(process.env.AUTO_STATUS_VIEW, true),
            autoReact: bool(process.env.AUTO_STATUS_REACT, false),
            emoji: process.env.STATUS_EMOJI || '💚',
            randomEmoji: bool(process.env.STATUS_RANDOM_EMOJI, false),
            emojiList: ['💚', '❤️', '🔥', '😍', '👏', '💯', '🙌', '✨'],
            ignore: [] // numbers whose statuses should not be viewed/liked
        },

        antiDelete: { enabled: bool(process.env.ANTI_DELETE, false), sendTo: process.env.ANTI_DELETE_SEND_TO || 'owner' },
        antiViewOnce: { enabled: bool(process.env.ANTI_VIEWONCE, false), sendTo: process.env.ANTI_VIEWONCE_SEND_TO || 'owner' },
        alwaysOnline: bool(process.env.ALWAYS_ONLINE, false),
        // presence shown to people who message you, and auto-read for every chat
        presence: {
            typing: bool(process.env.ALWAYS_TYPING, false),
            recording: bool(process.env.ALWAYS_RECORDING, false),
            autoRead: bool(process.env.AUTO_READ, false)
        },
        antiCall: {
            enabled: bool(process.env.ANTI_CALL, false),
            block: bool(process.env.ANTI_CALL_BLOCK, false),
            message: process.env.ANTI_CALL_MESSAGE || 'Sorry, I can\'t take calls. Please send a message.'
        },

        autoReply: {
            enabled: bool(process.env.AUTO_REPLY, false),
            // ai       = the built-in AI (your API key) writes the replies
            // agent    = messages are queued for an external AI agent (MCP / REST / webhook) to answer
            // keywords = only FAQ keyword replies + away message, no AI
            // message  = one fixed message (autoReply.message), at most once per chat every messageEveryHours
            mode: process.env.AUTO_REPLY_MODE || 'ai',
            groups: bool(process.env.AUTO_REPLY_GROUPS, false), // in groups only when the bot is mentioned/replied to
            cooldownSeconds: num(process.env.AUTO_REPLY_COOLDOWN, 2),
            humanTakeoverMinutes: num(process.env.HUMAN_TAKEOVER_MINUTES, 30),
            typing: true,
            readMessages: true,
            ignore: [], // numbers / group ids never auto-replied
            only: [], // if not empty, ONLY these numbers / group ids are auto-replied
            agentAckMessage: process.env.AGENT_ACK_MESSAGE || '',
            agentFallbackSeconds: num(process.env.AGENT_FALLBACK_SECONDS, 0), // 0 = never; else built-in AI answers if agent is silent
            errorMessage: '',
            message: process.env.AUTO_REPLY_MESSAGE || 'Hi! Thanks for your message. I will get back to you soon.',
            messageEveryHours: num(process.env.AUTO_REPLY_MESSAGE_HOURS, 6),
            understandMedia: bool(process.env.UNDERSTAND_MEDIA, true) // transcribe voice notes + let the AI see images
        },

        ai: {
            provider,
            apiKey: '', // empty = use env (AI_API_KEY / ANTHROPIC_API_KEY / OPENAI_API_KEY / ...)
            model: process.env.AI_MODEL || '',
            baseUrl: process.env.AI_BASE_URL || '',
            maxTokens: num(process.env.AI_MAX_TOKENS, 2048),
            temperature: num(process.env.AI_TEMPERATURE, 0.6), // ignored by Anthropic (newest models reject sampling params)
            historyLength: num(process.env.AI_HISTORY, 16),
            effort: process.env.AI_EFFORT || 'low',
            vision: bool(process.env.AI_VISION, true), // send customer images to the AI (needs a vision model)
            transcription: {
                // auto = use the main provider if it can transcribe (openai, groq, gemini), else any TRANSCRIBE/GROQ/OPENAI/GEMINI key
                provider: process.env.TRANSCRIBE_PROVIDER || 'auto', // auto | openai | groq | gemini | off
                apiKey: '',
                model: process.env.TRANSCRIBE_MODEL || ''
            }
        },

        businesses: { default: DEFAULT_BUSINESS },
        activeBusiness: 'default',
        chatBusiness: {}, // { '2547xxxx@s.whatsapp.net': 'businessId' }
        pausedChats: {}, // { jid: untilTimestampMs } (0 = paused until resumed)

        webhook: { url: process.env.WEBHOOK_URL || '', secret: process.env.WEBHOOK_SECRET || '' }
    };
}

function isObj(o) { return o && typeof o === 'object' && !Array.isArray(o); }

function deepMerge(base, over) {
    if (!isObj(base) || !isObj(over)) return over === undefined ? base : over;
    const out = { ...base };
    for (const k of Object.keys(over)) {
        out[k] = isObj(base[k]) && isObj(over[k]) ? deepMerge(base[k], over[k]) : over[k];
    }
    return out;
}

function readJson(p, fallback) {
    try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return fallback; }
}

// One-time import of the legacy per-feature JSON files so existing installs keep their settings.
function legacyImport() {
    const legacy = {};
    const dataDir = path.join(__dirname, '../data');
    const as = readJson(path.join(dataDir, 'autoStatus.json'), null);
    if (as) legacy.status = { autoView: !!as.enabled, autoReact: !!as.reactOn };
    const ad = readJson(path.join(dataDir, 'antidelete.json'), null);
    if (ad && ad.enabled) legacy.antiDelete = { enabled: true };
    const ac = readJson(path.join(dataDir, 'anticall.json'), null);
    if (ac && ac.enabled) legacy.antiCall = { enabled: true, block: true };
    return legacy;
}

/** BOT_CONFIG env var = output of the .exportconfig command (gzip+base64). Used when there is no config file (Heroku). */
function fromEnvBackup() {
    const v = (process.env.BOT_CONFIG || '').trim();
    if (!v) return null;
    try {
        const zlib = require('zlib');
        let buf = Buffer.from(v, 'base64');
        try { buf = zlib.gunzipSync(buf); } catch { }
        const cfg = JSON.parse(buf.toString('utf8'));
        console.log('✅ Settings restored from BOT_CONFIG');
        return cfg;
    } catch (e) {
        console.error('❌ BOT_CONFIG is invalid, ignoring it:', e.message);
        return null;
    }
}

function exportConfig() {
    return require('zlib').gzipSync(Buffer.from(JSON.stringify(load()))).toString('base64');
}

let cache = null;

function load() {
    if (cache) return cache;
    const fileExists = fs.existsSync(CONFIG_PATH);
    const fileCfg = fileExists ? readJson(CONFIG_PATH, {}) : (fromEnvBackup() || legacyImport());
    cache = deepMerge(envDefaults(), fileCfg);
    if (!cache.businesses || !Object.keys(cache.businesses).length) cache.businesses = { default: DEFAULT_BUSINESS };
    if (!cache.businesses[cache.activeBusiness]) cache.activeBusiness = Object.keys(cache.businesses)[0];
    if (!fileExists) save();
    return cache;
}

function save() {
    try {
        fs.mkdirSync(path.dirname(CONFIG_PATH), { recursive: true });
        const tmp = CONFIG_PATH + '.tmp';
        fs.writeFileSync(tmp, JSON.stringify(cache, null, 2));
        fs.renameSync(tmp, CONFIG_PATH);
    } catch (e) {
        console.error('botConfig save error:', e.message);
    }
}

function get() { return load(); }

/** Deep-merge a partial object into the config and persist. Returns the new config. */
function update(partial) {
    load();
    cache = deepMerge(cache, partial || {});
    save();
    return cache;
}

/** Set a value by dotted path, e.g. set('status.emoji', '🔥') */
function set(dotted, value) {
    load();
    const keys = dotted.split('.');
    let o = cache;
    for (let i = 0; i < keys.length - 1; i++) {
        if (!isObj(o[keys[i]])) o[keys[i]] = {};
        o = o[keys[i]];
    }
    o[keys[keys.length - 1]] = value;
    save();
    return cache;
}

function getPrefix() { return load().prefix || '.'; }

const PROVIDER_ENV_KEYS = {
    anthropic: 'ANTHROPIC_API_KEY',
    openai: 'OPENAI_API_KEY',
    gemini: 'GEMINI_API_KEY',
    groq: 'GROQ_API_KEY',
    openrouter: 'OPENROUTER_API_KEY',
    deepseek: 'DEEPSEEK_API_KEY'
};

function getAiSettings() {
    const ai = load().ai;
    const provider = (ai.provider || 'anthropic').toLowerCase();
    const apiKey = ai.apiKey || process.env.AI_API_KEY || process.env[PROVIDER_ENV_KEYS[provider]] || '';
    return { ...ai, provider, apiKey, model: ai.model || DEFAULT_PROVIDER_MODELS[provider] || '' };
}

function maskKey(k) {
    if (!k) return '';
    return k.length <= 8 ? '****' : `${k.slice(0, 4)}…${k.slice(-4)}`;
}

/** Config safe to show to agents / chat: API keys and webhook secret are masked. */
function getPublic() {
    const c = JSON.parse(JSON.stringify(load()));
    const ai = getAiSettings();
    c.ai.apiKey = maskKey(ai.apiKey);
    c.ai.apiKeySource = load().ai.apiKey ? 'config' : (ai.apiKey ? 'env' : 'missing');
    c.ai.effectiveModel = ai.model;
    if (c.webhook.secret) c.webhook.secret = maskKey(c.webhook.secret);
    if (c.ai.transcription?.apiKey) c.ai.transcription.apiKey = maskKey(c.ai.transcription.apiKey);
    return c;
}

function getBusinessForChat(jid) {
    const c = load();
    const id = (jid && c.chatBusiness[jid]) || c.activeBusiness;
    return c.businesses[id] || c.businesses[c.activeBusiness] || Object.values(c.businesses)[0];
}

function upsertBusiness(biz) {
    load();
    const id = String(biz.id || biz.name || 'business').toLowerCase().trim().replace(/[^a-z0-9_-]+/g, '-').replace(/^-|-$/g, '') || 'business';
    const existing = cache.businesses[id] || { ...JSON.parse(JSON.stringify(DEFAULT_BUSINESS)), name: biz.name || id, faqs: [] };
    cache.businesses[id] = deepMerge(existing, { ...biz, id });
    save();
    return cache.businesses[id];
}

function deleteBusiness(id) {
    load();
    if (!cache.businesses[id]) return false;
    if (Object.keys(cache.businesses).length === 1) throw new Error('Cannot delete the only business profile');
    delete cache.businesses[id];
    for (const [jid, b] of Object.entries(cache.chatBusiness)) if (b === id) delete cache.chatBusiness[jid];
    if (cache.activeBusiness === id) cache.activeBusiness = Object.keys(cache.businesses)[0];
    save();
    return true;
}

function isChatPaused(jid) {
    const p = load().pausedChats[jid];
    if (p === undefined) return false;
    if (p === 0 || p > Date.now()) return true;
    delete cache.pausedChats[jid];
    save();
    return false;
}

function pauseChat(jid, minutes) {
    load();
    cache.pausedChats[jid] = minutes ? Date.now() + minutes * 60000 : 0;
    save();
}

function resumeChat(jid) {
    load();
    delete cache.pausedChats[jid];
    save();
}

function ownerJid() {
    const n = load().ownerNumber;
    return n ? `${n}@s.whatsapp.net` : null;
}

module.exports = {
    get, getPublic, update, exportConfig, PROVIDER_ENV_KEYS, set, save, getPrefix, getAiSettings, getBusinessForChat, upsertBusiness, deleteBusiness,
    isChatPaused, pauseChat, resumeChat, ownerJid, maskKey, DATA_DIR, CONFIG_PATH, DEFAULT_PROVIDER_MODELS
};
