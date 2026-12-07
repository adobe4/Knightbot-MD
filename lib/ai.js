/**
 * Multi-provider AI client used by the auto-reply engine.
 *  - anthropic : official @anthropic-ai/sdk
 *  - openai / groq / openrouter / deepseek / ollama / custom : OpenAI-compatible /chat/completions
 *  - gemini    : Google Generative Language API
 * Also: image understanding (vision) and voice-note transcription.
 */
const fs = require('fs');
const path = require('path');
const axios = require('axios');
const FormData = require('form-data');
const AnthropicSDK = require('@anthropic-ai/sdk');
const Anthropic = AnthropicSDK.default || AnthropicSDK;
const botConfig = require('./botConfig');

const OPENAI_COMPAT_BASES = {
    openai: 'https://api.openai.com/v1',
    groq: 'https://api.groq.com/openai/v1',
    openrouter: 'https://openrouter.ai/api/v1',
    deepseek: 'https://api.deepseek.com/v1',
    ollama: 'http://localhost:11434/v1'
};

// ---- per-chat conversation memory (persisted to DATA_DIR/ai_memory.json) ------------------------
const MEMORY_FILE = path.join(botConfig.DATA_DIR, 'ai_memory.json');
const memory = new Map(); // chatId -> [{ role: 'user'|'assistant', content }]
try { for (const [k, v] of Object.entries(JSON.parse(fs.readFileSync(MEMORY_FILE, 'utf8')))) memory.set(k, v); } catch { }
let memoryDirty = false;
function flush() {
    if (!memoryDirty) return;
    try { fs.writeFileSync(MEMORY_FILE, JSON.stringify(Object.fromEntries(memory))); memoryDirty = false; } catch (e) { console.error('ai memory save error:', e.message); }
}
setInterval(flush, 30000).unref();

function remember(chatId, role, content) {
    if (!chatId || !content) return;
    const limit = Math.max(2, botConfig.getAiSettings().historyLength || 16);
    const arr = memory.get(chatId) || [];
    arr.push({ role, content: String(content).slice(0, 4000) });
    while (arr.length > limit) arr.shift();
    memory.delete(chatId);
    memory.set(chatId, arr); // re-insert = most recent last
    if (memory.size > 2000) memory.delete(memory.keys().next().value);
    memoryDirty = true;
}

function getHistory(chatId) { return [...(memory.get(chatId) || [])].map(t => ({ ...t })); }
function clearHistory(chatId) { chatId ? memory.delete(chatId) : memory.clear(); memoryDirty = true; }

// Merge consecutive same-role turns and make sure the list starts with a user turn.
function normalizeTurns(turns) {
    const out = [];
    for (const t of turns) {
        if (!t.content) continue;
        const last = out[out.length - 1];
        if (last && last.role === t.role) last.content += `\n${t.content}`;
        else out.push({ role: t.role, content: t.content });
    }
    while (out.length && out[0].role !== 'user') out.shift();
    return out;
}

// ---- providers -------------------------------------------------------------------------------
let anthropicClient = null;
let anthropicKey = null;
function getAnthropic(apiKey, baseUrl) {
    if (!anthropicClient || anthropicKey !== apiKey + (baseUrl || '')) {
        anthropicClient = new Anthropic({ apiKey, ...(baseUrl ? { baseURL: baseUrl } : {}), timeout: 120000 });
        anthropicKey = apiKey + (baseUrl || '');
    }
    return anthropicClient;
}

const FALLBACK_MODELS = /^claude-(fable-5-[12]|opus-5(-5)?|sonnet-5-5)$/; // models that accept server-side fallbacks
const EFFORT_MODELS = /^claude-(fable|mythos|opus-5|opus-4-[5-8]|sonnet-5|sonnet-4-6|haiku-5)/;

// images: [{ mime, data(base64) }] are attached to the LAST user turn
async function callAnthropic(s, system, turns, images) {
    const client = getAnthropic(s.apiKey, s.baseUrl);
    const messages = turns.map(t => ({ role: t.role, content: t.content }));
    if (images.length) {
        const last = messages[messages.length - 1];
        last.content = [
            ...images.map(i => ({ type: 'image', source: { type: 'base64', media_type: i.mime, data: i.data } })),
            { type: 'text', text: last.content }
        ];
    }
    const req = { model: s.model, max_tokens: s.maxTokens || 2048, system, messages };
    if (EFFORT_MODELS.test(s.model)) req.output_config = { effort: s.effort || 'low' };
    if (FALLBACK_MODELS.test(s.model) && !s.baseUrl) {
        req.betas = ['server-side-fallback-2026-07-01'];
        req.fallbacks = 'default';
    }
    const res = req.betas ? await client.beta.messages.create(req) : await client.messages.create(req);
    if (res.stop_reason === 'refusal') {
        const err = new Error(`AI declined to answer (${res.stop_details?.category || 'refusal'})`);
        err.code = 'refusal';
        throw err;
    }
    return res.content.filter(b => b.type === 'text').map(b => b.text).join('\n').trim();
}

function openAIBase(s) {
    const base = (s.baseUrl || OPENAI_COMPAT_BASES[s.provider] || '').replace(/\/$/, '');
    if (!base) throw new Error(`No base URL for provider "${s.provider}". Set ai.baseUrl.`);
    return base;
}

async function callOpenAICompat(s, system, turns, images) {
    const headers = { 'Content-Type': 'application/json' };
    if (s.apiKey) headers.Authorization = `Bearer ${s.apiKey}`;
    const messages = [{ role: 'system', content: system }, ...turns.map(t => ({ role: t.role, content: t.content }))];
    if (images.length) {
        const last = messages[messages.length - 1];
        last.content = [{ type: 'text', text: last.content }, ...images.map(i => ({ type: 'image_url', image_url: { url: `data:${i.mime};base64,${i.data}` } }))];
    }
    const { data } = await axios.post(`${openAIBase(s)}/chat/completions`, {
        model: s.model, messages, max_tokens: s.maxTokens || 2048, temperature: s.temperature ?? 0.6
    }, { headers, timeout: 120000 });
    return (data.choices?.[0]?.message?.content || '').trim();
}

async function callGemini(s, system, turns, images) {
    const base = (s.baseUrl || 'https://generativelanguage.googleapis.com/v1beta').replace(/\/$/, '');
    const contents = turns.map(t => ({ role: t.role === 'assistant' ? 'model' : 'user', parts: [{ text: t.content }] }));
    if (images.length) contents[contents.length - 1].parts.unshift(...images.map(i => ({ inline_data: { mime_type: i.mime, data: i.data } })));
    const { data } = await axios.post(`${base}/models/${encodeURIComponent(s.model)}:generateContent`, {
        systemInstruction: { parts: [{ text: system }] },
        contents,
        generationConfig: { temperature: s.temperature ?? 0.6, maxOutputTokens: s.maxTokens || 2048 }
    }, { headers: { 'Content-Type': 'application/json', 'x-goog-api-key': s.apiKey }, timeout: 120000 });
    return (data.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('').trim();
}

async function callProvider(s, system, turns, images) {
    if (s.provider === 'anthropic') return callAnthropic(s, system, turns, images);
    if (s.provider === 'gemini') return callGemini(s, system, turns, images);
    return callOpenAICompat(s, system, turns, images);
}

/**
 * Generate a reply.
 * @param {object} o
 * @param {string} o.system      system prompt (business instructions)
 * @param {Array}  o.turns       [{role, content}] conversation, last one is the user message
 * @param {Array}  [o.images]    [{ mime, data }] base64 images sent with the last user message
 * @param {object} [o.override]  override provider/model/apiKey for this call
 */
async function generate({ system, turns, images = [], override }) {
    const s = { ...botConfig.getAiSettings(), ...(override || {}) };
    if (!s.apiKey && !['ollama', 'custom'].includes(s.provider)) {
        const err = new Error(`No API key set for AI provider "${s.provider}". Use ${botConfig.getPrefix()}setai key <key> or set AI_API_KEY.`);
        err.code = 'no_key';
        throw err;
    }
    if (!s.model) throw new Error('No AI model set. Use setai model <model> or AI_MODEL.');
    const t = normalizeTurns(turns);
    if (!t.length) throw new Error('Nothing to reply to');
    const imgs = s.vision === false ? [] : images.slice(0, 4);
    try {
        try {
            return await callProvider(s, system, t, imgs);
        } catch (e) {
            // the model may not support images: answer from the text alone
            if (!imgs.length || e instanceof Anthropic.AuthenticationError || e.response?.status === 401) throw e;
            console.error('AI call with images failed, retrying without them:', e.message);
            return await callProvider(s, system, t, []);
        }
    } catch (e) {
        if (e instanceof Anthropic.AuthenticationError) e.message = 'Invalid Anthropic API key';
        else if (e instanceof Anthropic.RateLimitError) e.message = 'Anthropic rate limit hit, try again shortly';
        else if (e.response?.data) e.message = `${s.provider} error ${e.response.status}: ${JSON.stringify(e.response.data).slice(0, 300)}`;
        throw e;
    }
}

// ---- voice-note transcription ------------------------------------------------------------------
const TRANSCRIBE_DEFAULTS = { openai: 'whisper-1', groq: 'whisper-large-v3-turbo', gemini: 'gemini-2.0-flash' };

/** Pick a transcription provider + key. Returns null when none is available. */
function transcriptionSettings() {
    const main = botConfig.getAiSettings();
    const t = main.transcription || {};
    const want = (t.provider || 'auto').toLowerCase();
    if (want === 'off') return null;
    // explicit provider: its own key (config / TRANSCRIBE_API_KEY), else the main AI key if same provider, else its env key
    const keyFor = p =>
        (want !== 'auto' && (t.apiKey || process.env.TRANSCRIBE_API_KEY)) ||
        (main.provider === p ? main.apiKey : '') ||
        process.env[botConfig.PROVIDER_ENV_KEYS[p]] || '';
    const candidates = want === 'auto'
        ? [main.provider, 'groq', 'openai', 'gemini'].filter((p, i, a) => TRANSCRIBE_DEFAULTS[p] && a.indexOf(p) === i)
        : [want];
    for (const p of candidates) {
        const apiKey = keyFor(p);
        if (apiKey) return { provider: p, apiKey, model: t.model || TRANSCRIBE_DEFAULTS[p], baseUrl: p === main.provider && main.provider !== 'gemini' ? main.baseUrl : '' };
    }
    return null;
}

/** Transcribe audio (WhatsApp voice notes are ogg/opus). Returns text, or null if no provider is configured. */
async function transcribe(buffer, mime = 'audio/ogg') {
    const s = transcriptionSettings();
    if (!s) return null;
    const cleanMime = String(mime).split(';')[0] || 'audio/ogg';
    if (s.provider === 'gemini') {
        const { data } = await axios.post(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(s.model)}:generateContent`, {
            contents: [{ role: 'user', parts: [{ inline_data: { mime_type: cleanMime, data: buffer.toString('base64') } }, { text: 'Transcribe this voice message exactly, in its original language. Output only the transcript.' }] }]
        }, { headers: { 'Content-Type': 'application/json', 'x-goog-api-key': s.apiKey }, timeout: 120000 });
        return (data.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('').trim();
    }
    const form = new FormData();
    form.append('file', buffer, { filename: 'voice.ogg', contentType: cleanMime });
    form.append('model', s.model);
    const base = (s.baseUrl || OPENAI_COMPAT_BASES[s.provider]).replace(/\/$/, '');
    const { data } = await axios.post(`${base}/audio/transcriptions`, form, {
        headers: { ...form.getHeaders(), Authorization: `Bearer ${s.apiKey}` }, timeout: 120000, maxBodyLength: 30 * 1024 * 1024
    });
    return String(data.text || '').trim();
}

module.exports = { generate, transcribe, transcriptionSettings, remember, getHistory, clearHistory, flush };
