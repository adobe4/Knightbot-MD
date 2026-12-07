// AI provider request shapes, vision, transcription and fallbacks against a local mock server. Run: npm test
const path = require('path');
const fs = require('fs');
const http = require('http');
const assert = require('assert');
const repo = path.join(__dirname, '..');
process.env.DATA_DIR = fs.mkdtempSync(path.join(require('os').tmpdir(), 'bizbot-ai-'));
for (const k of ['AI_API_KEY', 'ANTHROPIC_API_KEY', 'OPENAI_API_KEY', 'GROQ_API_KEY', 'GEMINI_API_KEY', 'TRANSCRIBE_API_KEY', 'ANTHROPIC_BASE_URL']) delete process.env[k];
process.chdir(repo);
const botConfig = require('../lib/botConfig');
const ai = require('../lib/ai');

const seen = [];
let rejectImages = false;
const mock = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', c => chunks.push(c));
    req.on('end', () => {
        const raw = Buffer.concat(chunks);
        let body = {};
        try { body = JSON.parse(raw.toString() || '{}'); } catch { body = { multipart: raw.toString('latin1') }; }
        seen.push({ url: req.url, headers: req.headers, body });
        res.setHeader('Content-Type', 'application/json');
        const hasImage = JSON.stringify(body).includes('image');
        if (rejectImages && hasImage) { res.statusCode = 400; return res.end(JSON.stringify({ error: 'model does not support images' })); }
        if (req.url.includes('/audio/transcriptions')) return res.end(JSON.stringify({ text: 'nataka pizza mbili' }));
        if (req.url.includes('/chat/completions')) return res.end(JSON.stringify({ choices: [{ message: { content: 'openai-ok' } }] }));
        if (req.url.includes(':generateContent')) return res.end(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'gemini-ok' }] } }] }));
        if (req.url.includes('/v1/messages')) return res.end(JSON.stringify({ id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-opus-5-5', stop_reason: 'end_turn', content: [{ type: 'text', text: 'claude-ok' }], usage: { input_tokens: 1, output_tokens: 1 } }));
        res.statusCode = 404; res.end('{}');
    });
});

(async () => {
    await new Promise(r => mock.listen(0, r));
    const base = `http://127.0.0.1:${mock.address().port}`;
    const turns = [{ role: 'assistant', content: 'orphan' }, { role: 'user', content: 'a' }, { role: 'user', content: 'b' }];
    const images = [{ mime: 'image/jpeg', data: 'QUJD' }];

    botConfig.update({ ai: { provider: 'openai', apiKey: 'k1', model: 'gpt-x', baseUrl: base + '/v1', vision: true } });
    assert.equal(await ai.generate({ system: 'SYS', turns }), 'openai-ok');
    let s = seen.pop();
    assert.equal(s.headers.authorization, 'Bearer k1');
    assert.deepEqual(s.body.messages, [{ role: 'system', content: 'SYS' }, { role: 'user', content: 'a\nb' }]);
    await ai.generate({ system: 'SYS', turns, images });
    s = seen.pop();
    assert.equal(s.body.messages[1].content[1].image_url.url, 'data:image/jpeg;base64,QUJD');
    console.log('✔ OpenAI-compatible: text + image request shapes');

    rejectImages = true;
    assert.equal(await ai.generate({ system: 'SYS', turns, images }), 'openai-ok');
    rejectImages = false;
    assert.equal(seen.length, 2, 'first try with image, retry without');
    assert.equal(typeof seen.pop().body.messages[1].content, 'string');
    seen.length = 0;
    console.log('✔ model without vision: retries without the image');

    botConfig.update({ ai: { provider: 'gemini', apiKey: 'g1', model: 'gemini-x', baseUrl: base + '/v1beta' } });
    assert.equal(await ai.generate({ system: 'SYS', turns, images }), 'gemini-ok');
    s = seen.pop();
    assert.equal(s.headers['x-goog-api-key'], 'g1');
    assert.equal(s.body.systemInstruction.parts[0].text, 'SYS');
    assert.equal(s.body.contents[0].parts[0].inline_data.mime_type, 'image/jpeg');
    console.log('✔ Gemini: request shape with image');

    botConfig.update({ ai: { provider: 'anthropic', apiKey: 'a1', model: 'claude-opus-5-5', baseUrl: base } });
    assert.equal(await ai.generate({ system: 'SYS', turns, images }), 'claude-ok');
    s = seen.pop();
    assert.ok(s.headers['x-api-key'] === 'a1' || s.headers.authorization === 'Bearer a1');
    assert.equal(s.body.model, 'claude-opus-5-5');
    assert.deepEqual(s.body.output_config, { effort: 'low' });
    assert.equal(s.body.temperature, undefined, 'no sampling params for Anthropic');
    assert.equal(s.body.messages[0].content[0].type, 'image');
    assert.equal(s.body.messages[0].content[0].source.data, 'QUJD');
    console.log('✔ Anthropic SDK: request shape (effort low, no temperature, image block)');

    botConfig.update({ ai: { vision: false } });
    await ai.generate({ system: 'SYS', turns, images });
    assert.equal(typeof seen.pop().body.messages[0].content, 'string', 'vision off -> no image');
    console.log('✔ vision off');

    // transcription: Anthropic can't transcribe, so with no other key it is unavailable
    assert.equal(ai.transcriptionSettings(), null);
    assert.equal(await ai.transcribe(Buffer.from('x')), null);
    // explicit groq key
    botConfig.update({ ai: { transcription: { provider: 'groq', apiKey: 'gsk_1' } } });
    assert.deepEqual(ai.transcriptionSettings().provider, 'groq');
    // main provider openai (with base url) -> auto uses it
    botConfig.update({ ai: { provider: 'openai', apiKey: 'k1', baseUrl: base + '/v1', transcription: { provider: 'auto', apiKey: '' } } });
    const tr = ai.transcriptionSettings();
    assert.equal(tr.provider, 'openai'); assert.equal(tr.model, 'whisper-1');
    assert.equal(await ai.transcribe(Buffer.from('OggS fake audio'), 'audio/ogg; codecs=opus'), 'nataka pizza mbili');
    s = seen.pop();
    assert.ok(s.url.endsWith('/audio/transcriptions'));
    assert.match(s.headers['content-type'], /multipart\/form-data/);
    assert.match(s.body.multipart, /whisper-1/);
    botConfig.update({ ai: { transcription: { provider: 'off' } } });
    assert.equal(ai.transcriptionSettings(), null);
    console.log('✔ voice transcription: provider selection + Whisper request');

    botConfig.update({ ai: { provider: 'anthropic', apiKey: '', baseUrl: '' } });
    await assert.rejects(ai.generate({ system: 'S', turns }), /No API key/);
    console.log('✔ missing key error');

    mock.close();
    console.log('\nAI TESTS PASSED');
    process.exit(0);
})().catch(e => { console.error('FAILED:', e); process.exit(1); });
