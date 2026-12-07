/**
 * Multi-provider AI client used by the auto-reply engine.
 *  - anthropic : official @anthropic-ai/sdk
 *  - openai / groq / openrouter / deepseek / ollama / custom : OpenAI-compatible /chat/completions
 *  - gemini    : Google Generative Language API
 */
const axios = require('axios');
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

// ---- per-chat conversation memory ------------------------------------------------------------
const memory = new Map(); // chatId -> [{ role: 'user'|'assistant', content }]

function remember(chatId, role, content) {
    if (!chatId || !content) return;
    const limit = Math.max(2, botConfig.getAiSettings().historyLength || 16);
    const arr = memory.get(chatId) || [];
    arr.push({ role, content: String(content).slice(0, 4000) });
    while (arr.length > limit) arr.shift();
    memory.set(chatId, arr);
    if (memory.size > 2000) memory.delete(memory.keys().next().value); // bound memory
}

function getHistory(chatId) { return [...(memory.get(chatId) || [])]; }
function clearHistory(chatId) { chatId ? memory.delete(chatId) : memory.clear(); }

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

async function callAnthropic(s, system, turns) {
    const client = getAnthropic(s.apiKey, s.baseUrl);
    const req = {
        model: s.model,
        max_tokens: s.maxTokens || 2048,
        system,
        messages: turns
    };
    // Chat replies do well at low effort; it keeps replies fast and cheap.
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

async function callOpenAICompat(s, system, turns) {
    const base = (s.baseUrl || OPENAI_COMPAT_BASES[s.provider] || '').replace(/\/$/, '');
    if (!base) throw new Error(`No base URL for provider "${s.provider}". Set ai.baseUrl.`);
    const headers = { 'Content-Type': 'application/json' };
    if (s.apiKey) headers.Authorization = `Bearer ${s.apiKey}`;
    const { data } = await axios.post(`${base}/chat/completions`, {
        model: s.model,
        messages: [{ role: 'system', content: system }, ...turns],
        max_tokens: s.maxTokens || 2048,
        temperature: s.temperature ?? 0.6
    }, { headers, timeout: 120000 });
    return (data.choices?.[0]?.message?.content || '').trim();
}

async function callGemini(s, system, turns) {
    const base = (s.baseUrl || 'https://generativelanguage.googleapis.com/v1beta').replace(/\/$/, '');
    const { data } = await axios.post(`${base}/models/${encodeURIComponent(s.model)}:generateContent`, {
        systemInstruction: { parts: [{ text: system }] },
        contents: turns.map(t => ({ role: t.role === 'assistant' ? 'model' : 'user', parts: [{ text: t.content }] })),
        generationConfig: { temperature: s.temperature ?? 0.6, maxOutputTokens: s.maxTokens || 2048 }
    }, { headers: { 'Content-Type': 'application/json', 'x-goog-api-key': s.apiKey }, timeout: 120000 });
    return (data.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('').trim();
}

/**
 * Generate a reply.
 * @param {object} o
 * @param {string} o.system      system prompt (business instructions)
 * @param {Array}  o.turns       [{role, content}] conversation, last one is the user message
 * @param {object} [o.override]  override provider/model/apiKey for this call
 */
async function generate({ system, turns, override }) {
    const s = { ...botConfig.getAiSettings(), ...(override || {}) };
    if (!s.apiKey && !['ollama', 'custom'].includes(s.provider)) {
        const err = new Error(`No API key set for AI provider "${s.provider}". Use ${botConfig.getPrefix()}setai key <key> or set AI_API_KEY.`);
        err.code = 'no_key';
        throw err;
    }
    if (!s.model) throw new Error('No AI model set. Use setai model <model> or AI_MODEL.');
    const t = normalizeTurns(turns);
    if (!t.length) throw new Error('Nothing to reply to');
    try {
        if (s.provider === 'anthropic') return await callAnthropic(s, system, t);
        if (s.provider === 'gemini') return await callGemini(s, system, t);
        return await callOpenAICompat(s, system, t);
    } catch (e) {
        if (e instanceof Anthropic.AuthenticationError) e.message = 'Invalid Anthropic API key';
        else if (e instanceof Anthropic.RateLimitError) e.message = 'Anthropic rate limit hit, try again shortly';
        else if (e.response?.data) e.message = `${s.provider} error ${e.response.status}: ${JSON.stringify(e.response.data).slice(0, 300)}`;
        throw e;
    }
}

module.exports = { generate, remember, getHistory, clearHistory };
