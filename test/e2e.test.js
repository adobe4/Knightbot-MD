// End-to-end test with a fake WhatsApp socket (no real WhatsApp / AI calls). Run: npm test
const path = require('path');
const fs = require('fs');
const repo = path.join(__dirname, '..');
const dataDir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'bizbot-'));
process.env.DATA_DIR = dataDir;
process.env.API_TOKEN = 'test-token';
process.env.PORT = '38123';
process.env.OWNER_NUMBER = '15550001111';
process.chdir(repo);

const assert = require('assert');
const r = p => require(path.join(repo, p));
const runtime = r('lib/runtime');
const chatLog = r('lib/chatLog');
const ai = r('lib/ai');
const botConfig = r('lib/botConfig');
const autoReply = r('lib/autoReply');
const { handleBusinessCommand } = r('commands/business');

// stub the AI so no real API call is made
let aiCalls = [];
ai.generate = async ({ system, turns }) => { aiCalls.push({ system, turns }); return `AI says hi (${turns[turns.length - 1].content})`; };

const sent = [];
let idn = 0;
const sock = {
    user: { id: '15559998888:3@s.whatsapp.net', name: 'Bot' },
    sendMessage: async (jid, content, opts = {}) => {
        const id = opts.messageId || `BOT${++idn}`;
        chatLog.markBotSent(id);
        sent.push({ jid, content });
        return { key: { remoteJid: jid, id, fromMe: true }, message: content.text ? { conversation: content.text } : {}, messageTimestamp: Math.floor(Date.now() / 1000) };
    },
    readMessages: async () => { },
    presenceSubscribe: async () => { },
    sendPresenceUpdate: async () => { }
};
runtime.setSock(sock);
runtime.state.connection = 'open';

const mkMsg = (from, text, id) => ({ key: { remoteJid: from, id: id || `M${Math.random()}`, fromMe: false }, pushName: 'Alice', message: { conversation: text }, messageTimestamp: Math.floor(Date.now() / 1000) });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const CUST = '254700000001@s.whatsapp.net';

(async () => {
    const server = r('server/http').start();
    await sleep(300);
    const base = 'http://127.0.0.1:38123';
    const H = { Authorization: 'Bearer test-token', 'Content-Type': 'application/json' };

    // --- REST ---
    assert.equal((await fetch(base + '/health')).status, 200);
    assert.equal((await fetch(base + '/api/status')).status, 401, 'unauth must be 401');
    const st = await (await fetch(base + '/api/status', { headers: H })).json();
    assert.equal(st.connection, 'open');
    let res = await fetch(base + '/api/settings', { method: 'PATCH', headers: H, body: JSON.stringify({ prefix: 'has space' }) });
    assert.equal(res.status, 400, 'bad prefix rejected');
    res = await (await fetch(base + '/api/settings', { method: 'PATCH', headers: H, body: JSON.stringify({ autoReply: true, autoReplyMode: 'keywords', autoReplyCooldownSeconds: 0, autoReplyTyping: false }) })).json();
    assert.deepEqual(res.changed.sort(), ['autoReply', 'autoReplyCooldownSeconds', 'autoReplyMode', 'autoReplyTyping'].sort());
    console.log('✔ REST auth + settings');

    // --- MCP ---
    const mcp = async (method, params, id = 1) => {
        const r2 = await fetch(base + '/mcp', { method: 'POST', headers: { ...H, Accept: 'application/json, text/event-stream' }, body: JSON.stringify({ jsonrpc: '2.0', id, method, params }) });
        const txt = await r2.text();
        if (r2.status !== 200) throw new Error(`MCP ${method} ${r2.status}: ${txt}`);
        return JSON.parse(txt);
    };
    const init = await mcp('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } });
    assert.equal(init.result.serverInfo.name, 'whatsapp-business-bot');
    const tools = (await mcp('tools/list', {})).result.tools.map(t => t.name);
    console.log(`✔ MCP initialize + tools/list (${tools.length} tools): ${tools.join(', ')}`);
    const call = async (name, args) => {
        const out = (await mcp('tools/call', { name, arguments: args })).result;
        if (out.isError) throw new Error(out.content[0].text);
        return JSON.parse(out.content[0].text);
    };
    const biz = await call('upsert_business', {
        name: 'Mama Pizza', instructions: 'You sell pizza in Nairobi. Large pizza costs KES 1200.',
        faqs: [{ keywords: ['menu', 'price list'], reply: 'Our menu: Margherita, Pepperoni, BBQ Chicken.' }]
    });
    assert.equal(biz.id, 'mama-pizza');
    await call('set_active_business', { id: 'mama-pizza' });
    await call('update_settings', { statusEmoji: '🔥', prefix: '!' });
    assert.equal(botConfig.get().status.emoji, '🔥');
    assert.equal(botConfig.getPrefix(), '!');
    const key = await call('set_ai_provider', { provider: 'openai', apiKey: 'sk-test-1234567890' });
    assert.ok(!JSON.stringify(key).includes('sk-test-1234567890'), 'API key must be masked');
    await call('set_ai_provider', { provider: 'anthropic', apiKey: '' });
    const badTool = (await mcp('tools/call', { name: 'delete_business', arguments: { id: 'nope' } })).result;
    assert.ok(badTool.isError);
    console.log('✔ MCP tools: upsert_business, set_active_business, update_settings, set_ai_provider (masked), error path');

    // --- auto-reply: keywords mode ---
    await autoReply.handleIncoming(sock, mkMsg(CUST, 'hi can I see the menu?'));
    await sleep(100);
    assert.ok(sent.some(s => s.jid === CUST && /Margherita/.test(s.content.text)), 'FAQ reply sent');
    sent.length = 0;
    await autoReply.handleIncoming(sock, mkMsg(CUST, 'something else'));
    await sleep(100);
    assert.equal(sent.length, 0, 'keywords mode: no reply without match');
    // commands are ignored by auto-reply
    assert.equal(await autoReply.handleIncoming(sock, mkMsg(CUST, '!menu')), false);
    console.log('✔ auto-reply keywords mode');

    // --- auto-reply: ai mode with debounce ---
    botConfig.update({ autoReply: { mode: 'ai', cooldownSeconds: 0.3 } });
    await autoReply.handleIncoming(sock, mkMsg(CUST, 'hello'));
    await autoReply.handleIncoming(sock, mkMsg(CUST, 'how much is a large pizza?'));
    await sleep(600);
    assert.equal(aiCalls.length, 1, 'two quick messages -> one AI call');
    assert.match(aiCalls[0].system, /Mama Pizza/);
    assert.match(aiCalls[0].system, /KES 1200/);
    assert.equal(sent.filter(s => s.jid === CUST).length, 1);
    console.log('✔ auto-reply ai mode (debounced, business instructions in system prompt)');

    // --- human takeover ---
    sent.length = 0;
    autoReply.noteHumanReply(CUST);
    assert.ok(botConfig.isChatPaused(CUST));
    await autoReply.handleIncoming(sock, mkMsg(CUST, 'are you there?'));
    await sleep(500);
    assert.equal(sent.length, 0, 'paused chat gets no auto reply');
    await call('resume_chat', { chat: '254700000001' });
    assert.ok(!botConfig.isChatPaused(CUST));
    console.log('✔ human takeover pause / resume_chat');

    // --- agent mode via MCP ---
    botConfig.update({ autoReply: { mode: 'agent', cooldownSeconds: 0, agentAckMessage: '' } });
    const m = mkMsg(CUST, 'Do you deliver to Westlands?', 'AGENT1');
    chatLog.record(m);
    await autoReply.handleIncoming(sock, m);
    await sleep(100);
    const pending = await call('get_pending_messages', {});
    assert.equal(pending.length, 1);
    assert.equal(pending[0].text, 'Do you deliver to Westlands?');
    const msgs = await call('get_messages', { chat: '254700000001' });
    assert.ok(msgs.length >= 1);
    const rep = await call('reply', { chat: '254700000001', text: 'Yes, we deliver to Westlands!', quoteMessageId: 'AGENT1' });
    assert.ok(rep.sent);
    assert.equal((await call('get_pending_messages', {})).length, 0, 'reply resolves pending');
    assert.ok(sent.some(s => s.content.text === 'Yes, we deliver to Westlands!'));
    console.log('✔ agent mode: pending queue -> MCP reply');

    // --- business hours ---
    sent.length = 0;
    botConfig.update({ autoReply: { mode: 'ai' } });
    botConfig.upsertBusiness({ id: 'mama-pizza', hours: { enabled: true, schedule: { mon: '', tue: '', wed: '', thu: '', fri: '', sat: '', sun: '' }, awayMessage: 'We are closed.' } });
    await autoReply.handleIncoming(sock, mkMsg('254700000002@s.whatsapp.net', 'hello?'));
    await sleep(100);
    assert.ok(sent.some(s => s.content.text === 'We are closed.'));
    botConfig.upsertBusiness({ id: 'mama-pizza', hours: { enabled: false } });
    console.log('✔ business hours away message');

    // --- groups: only when mentioned ---
    sent.length = 0; aiCalls = [];
    botConfig.update({ autoReply: { groups: true } });
    const g = '120363000000000000@g.us';
    await autoReply.handleIncoming(sock, { key: { remoteJid: g, participant: CUST, id: 'G1', fromMe: false }, message: { conversation: 'random chat' } });
    await autoReply.handleIncoming(sock, { key: { remoteJid: g, participant: CUST, id: 'G2', fromMe: false }, message: { extendedTextMessage: { text: '@bot price?', contextInfo: { mentionedJid: ['15559998888@s.whatsapp.net'] } } } });
    await sleep(100);
    assert.equal(aiCalls.length, 1, 'only the mention triggered the AI');
    console.log('✔ groups reply only when mentioned');

    // --- WhatsApp owner commands ---
    const owner = '15550001111@s.whatsapp.net';
    const cmd = async (text, isOwner = true) => { sent.length = 0; const ok = await handleBusinessCommand(sock, owner, mkMsg(owner, text), text, { isOwner }); return { ok, out: sent.map(s => s.content.text).join('\n') }; };
    let o = await cmd('.setprefix #'); assert.match(o.out, /Prefix changed to \*#\*/);
    o = await cmd('.setemoji 😍'); assert.equal(botConfig.get().status.emoji, '😍');
    o = await cmd('.biz add Glow Salon'); assert.match(o.out, /glow-salon/);
    o = await cmd('.biz use glow-salon');
    o = await cmd('.biz set instructions You run a hair salon. Braids from KES 2000.'); assert.match(botConfig.get().businesses['glow-salon'].instructions, /Braids/);
    o = await cmd('.biz faq add hours,open | We open 8am-8pm daily.'); assert.equal(botConfig.get().businesses['glow-salon'].faqs.length, 1);
    o = await cmd('.biz faq del 1'); assert.equal(botConfig.get().businesses['glow-salon'].faqs.length, 0);
    o = await cmd('.autoreply off'); assert.equal(botConfig.get().autoReply.enabled, false);
    o = await cmd('.antiviewonce on chat'); assert.equal(botConfig.get().antiViewOnce.sendTo, 'chat');
    o = await cmd('.setai test hi'); assert.match(o.out, /AI says hi/);
    o = await cmd('.bizmenu'); assert.match(o.out, /#autoreply on\/off/);
    o = await cmd('.setprefix !', false); assert.match(o.out, /only for the bot owner/);
    o = await cmd('.notacommand'); assert.equal(o.ok, false);
    console.log('✔ WhatsApp owner commands (setprefix, setemoji, biz add/use/set/faq, autoreply, antiviewonce, setai test, permissions)');

    // persisted?
    const saved = JSON.parse(fs.readFileSync(path.join(dataDir, 'botconfig.json'), 'utf8'));
    assert.equal(saved.prefix, '#');
    assert.equal(saved.activeBusiness, 'glow-salon');
    console.log('✔ config persisted to', path.join(dataDir, 'botconfig.json'));

    server.close();
    console.log('\nALL TESTS PASSED');
    process.exit(0);
})().catch(e => { console.error('TEST FAILED:', e); process.exit(1); });
