/**
 * HTTP server (binds $PORT so it works on Heroku / Railway / VPS):
 *   GET  /health              public health check
 *   GET  /                    public landing page (no secrets)
 *   GET  /pair?token=...      pairing code / QR to link WhatsApp
 *   POST /mcp                 MCP Streamable HTTP endpoint  (Authorization: Bearer <API_TOKEN>)
 *   /api/...                  REST API                       (Authorization: Bearer <API_TOKEN>)
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { StreamableHTTPServerTransport } = require('@modelcontextprotocol/sdk/server/streamableHttp.js');
const { buildMcpServer } = require('./mcp');
const { actions } = require('./actions');
const runtime = require('../lib/runtime');
const botConfig = require('../lib/botConfig');

function loadToken() {
    if (process.env.API_TOKEN) return process.env.API_TOKEN;
    const p = path.join(botConfig.DATA_DIR, 'api_token.txt');
    try { const t = fs.readFileSync(p, 'utf8').trim(); if (t) return t; } catch { }
    const t = crypto.randomBytes(24).toString('hex');
    try { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, t); } catch { }
    return t;
}
const API_TOKEN = loadToken();

function authorized(req, url) {
    const h = req.headers.authorization || '';
    const given = h.startsWith('Bearer ') ? h.slice(7) : (req.headers['x-api-key'] || url.searchParams.get('token') || '');
    const a = Buffer.from(String(given));
    const b = Buffer.from(API_TOKEN);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function readBody(req, limit = 2 * 1024 * 1024) {
    return new Promise((resolve, reject) => {
        let size = 0; const chunks = [];
        req.on('data', c => { size += c.length; if (size > limit) { reject(Object.assign(new Error('Body too large'), { status: 413 })); req.destroy(); } else chunks.push(c); });
        req.on('end', () => {
            if (!chunks.length) return resolve(undefined);
            try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch { reject(Object.assign(new Error('Invalid JSON body'), { status: 400 })); }
        });
        req.on('error', reject);
    });
}

function send(res, status, data, type = 'application/json') {
    if (res.headersSent) return;
    res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' });
    res.end(type === 'application/json' ? JSON.stringify(data, null, 2) : data);
}

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function page(title, body, refresh) {
    return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
${refresh ? `<meta http-equiv="refresh" content="${refresh}">` : ''}<title>${esc(title)}</title>
<style>body{font-family:system-ui,sans-serif;max-width:640px;margin:40px auto;padding:0 16px;color:#1f2937;line-height:1.5}
code,.code{background:#f3f4f6;padding:2px 6px;border-radius:4px}.code{font-size:2rem;letter-spacing:.2em;display:inline-block;padding:12px 20px;margin:12px 0}
.ok{color:#047857}.warn{color:#b45309}</style></head><body>${body}</body></html>`;
}

// ---- REST routes ------------------------------------------------------------------------------
const routes = [
    ['GET', /^\/api\/status$/, () => actions.status()],
    ['GET', /^\/api\/settings$/, () => actions.getSettings()],
    ['PATCH', /^\/api\/settings$/, (m, b) => actions.updateSettings(b || {})],
    ['PUT', /^\/api\/ai$/, (m, b) => actions.setAi(b || {})],
    ['GET', /^\/api\/businesses$/, () => actions.listBusinesses()],
    ['GET', /^\/api\/businesses\/([^/]+)$/, m => actions.getBusiness(decodeURIComponent(m[1]))],
    ['POST', /^\/api\/businesses$/, (m, b) => actions.upsertBusiness(b || {})],
    ['PUT', /^\/api\/businesses\/([^/]+)$/, (m, b) => actions.upsertBusiness({ ...(b || {}), id: decodeURIComponent(m[1]) })],
    ['DELETE', /^\/api\/businesses\/([^/]+)$/, m => actions.deleteBusiness(decodeURIComponent(m[1]))],
    ['POST', /^\/api\/businesses\/([^/]+)\/activate$/, m => actions.setActiveBusiness(decodeURIComponent(m[1]))],
    ['GET', /^\/api\/chats$/, (m, b, u) => actions.listChats({ limit: Number(u.searchParams.get('limit')) || 30, onlyUnread: u.searchParams.get('unread') === '1' })],
    ['GET', /^\/api\/chats\/([^/]+)\/messages$/, (m, b, u) => actions.getMessages(decodeURIComponent(m[1]), Number(u.searchParams.get('limit')) || 20)],
    ['POST', /^\/api\/chats\/([^/]+)\/reply$/, (m, b) => actions.reply(decodeURIComponent(m[1]), b?.text, b?.quoteMessageId)],
    ['POST', /^\/api\/chats\/([^/]+)\/pause$/, (m, b) => actions.pauseChat(decodeURIComponent(m[1]), b?.minutes)],
    ['POST', /^\/api\/chats\/([^/]+)\/resume$/, m => actions.resumeChat(decodeURIComponent(m[1]))],
    ['PUT', /^\/api\/chats\/([^/]+)\/business$/, (m, b) => actions.assignBusiness(decodeURIComponent(m[1]), b?.businessId)],
    ['GET', /^\/api\/pending$/, (m, b, u) => actions.listPending(Number(u.searchParams.get('limit')) || 50)],
    ['DELETE', /^\/api\/pending\/([^/]+)$/, m => actions.markHandled(decodeURIComponent(m[1]))],
    ['POST', /^\/api\/send$/, (m, b) => b?.url ? actions.sendMedia(b.to, b) : actions.sendMessage(b?.to, b?.text)],
    ['POST', /^\/api\/react$/, (m, b) => actions.react(b?.chat, b?.messageId, b?.emoji)],
    ['POST', /^\/api\/draft$/, (m, b) => actions.draftReply(b?.chat, b?.text)],
    ['GET', /^\/api\/pair$/, () => actions.linkInfo(true)],
    ['POST', /^\/api\/pair$/, (m, b) => actions.requestPairingCode(b?.number)],
    ['GET', /^\/api\/media\/([^/]+)$/, m => actions.getMessageMedia(decodeURIComponent(m[1]))],
    ['GET', /^\/api\/export\/session$/, () => actions.exportSession()],
    ['GET', /^\/api\/export\/config$/, () => actions.exportConfig()],
    ['DELETE', /^\/api\/memory$/, (m, b, u) => actions.clearMemory(u.searchParams.get('chat') || undefined)]
];

async function handleMcp(req, res) {
    if (req.method !== 'POST') {
        // stateless server: no SSE stream / session to resume or delete
        return send(res, 405, { jsonrpc: '2.0', error: { code: -32000, message: 'Method not allowed' }, id: null });
    }
    const body = await readBody(req);
    const server = buildMcpServer();
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    res.on('close', () => { transport.close(); server.close(); });
    await server.connect(transport);
    await transport.handleRequest(req, res, body);
}

const PAIR_PAGE = `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Link WhatsApp</title>
<style>body{font-family:system-ui,sans-serif;max-width:860px;margin:32px auto;padding:0 16px;color:#1f2937;line-height:1.5}
h1{font-size:1.5rem}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:20px}
.card{border:1px solid #e5e7eb;border-radius:12px;padding:20px}.card h2{margin-top:0;font-size:1.15rem}
.code{font-size:2rem;letter-spacing:.15em;font-weight:700;background:#f3f4f6;border-radius:8px;padding:10px 16px;display:inline-block;margin:8px 0}
input{font-size:1rem;padding:10px;border:1px solid #d1d5db;border-radius:8px;width:100%;box-sizing:border-box}
button{font-size:1rem;padding:10px 16px;border:0;border-radius:8px;background:#047857;color:#fff;margin-top:10px;cursor:pointer}
button:disabled{opacity:.6}.ok{color:#047857}.warn{color:#b45309}.err{color:#b91c1c}img{max-width:100%}small{color:#6b7280}</style></head><body>
<h1>🔗 Link WhatsApp</h1><p id="status" class="warn">Loading…</p>
<div class="grid" id="options">
 <div class="card"><h2>Option 1: Scan QR code</h2>
  <p>On the bot's phone: <b>WhatsApp → Settings → Linked devices → Link a device</b>, then scan:</p>
  <div id="qr"><small>Waiting for QR…</small></div><small>The QR refreshes automatically about every 20 seconds.</small></div>
 <div class="card"><h2>Option 2: Pairing code</h2>
  <p>Enter the bot's WhatsApp number with country code (no + or spaces):</p>
  <input id="num" placeholder="254712345678" inputmode="numeric"><button id="go">Get pairing code</button>
  <div id="codebox"></div>
  <p><small>Then on the phone: <b>Linked devices → Link a device → Link with phone number instead</b> and type the code.</small></p></div>
</div>
<p><a href="/dashboard">Open dashboard →</a></p>
<script>
const token = new URLSearchParams(location.search).get('token') || localStorage.getItem('botToken') || '';
if (token) localStorage.setItem('botToken', token);
const H = { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' };
const $ = id => document.getElementById(id);
function showCode(c){ $('codebox').innerHTML = c ? '<div class="code">'+c+'</div>' : ''; }
async function poll(){
  try{
    const r = await fetch('/api/pair', { headers: H });
    if (r.status === 401) { $('status').className='err'; $('status').textContent='Wrong or missing token: open /pair?token=YOUR_API_TOKEN'; return; }
    const d = await r.json();
    if (d.linked) { $('status').className='ok'; $('status').textContent='✅ WhatsApp is linked as ' + (d.user && d.user.id || ''); $('options').style.display='none'; return; }
    $('status').className='warn'; $('status').textContent='Not linked yet (connection: ' + d.connection + ')';
    $('qr').innerHTML = d.qrImage ? '<img src="'+d.qrImage+'" alt="QR code">' : '<small>Waiting for QR…</small>';
    if (d.pairingCode) showCode(d.pairingCode);
  }catch(e){ $('status').textContent='Bot unreachable, retrying…'; }
  setTimeout(poll, 4000);
}
$('go').onclick = async () => {
  $('go').disabled = true; showCode(''); 
  try{
    const r = await fetch('/api/pair', { method:'POST', headers:H, body: JSON.stringify({ number: $('num').value }) });
    const d = await r.json();
    if (!r.ok) throw new Error(d.error);
    showCode(d.pairingCode);
  }catch(e){ $('codebox').innerHTML = '<p class="err">'+e.message+'</p>'; }
  $('go').disabled = false;
};
poll();
</script></body></html>`;

function start() {
    const port = Number(process.env.PORT) || 3000;
    const server = http.createServer(async (req, res) => {
        const url = new URL(req.url, 'http://localhost');
        res.setHeader('Access-Control-Allow-Origin', process.env.CORS_ORIGIN || '*');
        res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, X-Api-Key, Mcp-Session-Id, Mcp-Protocol-Version');
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
        res.setHeader('Access-Control-Expose-Headers', 'Mcp-Session-Id');
        if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
        try {
            if (url.pathname === '/health') return send(res, 200, { ok: true, connection: runtime.state.connection });
            if (url.pathname === '/') {
                const st = runtime.state;
                return send(res, 200, page(botConfig.get().botName, `<h2>${esc(botConfig.get().botName)}</h2>
<p>WhatsApp: <b class="${st.connection === 'open' ? 'ok' : 'warn'}">${esc(st.connection)}</b></p>
<p>Link WhatsApp (QR or pairing code): <a href="/pair">/pair</a><br>Dashboard: <a href="/dashboard">/dashboard</a><br>MCP endpoint: <code>/mcp</code><br>REST API: <code>/api/status</code></p>`), 'text/html');
            }
            // public page shells; all data comes from the token-protected /api
            if (url.pathname === '/pair') return send(res, 200, PAIR_PAGE, 'text/html');
            if (url.pathname === '/dashboard') return send(res, 200, fs.readFileSync(path.join(__dirname, 'dashboard.html'), 'utf8'), 'text/html');
            if (!authorized(req, url)) return send(res, 401, { error: 'Unauthorized: send Authorization: Bearer <API_TOKEN>' });

            if (url.pathname === '/mcp') return await handleMcp(req, res);

            for (const [method, re, fn] of routes) {
                const m = url.pathname.match(re);
                if (m && req.method === method) {
                    const body = ['POST', 'PUT', 'PATCH'].includes(method) ? await readBody(req) : undefined;
                    return send(res, 200, await fn(m, body, url));
                }
            }
            send(res, 404, { error: 'Not found' });
        } catch (e) {
            const status = e.status || (e.code === 'not_connected' ? 503 : 400);
            if (status >= 500 && e.code !== 'not_connected') console.error('HTTP error:', e);
            send(res, status, { error: e.message });
        }
    });
    server.listen(port, '0.0.0.0', () => {
        console.log(`🌐 Control server on port ${port}  (MCP: /mcp, REST: /api, pairing: /pair)`);
        if (!process.env.API_TOKEN) console.log(`🔑 API token (set API_TOKEN to choose your own): ${API_TOKEN}`);
    });
    server.on('error', e => console.error('HTTP server error:', e.message));
    return server;
}

module.exports = { start, API_TOKEN };
