/* Vin Bot app. Talks to your Vin Bot server(s) over their REST API.
 * Bots are saved on this device only (localStorage): { id, name, url, token }. */
'use strict';

const REPO_DEFAULT = 'https://github.com/adobe4/Knightbot-MD';
const BRANCH_DEFAULT = 'main';
// Free pairing runs on the Vin Bot site (Vercel). From a copy served by a bot, call the site.
const PAIR_API = (/\.vercel\.app$/.test(location.hostname) ? '' : 'https://vin-bot.vercel.app') + '/api/pair-session';

// ---------- icons (line icons, 24px grid) ----------
const P = {
  home: '<path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 22V12h6v10"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
  bot: '<rect x="3" y="11" width="18" height="10" rx="2"/><circle cx="12" cy="5" r="2"/><path d="M12 7v4"/><path d="M8 16h.01"/><path d="M16 16h.01"/>',
  briefcase: '<rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  chat: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  inbox: '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>',
  megaphone: '<path d="m3 11 18-5v12L3 14v-3z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/>',
  plug: '<path d="M12 22v-5"/><path d="M9 8V2"/><path d="M15 8V2"/><path d="M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8Z"/>',
  archive: '<rect x="2" y="3" width="20" height="5" rx="1"/><path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8"/><path d="M10 12h4"/>',
  upload: '<path d="M4 14.9A7 7 0 1 1 15.7 8h1.8a4.5 4.5 0 0 1 2.5 8.2"/><path d="M12 12v9"/><path d="m16 16-4-4-4 4"/>',
  server: '<rect x="2" y="2" width="20" height="8" rx="2"/><rect x="2" y="14" width="20" height="8" rx="2"/><path d="M6 6h.01"/><path d="M6 18h.01"/>',
  key: '<circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6"/><path d="m15.5 7.5 3 3L22 7l-3-3"/>',
  phone: '<rect x="5" y="2" width="14" height="20" rx="2"/><path d="M12 18h.01"/>',
  right: '<path d="m9 18 6-6-6-6"/>', left: '<path d="m15 18-6-6 6-6"/>', down: '<path d="m6 9 6 6 6-6"/>',
  check: '<path d="M20 6 9 17l-5-5"/>', plus: '<path d="M5 12h14"/><path d="M12 5v14"/>', x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  refresh: '<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>',
  send: '<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>',
  wand: '<path d="m21.64 3.64-1.28-1.28a1.21 1.21 0 0 0-1.72 0L2.36 18.64a1.21 1.21 0 0 0 0 1.72l1.28 1.28a1.2 1.2 0 0 0 1.72 0L21.64 5.36a1.2 1.2 0 0 0 0-1.72"/><path d="m14 7 3 3"/>',
  external: '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
  github: '<path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.4 5.4 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65S8.93 17.38 9 18v4"/><path d="M9 18c-4.51 2-5-2-7-2"/>'
};
const I = (n, cls = '') => `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${P[n] || ''}</svg>`;

// ---------- small helpers ----------
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const view = () => $('view');
const LS = { get: (k, d) => { try { return JSON.parse(localStorage.getItem('vinbot.' + k)) ?? d; } catch { return d; } }, set: (k, v) => localStorage.setItem('vinbot.' + k, JSON.stringify(v)) };
let bots = LS.get('bots', []);
let activeId = LS.get('active', null);
const bot = () => bots.find(b => b.id === activeId) || bots[0] || null;
const saveBots = () => { LS.set('bots', bots); LS.set('active', activeId); };
const baseOf = b => (b.url || location.origin).replace(/\/+$/, '');
const phoneOf = jid => (jid || '').split(':')[0].split('@')[0];
let timer = null, installPrompt = null, lastStatus = null;

function toast(msg, err) {
  const t = $('toast'); t.textContent = msg; t.className = 'toast' + (err ? ' err' : ''); t.style.display = 'block';
  clearTimeout(t._h); t._h = setTimeout(() => (t.style.display = 'none'), 3000);
}
function openSheet(html) { $('sheet').innerHTML = html; $('sheet').classList.add('on'); $('scrim').classList.add('on'); }
function closeSheet() { $('sheet').classList.remove('on'); $('scrim').classList.remove('on'); }
$('scrim').onclick = closeSheet;
const run = fn => async (...a) => { try { return await fn(...a); } catch (e) { toast(e.message, true); } };
async function copy(text) { try { await navigator.clipboard.writeText(text); toast('Copied'); } catch { prompt('Copy:', text); } }
function download(name, text) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }
const genToken = () => [...crypto.getRandomValues(new Uint8Array(24))].map(b => b.toString(16).padStart(2, '0')).join('');
const ago = t => { const s = (Date.now() - new Date(t)) / 1000; return s < 60 ? 'now' : s < 3600 ? Math.floor(s / 60) + ' min' : s < 86400 ? Math.floor(s / 3600) + ' h' : new Date(t).toLocaleDateString(); };
const initials = n => (String(n).replace(/[^\p{L}\p{N} ]/gu, '').trim().split(/\s+/).map(w => w[0]).join('').slice(0, 2) || '#').toUpperCase();

// ---------- form building blocks ----------
const val = id => { const e = $(id); if (!e) return undefined; return e.type === 'checkbox' ? e.checked : e.type === 'number' ? Number(e.value) : e.value; };
const csv = id => (val(id) || '').split(',').map(s => s.trim()).filter(Boolean);
const toggle = (id, on) => `<label class="toggle"><input type="checkbox" id="${id}" ${on ? 'checked' : ''}><span></span></label>`;
const input = (id, v, ph = '', type = 'text', cls = '') => `<input type="${type}" ${id ? `id="${id}"` : ''} ${cls ? `class="${cls}"` : ''} value="${esc(v)}" placeholder="${esc(ph)}" autocomplete="off" ${type === 'number' ? 'inputmode="decimal" step="any"' : ''}>`;
const area = (id, v, ph = '', h = 110) => `<textarea id="${id}" placeholder="${esc(ph)}" style="min-height:${h}px">${esc(v)}</textarea>`;
const select = (id, v, opts) => `<select id="${id}">${opts.map(o => { const [k, l] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(k)}" ${k === v ? 'selected' : ''}>${esc(l)}</option>`; }).join('')}</select>`;
const switchRow = (id, title, sub, on, attrs = '') => `<div class="row" ${attrs}><div class="txt"><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</div>${toggle(id, on)}</div>`;
const field = (label, control, hint, attrs = '') => `<div class="field" ${attrs}><label>${label}</label>${control}${hint ? `<div class="hint">${hint}</div>` : ''}</div>`;
const isExt = h => /^https?:/.test(h);
const linkRow = (href, icon, title, sub, end = '') => `<a class="row" href="${href}"${isExt(href) ? ' target="_blank" rel="noopener"' : ''}>${icon ? `<span class="ic">${I(icon)}</span>` : ''}<div class="txt"><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</div><span class="end">${end}${I(isExt(href) ? 'external' : 'right')}</span></a>`;
const section = (title, body, right = '') => `<div class="sec"><h2>${title}</h2>${right}</div><div class="card rows">${body}</div>`;
const head = (title, sub, back) => `${back ? `<a class="back" href="${back[0]}">${I('left')}${back[1]}</a>` : ''}<div class="head"><h1>${title}</h1>${sub ? `<p>${sub}</p>` : ''}</div>`;
const loading = () => { view().innerHTML = '<div class="loading"><span class="spin"></span></div>'; };
const empty = (icon, title, sub) => `<div class="empty">${I(icon)}<b>${title}</b>${sub || ''}</div>`;
const spinBtn = '<span class="spin" style="border-color:rgba(255,255,255,.35);border-top-color:#fff"></span>';

// ---------- unsaved changes ----------
let dirty = false, saver = null;
function editable(save) {
  saver = save; setDirty(false);
  view().addEventListener('input', onEdit); view().addEventListener('change', onEdit);
}
function onEdit(e) { if (saver && !e.target.closest('[data-nodirty]')) setDirty(true); }
function setDirty(on) { dirty = on; $('savebar').hidden = !on; }
$('sbDiscard').onclick = () => { setDirty(false); route(); };
$('sbSave').onclick = run(async () => {
  $('sbSave').disabled = true;
  try { await saver(); setDirty(false); toast('Saved'); refreshStatus(); } finally { $('sbSave').disabled = false; }
});
addEventListener('beforeunload', e => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });

// ---------- api ----------
async function api(method, path, body, b = bot()) {
  if (!b) throw new Error('Add a bot first');
  let r;
  try {
    r = await fetch(baseOf(b) + path, { method, headers: { Authorization: 'Bearer ' + b.token, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  } catch {
    throw new Error(location.protocol === 'https:' && baseOf(b).startsWith('http:') ? 'The bot address must start with https://' : 'Can\'t reach the bot. Check the address and that it is running.');
  }
  let d = {}; try { d = await r.json(); } catch { }
  if (r.status === 401) throw new Error('Wrong API token for this bot');
  if (!r.ok) throw new Error(d.error || 'Error ' + r.status);
  return d;
}

// ---------- chrome (sidebar, top bar, tabs) ----------
const NAV = [['home', 'home', 'Home'], ['connect', 'link', 'Connect'], ['bot', 'bot', 'Bot'], ['business', 'briefcase', 'Business'], ['more', 'grid', 'More']];
const MORE = [['chats', 'chat', 'Chats'], ['inbox', 'inbox', 'Inbox'], ['broadcast', 'megaphone', 'Broadcast'], ['agents', 'plug', 'AI agents'], ['backup', 'archive', 'Backup'], ['deploy', 'upload', 'Deploy'], ['bots', 'server', 'Your bots']];
const START = [['start', 'home', 'Start'], ['pair', 'link', 'Pair WhatsApp'], ['deploy', 'upload', 'Deploy'], ['login', 'server', 'Open my bot']];
const MORE_SUB = { chats: 'Read and answer conversations', inbox: 'Messages waiting for you in agent mode', broadcast: 'Send one message to all your groups', agents: 'Let Claude, Cursor or any AI agent run the bot', backup: 'Keep the bot paired after a restart' };
function statusPill(s) {
  if (!bot()) return '';
  if (!s) return '<span class="pill off">Offline</span>';
  return s.connection === 'open' ? '<span class="pill on">Connected</span>' : '<span class="pill warn">Not paired</span>';
}
function switcherHtml() {
  const b = bot();
  return `<button class="switcher" data-sw type="button"><img src="icons/icon.svg" width="28" height="28" alt="" style="border-radius:8px">
    <span class="names"><b>${esc(b?.name || 'Vin Bot')}</b><small>${b ? esc(baseOf(b).replace(/^https?:\/\//, '')) : 'No bot connected'}</small></span>${I('down')}</button>`;
}
function renderChrome(active) {
  const s = lastStatus, pend = s?.pendingMessages || 0, has = !!bot();
  const dot = k => (k === 'inbox' && pend ? `<span class="dot">${pend}</span>` : '');
  $('side').innerHTML = `${switcherHtml()}
    <nav>${has ? NAV.slice(0, 4).map(([k, ic, l]) => `<a href="#/${k}" class="${active === k ? 'on' : ''}">${I(ic)}${l}</a>`).join('') + '<div class="group">Tools</div>' +
      MORE.map(([k, ic, l]) => `<a href="#/${k}" class="${active === k ? 'on' : ''}">${I(ic)}${l}${dot(k)}</a>`).join('')
      : START.map(([k, ic, l]) => `<a href="#/${k}" class="${active === k ? 'on' : ''}">${I(ic)}${l}</a>`).join('')}</nav>
    <div style="margin-top:auto">${statusPill(s)}</div>`;
  $('top').innerHTML = `${switcherHtml()}${statusPill(s)}`;
  const tabOf = NAV.some(n => n[0] === active) ? active : 'more';
  $('tabs').hidden = !has;
  $('tabs').innerHTML = NAV.map(([k, ic, l]) => `<a href="#/${k}" class="${tabOf === k ? 'on' : ''}">${I(ic)}${l}${k === 'more' && pend ? `<span class="dot">${pend}</span>` : ''}</a>`).join('');
  document.querySelectorAll('[data-sw]').forEach(b => (b.onclick = botPicker));
}
async function refreshStatus() {
  if (!bot()) { lastStatus = null; renderChrome(current); return null; }
  try {
    lastStatus = await api('GET', '/api/status');
    if (lastStatus.botName && lastStatus.botName !== bot().name) { bot().name = lastStatus.botName; saveBots(); }
  } catch { lastStatus = null; }
  renderChrome(current);
  return lastStatus;
}

// ---------- bots ----------
function botPicker() {
  openSheet(`<h3>Your bots</h3><p>Saved on this device only.</p>
    <div class="card rows">${bots.map(b => `<button class="row" data-id="${esc(b.id)}" type="button"><span class="ic">${I('server')}</span><div class="txt"><b>${esc(b.name || 'Vin Bot')}</b><small>${esc(baseOf(b))}</small></div>${b.id === bot()?.id ? `<span class="end">${I('check')}</span>` : ''}</button>`).join('') || '<div class="row muted">No bots yet</div>'}</div>
    <div class="actions" style="margin-top:16px"><button class="btn ghost" id="pkAdd" type="button">${I('plus')}Connect a bot</button><a class="btn ghost" href="#/deploy" id="pkDep">${I('upload')}Deploy new</a></div>`);
  document.querySelectorAll('#sheet [data-id]').forEach(el => (el.onclick = () => { activeId = el.dataset.id; saveBots(); closeSheet(); go(); }));
  $('pkAdd').onclick = () => botForm();
  $('pkDep').onclick = closeSheet;
}
function botFormHtml(p, b, inline) {
  return `<div class="card rows">
      ${field('Your bot\'s link', input('bfUrl', p.url, 'https://your-bot.koyeb.app', 'url'), 'The https:// link the host gave your bot after deploying.')}
      ${field('API token', input('bfToken', p.token, 'Your API_TOKEN', 'password'), 'Send <span class="mono">.apitoken</span> to the bot on WhatsApp if you don\'t have it.')}
      ${b ? field('Name', input('bfName', p.name, 'Vin Bot')) : ''}
    </div>
    <div class="actions" style="margin-top:16px"><button class="btn block" id="bfSave" type="button">${b ? 'Save' : 'Connect'}</button>${b ? `<button class="btn danger" id="bfDel" type="button">Remove</button>` : ''}</div>`;
}
function botForm(prefill = {}) {
  const b = prefill.id ? bots.find(x => x.id === prefill.id) : null;
  const p = { name: '', url: '', token: '', ...b, ...prefill };
  openSheet(`<h3>${b ? 'Edit bot' : 'Connect a bot'}</h3><p>The link of your running bot and its API token.</p>${botFormHtml(p, b, false)}`);
  bindBotForm(b);
}
function bindBotForm(b) {
  $('bfSave').onclick = run(async () => {
    let url = val('bfUrl').trim().replace(/\/+$/, '');
    if (url && !/^https?:\/\//.test(url)) url = 'https://' + url;
    const nb = { id: b?.id || 'b' + Date.now().toString(36), name: (val('bfName') || '').trim(), url, token: val('bfToken').trim() };
    if (!nb.token) throw new Error('Enter the API token');
    $('bfSave').disabled = true; $('bfSave').innerHTML = spinBtn;
    try {
      const s = await api('GET', '/api/status', null, nb);
      nb.name = nb.name || s.botName || 'Vin Bot';
      if (b) Object.assign(b, nb); else bots.push(nb);
      activeId = nb.id; saveBots(); closeSheet(); toast('Connected to ' + nb.name);
      location.hash = s.connection === 'open' ? '#/home' : '#/connect'; go();
    } finally { if ($('bfSave')) { $('bfSave').disabled = false; $('bfSave').textContent = b ? 'Save' : 'Connect'; } }
  });
  if (b && $('bfDel')) $('bfDel').onclick = () => { if (!confirm('Remove ' + (b.name || 'this bot') + ' from this device?')) return; bots = bots.filter(x => x.id !== b.id); activeId = bots[0]?.id || null; saveBots(); closeSheet(); go(); };
}

// ---------- pages ----------
const V = {};

V.login = () => {
  view().innerHTML = `<div class="login">
    <img class="mark" src="icons/icon.svg" alt="">
    <h1>Open my bot</h1><p>For a bot that is already deployed and running.</p>
    ${botFormHtml({ url: '', token: '' }, null, true)}
    <div class="alt">No bot yet? <a href="#/start">Start here</a></div></div>`;
  bindBotForm(null);
};

V.start = () => {
  const ses = LS.get('session', null), dep = LS.get('deploy', {});
  const steps = [
    ['#/pair', 'Pair WhatsApp', ses ? 'Paired +' + ses.number : 'Free, right here. Takes a minute.', !!ses],
    ['#/deploy', 'Deploy the bot', 'Put it on a server so it runs day and night', !!dep.deployed],
    ['#/login', 'Open my bot', 'Change settings, business replies and more', false]
  ];
  view().innerHTML = `<div class="login" style="max-width:480px">
    <img class="mark" src="icons/icon.svg" alt="">
    <h1>Vin Bot</h1><p>A WhatsApp bot for your business, in three steps.</p>
    <div class="card rows" style="text-align:left">${steps.map(([h, t, sub, done], i) => `<a class="row step ${done ? 'done' : ''}" href="${h}"><span class="num">${done ? I('check') : i + 1}</span><div class="txt"><b>${t}</b><small>${esc(sub)}</small></div><span class="end">${I('right')}</span></a>`).join('')}</div>
    <div class="alt">Already have a bot running? <a href="#/login">Open it</a></div></div>`;
};

V.pair = () => {
  let ctrl = null, tick = null;
  const stop = () => { try { ctrl?.abort(); } catch { } clearInterval(tick); };
  addEventListener('hashchange', stop, { once: true });
  const ses = LS.get('session', null);
  const shell = body => `<a class="back" href="#/start">${I('left')}Back</a>${head('Pair WhatsApp', 'Link your number and get a session ID for your bot. Free. Nothing is stored here.')}${body}`;

  const form = (err) => {
    stop();
    view().innerHTML = shell(`${ses ? `<div class="note" style="margin-bottom:12px">${I('check')}<span>You already paired +${esc(ses.number)}. <a href="#" id="pShow">Show the session ID</a> or pair again below.</span></div>` : ''}
      <div class="card rows">
        ${field('Your WhatsApp number', input('pNum', LS.get('pairNum', ''), '255712345678', 'tel'), 'Country code and number. No + and no leading 0.')}
        <div class="field"><button class="btn block" id="pGo" type="button">Get pairing code</button></div>
      </div>
      ${err ? `<div class="note" style="margin-top:12px;color:var(--red,#b91c1c)">${I('info')}<span>${esc(err)}</span></div>` : ''}
      <div class="alt" style="text-align:center;margin-top:16px">Have another phone or a computer? <a href="#" id="pQr">Use a QR code instead</a></div>`);
    $('pGo').onclick = () => { const n = val('pNum').replace(/\D/g, ''); LS.set('pairNum', n); begin({ number: n }); };
    $('pNum').onkeydown = e => { if (e.key === 'Enter') $('pGo').click(); };
    $('pQr').onclick = e => { e.preventDefault(); begin({ mode: 'qr' }); };
    if ($('pShow')) $('pShow').onclick = e => { e.preventDefault(); done(ses); };
  };

  const waiting = (q) => {
    view().innerHTML = shell(`<div class="card">
      ${q.mode === 'qr'
        ? `<div class="qrbox"><div class="qr" id="pQrImg"><span class="spin"></span></div></div>
           <div style="padding:0 18px 18px"><ol class="steps"><li>Open WhatsApp on your phone</li><li>Settings, then Linked devices, then Link a device</li><li>Point the phone at this QR code</li></ol></div>`
        : `<div style="padding:18px 16px 4px"><div class="code" id="pCode" title="Tap to copy"><span class="spin"></span></div>
           <div class="muted small" style="text-align:center;margin-top:8px" id="pHint">Getting your code…</div></div>
           <div style="padding:12px 18px 18px"><ol class="steps"><li>Open WhatsApp on +${esc(q.number)}</li><li>Settings, then Linked devices, then Link a device</li><li>Tap <b>Link with phone number instead</b></li><li>Type the code above</li></ol></div>`}
      </div>
      <div class="note" style="margin-top:12px" id="pState"><span class="spin" style="width:14px;height:14px;flex:none;margin-top:2px"></span><span>Waiting for you to link the device… <span id="pLeft"></span></span></div>
      <div class="actions" style="margin-top:16px"><button class="btn ghost block" id="pCancel" type="button">Cancel</button></div>`);
    $('pCancel').onclick = () => form();
    const t0 = Date.now();
    tick = setInterval(() => { const l = Math.max(0, 270 - Math.round((Date.now() - t0) / 1000)); if ($('pLeft')) $('pLeft').textContent = `${Math.floor(l / 60)}:${String(l % 60).padStart(2, '0')} left`; }, 1000);
  };

  const done = (r) => {
    stop();
    view().innerHTML = shell(`<div class="card rows">
        <div class="row"><span class="ic">${I('check')}</span><div class="txt"><b>Paired +${esc(r.number)}</b><small>Your session ID is ready. It was also sent to your own WhatsApp chat.</small></div></div>
        ${field('Session ID', `<textarea id="pSes" readonly style="min-height:96px;font:12px/1.4 var(--mono)">${esc(r.session)}</textarea>`, 'This is the key to your WhatsApp. Never share it. To cut it off, remove the device in WhatsApp, Linked devices.')}
        <div class="field"><div class="actions"><button class="btn ghost" id="pCopy" type="button">${I('copy')}Copy</button></div></div>
      </div>
      <div class="actions" style="margin-top:16px"><a class="btn block" href="#/deploy">Next: deploy the bot${I('right')}</a></div>
      <div class="alt" style="text-align:center;margin-top:16px"><a href="#" id="pAgain">Pair another number</a></div>`);
    $('pCopy').onclick = () => copy(r.session);
    $('pAgain').onclick = e => { e.preventDefault(); LS.set('session', null); form(); };
  };

  const begin = async (q) => {
    if (!q.mode && !/^[1-9]\d{7,14}$/.test(q.number)) return form('Enter the number with the country code, without + or a leading 0. Example: 255712345678');
    waiting(q);
    ctrl = new AbortController();
    let result = null, error = null;
    try {
      const r = await fetch(PAIR_API + '?' + new URLSearchParams(q), { signal: ctrl.signal });
      if (!r.body) throw new Error('This browser can\'t pair. Try Chrome.');
      const reader = r.body.getReader(), dec = new TextDecoder();
      let buf = '';
      for (; ;) {
        const { value, done: end } = await reader.read();
        if (end) break;
        buf += dec.decode(value, { stream: true });
        let i;
        while ((i = buf.indexOf('\n')) >= 0) {
          const ln = buf.slice(0, i); buf = buf.slice(i + 1);
          let m; try { m = JSON.parse(ln); } catch { continue; }
          if (m.type === 'code' && $('pCode')) {
            const fresh = $('pCode').dataset.code;
            $('pCode').textContent = m.code; $('pCode').dataset.code = m.code;
            $('pCode').onclick = () => copy(m.code.replace('-', ''));
            $('pHint').textContent = fresh ? 'The old code expired. Use this new one.' : 'Tap the code to copy it.';
          }
          if (m.type === 'qr' && $('pQrImg')) $('pQrImg').innerHTML = `<img src="${m.image}" alt="QR code">`;
          if (m.type === 'linked' && $('pState')) $('pState').lastElementChild.textContent = 'Linked. Preparing your session ID…';
          if (m.type === 'session') result = m;
          if (m.type === 'error') error = m.message;
        }
      }
    } catch (e) {
      if (e.name === 'AbortError') return;
      error = 'Could not reach the pairing service. Check your internet and try again.';
    }
    if (result) {
      LS.set('session', { number: result.number, session: result.session });
      const d = LS.get('deploy', {}); d.env = { ...(d.env || {}), SESSION_ID: result.session, OWNER_NUMBER: d.env?.OWNER_NUMBER || result.number }; LS.set('deploy', d);
      toast('WhatsApp paired'); done(result);
    } else if (location.hash.startsWith('#/pair')) form(error || 'The pairing stopped. Try again.');
  };
  form();
};

V.home = async () => {
  const s = await refreshStatus();
  if (!s) throw new Error('Can\'t reach the bot. Check the address and that it is running.');
  const [c, biz] = await Promise.all([api('GET', '/api/settings'), api('GET', '/api/businesses/' + encodeURIComponent(s.activeBusiness)).catch(() => ({}))]);
  const st = s.stats || {}, linked = s.connection === 'open';
  const replyReady = c.autoReply.mode === 'message' ? !!c.autoReply.message : c.autoReply.mode === 'keywords' ? (biz.faqs || []).length > 0 : s.ai.hasKey && !!(biz.instructions || '').trim();
  const steps = [
    ['#/connect', 'Pair WhatsApp', linked ? 'Paired as +' + phoneOf(s.user?.id) : 'Scan a QR code or use a pairing code', linked],
    ['#/bot', 'Set up the bot', 'Owner number, prefix, status, calls, anti-delete', !!c.ownerNumber],
    ['#/business', 'Set up your business', 'What the bot says to customers', replyReady],
    ['#/business', 'Turn on auto-reply', c.autoReply.enabled ? 'On' : 'Off', c.autoReply.enabled]
  ];
  const modeText = { ai: 'AI writes the replies', agent: 'Waits for you or your AI agent', keywords: 'FAQ keywords only', message: 'Sends your fixed message' }[c.autoReply.mode] || '';
  view().innerHTML = `${head('Home', 'Your bot at a glance.')}
    <div class="card hero">
      <span style="width:44px;height:44px;border-radius:12px;border:1px solid var(--line);display:grid;place-items:center;flex:none">${I('phone')}</span>
      <div style="flex:1;min-width:0"><div class="big">${linked ? '+' + esc(phoneOf(s.user?.id)) : 'WhatsApp not paired'}</div>
        <div class="muted small">${linked ? (s.user?.name ? esc(s.user.name) + ' · ' : '') + 'up ' + Math.max(1, Math.round(s.uptimeSeconds / 60)) + ' min' : 'Pair your number to start'}</div></div>
      ${linked ? statusPill(s) : `<a class="btn sm" href="#/connect">Pair</a>`}
    </div>
    ${section('Setup', steps.map(([h, t, sub, done], i) => `<a class="row step ${done ? 'done' : ''}" href="${h}"><span class="num">${done ? I('check') : i + 1}</span><div class="txt"><b>${t}</b><small>${esc(sub)}</small></div><span class="end">${I('right')}</span></a>`).join(''))}
    ${section('Auto-reply', switchRow('qAuto', 'Reply to customers automatically', modeText, c.autoReply.enabled))}
    <div class="sec"><h2>Activity since start</h2></div>
    <div class="card stats">${[['Replies', (st.autoReplies || 0) + (st.agentReplies || 0)], ['Statuses viewed', st.statusesViewed], ['Statuses liked', st.statusesLiked], ['Calls rejected', st.callsRejected], ['Deleted saved', st.antiDelete], ['View-once saved', st.antiViewOnce]]
      .map(([k, v]) => `<div><b>${v || 0}</b><small>${k}</small></div>`).join('')}</div>`;
  $('qAuto').onchange = run(async e => {
    try { await api('PATCH', '/api/settings', { autoReply: e.target.checked }); toast(e.target.checked ? 'Auto-reply on' : 'Auto-reply off'); } catch (err) { e.target.checked = !e.target.checked; throw err; }
  });
  timer = setInterval(refreshStatus, 15000);
};

V.connect = async () => {
  const s = await refreshStatus();
  if (!s) throw new Error('Can\'t reach the bot. Check the address and that it is running.');
  if (s.connection === 'open') {
    view().innerHTML = `${head('Connect', 'Your WhatsApp number is paired with the bot.')}
      ${section('Paired number', `<div class="row"><span class="ic">${I('phone')}</span><div class="txt"><b>+${esc(phoneOf(s.user?.id))}</b><small>${esc(s.user?.name || '')}${s.connectedAt ? (s.user?.name ? ' · ' : '') + 'since ' + new Date(s.connectedAt).toLocaleString() : ''}</small></div>${statusPill(s)}</div>`)}
      ${section('Unpair', `<div class="row"><div class="txt"><b>Unpair this number</b><small>Logs the bot out of WhatsApp. You can pair the same or another number afterwards.</small></div><button class="btn danger sm" id="unl" type="button">Unpair</button></div>`)}`;
    $('unl').onclick = run(async () => { if (!confirm('Unpair +' + phoneOf(s.user?.id) + '? The bot stops until you pair again.')) return; await api('POST', '/api/unlink'); toast('Unpaired'); setTimeout(go, 3000); });
    timer = setInterval(async () => { const n = await refreshStatus(); if (n && n.connection !== 'open') go(); }, 10000);
    return;
  }
  let tab = /iphone|android/i.test(navigator.userAgent) ? 'code' : 'qr';
  view().innerHTML = `${head('Connect', 'Pair the WhatsApp number the bot should answer from.')}
    <div class="seg" style="margin-bottom:16px"><button data-t="qr" type="button">QR code</button><button data-t="code" type="button">Pairing code</button></div>
    <div class="card" id="pQr">
      <div class="qrbox"><div class="qr" id="qrImg"><span class="spin"></span></div><div class="muted small" id="qrState">Waiting for a QR code</div></div>
      <div style="padding:0 18px 18px"><ol class="steps"><li>Open WhatsApp on the phone with this number</li><li>Go to Settings, then Linked devices, then Link a device</li><li>Point the phone at this QR code</li></ol></div>
    </div>
    <div class="card" id="pCode" hidden>
      ${field('Phone number', `<div class="inline">${input('pNum', LS.get('pairNum', ''), '255712345678', 'tel')}<button class="btn" id="pGo" type="button">Get code</button></div>`, 'Country code and number, no + and no leading zero.')}
      <div id="pOut" style="padding:0 16px 16px" hidden></div>
      <div style="padding:0 18px 18px"><ol class="steps"><li>Open WhatsApp on the phone with this number</li><li>Go to Settings, then Linked devices, then Link a device</li><li>Tap Link with phone number instead</li><li>Type the 8-character code</li></ol></div>
    </div>
    <div class="note" style="margin-top:16px">${I('info')}<span>On the same phone as WhatsApp? Use the pairing code: you can't scan a QR code shown on the phone itself.</span></div>`;
  const setTab = t => { tab = t; view().querySelectorAll('.seg button').forEach(b => b.classList.toggle('on', b.dataset.t === t)); $('pQr').hidden = t !== 'qr'; $('pCode').hidden = t !== 'code'; };
  view().querySelectorAll('.seg button').forEach(b => (b.onclick = () => setTab(b.dataset.t)));
  setTab(tab);
  const showCode = code => {
    $('pOut').hidden = !code;
    if (!code) return;
    $('pOut').innerHTML = `<div class="code" id="pCodeTxt" title="Tap to copy">${esc(code)}</div><div class="muted small" style="text-align:center;margin-top:8px">Tap the code to copy it. It expires in a few minutes.</div>`;
    $('pCodeTxt').onclick = () => copy(code.replace('-', ''));
  };
  $('pGo').onclick = run(async () => {
    LS.set('pairNum', val('pNum'));
    $('pGo').disabled = true; $('pGo').innerHTML = spinBtn;
    try { showCode((await api('POST', '/api/pair', { number: val('pNum') })).pairingCode); } finally { $('pGo').disabled = false; $('pGo').textContent = 'Get code'; }
  });
  const poll = async () => {
    try {
      const d = await api('GET', '/api/pair');
      if (d.linked) { toast('WhatsApp paired'); clearInterval(timer); location.hash = '#/home'; return; }
      if (!$('qrImg')) return;
      $('qrImg').innerHTML = d.qrImage ? `<img src="${d.qrImage}" alt="QR code">` : '<span class="spin"></span>';
      $('qrState').textContent = d.qrImage ? 'The code refreshes by itself' : 'Waiting for a QR code';
      if (d.pairingCode && $('pOut').hidden) showCode(d.pairingCode);
    } catch (e) { if ($('qrState')) $('qrState').textContent = e.message; }
  };
  await poll();
  timer = setInterval(poll, 4000);
};

V.bot = async () => {
  refreshStatus();
  const c = await api('GET', '/api/settings');
  const pr = c.presence || {}, ac = c.antiCall || {};
  const sendTo = [['owner', 'My own chat'], ['chat', 'The same chat']];
  view().innerHTML = `${head('Bot', 'How the bot behaves on your WhatsApp.')}
    ${section('General',
      field('Bot name', input('botName', c.botName)) +
      field('Command prefix', input('prefix', c.prefix, '.'), 'Commands start with this, for example ' + esc(c.prefix || '.') + 'menu') +
      field('Owner number', input('ownerNumber', c.ownerNumber, '255712345678', 'tel'), 'Your own number. Only the owner can use admin commands.') +
      field('Who can use commands', select('mode', c.mode, [['public', 'Everyone'], ['private', 'Only me']])) +
      field('Timezone', input('timezone', c.timezone, 'Africa/Dar_es_Salaam')))}
    ${section('Presence',
      switchRow('alwaysOnline', 'Always online', 'Show as online all the time', c.alwaysOnline) +
      switchRow('alwaysTyping', 'Always typing', 'Show “typing…” when someone messages you', pr.typing) +
      switchRow('alwaysRecording', 'Always recording', 'Show “recording audio…” when someone messages you', pr.recording) +
      switchRow('autoRead', 'Auto read messages', 'Mark every incoming message as read', pr.autoRead))}
    ${section('Status',
      switchRow('statusAutoView', 'Auto view status', 'Watch your contacts\' statuses', c.status.autoView) +
      switchRow('statusAutoReact', 'Auto like status', 'React to every status you view', c.status.autoReact) +
      field('Reaction', input('statusEmoji', c.status.emoji, ''), 'Paste the emoji to react with') +
      switchRow('statusRandomEmoji', 'Random reaction', 'Pick a random one from the list below', c.status.randomEmoji) +
      field('Reaction list', input('statusEmojiList', c.status.emojiList.join(','), ''), 'Separate with commas') +
      field('Skip these numbers', input('statusIgnore', c.status.ignore.join(','), '255712345678, …'), 'Their statuses are never viewed or liked'))}
    ${section('Calls',
      switchRow('antiCall', 'Reject calls', 'Decline every incoming voice and video call', ac.enabled) +
      switchRow('antiCallBlock', 'Block callers', 'Also block whoever calls', ac.block) +
      field('Message to caller', input('antiCallMessage', ac.message, 'Leave empty to send nothing')))}
    ${section('Protection',
      switchRow('antiDelete', 'Anti-delete', 'Keep a copy of messages people delete', c.antiDelete.enabled) +
      field('Send deleted messages to', select('antiDeleteSendTo', c.antiDelete.sendTo, sendTo)) +
      switchRow('antiViewOnce', 'Anti view-once', 'Keep view-once photos and videos', c.antiViewOnce.enabled) +
      field('Send view-once media to', select('antiViewOnceSendTo', c.antiViewOnce.sendTo, sendTo)))}`;
  $('alwaysTyping').addEventListener('change', e => { if (e.target.checked) $('alwaysRecording').checked = false; });
  $('alwaysRecording').addEventListener('change', e => { if (e.target.checked) $('alwaysTyping').checked = false; });
  editable(() => api('PATCH', '/api/settings', {
    botName: val('botName'), prefix: val('prefix'), ownerNumber: val('ownerNumber'), mode: val('mode'), timezone: val('timezone'),
    alwaysOnline: val('alwaysOnline'), alwaysTyping: val('alwaysTyping'), alwaysRecording: val('alwaysRecording'), autoRead: val('autoRead'),
    statusAutoView: val('statusAutoView'), statusAutoReact: val('statusAutoReact'), statusEmoji: val('statusEmoji'), statusRandomEmoji: val('statusRandomEmoji'),
    statusEmojiList: csv('statusEmojiList'), statusIgnore: csv('statusIgnore'),
    antiCall: val('antiCall'), antiCallBlock: val('antiCallBlock'), antiCallMessage: val('antiCallMessage'),
    antiDelete: val('antiDelete'), antiDeleteSendTo: val('antiDeleteSendTo'), antiViewOnce: val('antiViewOnce'), antiViewOnceSendTo: val('antiViewOnceSendTo')
  }));
};

const PROVIDERS = [['anthropic', 'Anthropic (Claude)'], ['openai', 'OpenAI'], ['gemini', 'Google Gemini'], ['groq', 'Groq'], ['openrouter', 'OpenRouter'], ['deepseek', 'DeepSeek'], ['ollama', 'Ollama'], ['custom', 'Other (OpenAI-compatible)']];
const DAYS = [['mon', 'Monday'], ['tue', 'Tuesday'], ['wed', 'Wednesday'], ['thu', 'Thursday'], ['fri', 'Friday'], ['sat', 'Saturday'], ['sun', 'Sunday']];

V.business = async arg => {
  refreshStatus();
  const [c, L] = await Promise.all([api('GET', '/api/settings'), api('GET', '/api/businesses')]);
  const bizId = arg ? decodeURIComponent(arg) : L.activeBusiness;
  const b = await api('GET', '/api/businesses/' + encodeURIComponent(bizId));
  const ar = c.autoReply, a = c.ai;
  const faqRow = f => `<div class="field faq"><div class="inline" style="margin-bottom:8px">${input('', (f.keywords || []).join(', '), 'Keywords, separated by commas', 'text', 'fk')}<button class="btn ghost icon sm fdel" type="button" aria-label="Remove">${I('x')}</button></div>${input('', f.reply, 'Reply', 'text', 'fr')}</div>`;
  view().innerHTML = `${head('Business', 'What the bot knows about your business and how it answers customers.')}
    ${section('Profile', field('Business profile', `<div class="inline" data-nodirty>${select('bizPick', bizId, L.businesses.map(x => [x.id, x.name + (x.id === L.activeBusiness ? ' (default)' : '')]))}<button class="btn ghost icon" id="bizNew" type="button" title="New profile">${I('plus')}</button></div>`, 'Use several profiles for several businesses. Choose a profile per chat in Chats.'))}
    ${section('About the business',
      field('Business name', input('bzName', b.name)) +
      field('Instructions for the AI', area('bzInstr', b.instructions, 'Who you are, what you sell, prices, delivery, payment, opening hours, tone. Write it like you would brief a new employee.', 200)) +
      field('Reply language', input('bzLang', b.language, 'Same as the customer')))}
    ${section('Auto-reply',
      switchRow('autoReply', 'Reply to customers automatically', '', ar.enabled) +
      field('How to reply', select('autoReplyMode', ar.mode, [['ai', 'AI writes each reply'], ['message', 'Send one fixed message'], ['keywords', 'Only answer FAQ keywords'], ['agent', 'Wait for me or my AI agent']])) +
      field('Fixed message', area('autoReplyMessage', ar.message, 'Hi! Thanks for your message…', 90), '', 'data-mode="message"') +
      field('Send it again after (hours)', input('autoReplyMessageEveryHours', ar.messageEveryHours, '6', 'number'), 'Per chat. 0 sends it to every message.', 'data-mode="message"') +
      field('Instant reply while waiting', input('agentAckMessage', ar.agentAckMessage, 'Thanks! One moment…'), 'Leave empty to send nothing', 'data-mode="agent"') +
      field('Let the AI answer after (seconds)', input('agentFallbackSeconds', ar.agentFallbackSeconds, '0', 'number'), '0 means never', 'data-mode="agent"') +
      switchRow('understandMedia', 'Understand voice notes and photos', 'Transcribe voice notes and show photos to the AI', ar.understandMedia, 'data-mode="ai agent"') +
      switchRow('autoReplyGroups', 'Reply in groups', 'Only when the bot is mentioned or replied to', ar.groups) +
      field('Pause after I reply myself (minutes)', input('humanTakeoverMinutes', ar.humanTakeoverMinutes, '30', 'number'), 'The bot steps back when you answer a chat from your phone') +
      `<details><summary>Advanced${I('down')}</summary><div class="rows">
        ${switchRow('autoReplyTyping', 'Show typing before replying', '', ar.typing)}
        ${field('Wait for more messages (seconds)', input('autoReplyCooldownSeconds', ar.cooldownSeconds, '2', 'number'), 'Customers often send several messages in a row')}
        ${field('Never reply to', input('autoReplyIgnore', ar.ignore.join(','), 'Numbers, separated by commas'))}
        ${field('Only reply to', input('autoReplyOnly', ar.only.join(','), 'Leave empty to reply to everyone'))}
      </div></details>`)}
    <div data-mode="ai agent">${section('AI model',
      field('Provider', select('provider', a.provider, PROVIDERS)) +
      field('API key', input('apiKey', '', a.apiKey ? 'Saved (' + a.apiKey + '). Type to replace.' : 'Paste your API key', 'password'), a.apiKey ? '' : 'Needed for AI replies.') +
      field('Model', input('model', a.model, 'Default: ' + a.effectiveModel)) +
      field('Server address', input('baseUrl', a.baseUrl, 'https://…/v1', 'url'), 'Only for Ollama and other providers', 'data-prov="ollama custom"') +
      field('Voice notes', select('tprov', a.transcription?.provider || 'auto', [['auto', 'Automatic'], ['groq', 'Groq (free tier)'], ['openai', 'OpenAI Whisper'], ['gemini', 'Gemini'], ['off', 'Off']]), 'Claude can\'t listen to audio. Add a free Groq key below to understand voice notes.') +
      field('Voice notes API key', input('tkey', '', a.transcription?.apiKey ? 'Saved (' + a.transcription.apiKey + ')' : 'Optional', 'password')) +
      `<details><summary>Advanced${I('down')}</summary><div class="rows">
        ${field('Max reply length (tokens)', input('maxTokens', a.maxTokens, '', 'number'))}
        ${field('Creativity (temperature)', input('temperature', a.temperature, '', 'number'), 'Not used by Claude')}
        ${field('Effort (Claude)', select('effort', a.effort || 'low', [['low', 'Low (fast)'], ['medium', 'Medium'], ['high', 'High']]))}
        ${field('Memory (messages per chat)', input('historyLength', a.historyLength, '', 'number'))}
        ${switchRow('vision', 'Show photos to the AI', '', a.vision !== false)}
        ${field('Voice notes model', input('tmodel', a.transcription?.model || '', 'Default'))}
      </div></details>`)}
      <div class="card pad" style="margin-top:12px" data-nodirty><div class="inline">${input('tMsg', 'Hi, what do you sell and how much?')}<button class="btn ghost" id="tBtn" type="button">Test</button></div><div id="tOut" class="small" style="white-space:pre-wrap;margin-top:12px" hidden></div></div>
    </div>
    <div class="sec"><h2>FAQ replies</h2><span class="muted small">Sent instantly when a keyword matches</span></div>
    <div class="card rows" id="faqs">${(b.faqs || []).map(faqRow).join('')}</div>
    <button class="btn ghost block" id="faqAdd" type="button" style="margin-top:10px">${I('plus')}Add FAQ</button>
    ${section('Opening hours',
      switchRow('hEn', 'Use opening hours', 'Outside these hours the bot sends your away message', b.hours?.enabled) +
      field('Timezone', input('hTz', b.hours?.timezone, 'Africa/Dar_es_Salaam')) +
      DAYS.map(([d, n]) => `<div class="row"><div class="txt"><b>${n}</b></div><div style="width:150px">${input('h_' + d, b.hours?.schedule?.[d] || '', 'Closed')}</div></div>`).join('') +
      field('Away message', area('hAway', b.hours?.awayMessage, "We're closed right now and will reply when we open.", 80)))}
    ${bizId !== L.activeBusiness ? `<div class="actions" style="margin-top:20px"><button class="btn ghost" id="bzDefault" type="button">Make default</button><button class="btn danger" id="bzDel" type="button">Delete profile</button></div>` : ''}`;

  const showMode = () => {
    const m = val('autoReplyMode'), p = val('provider');
    view().querySelectorAll('[data-mode]').forEach(el => (el.hidden = !el.dataset.mode.split(' ').includes(m)));
    view().querySelectorAll('[data-prov]').forEach(el => (el.hidden = !el.dataset.prov.split(' ').includes(p)));
    $('faqs').hidden = !$('faqs').children.length;
  };
  $('autoReplyMode').addEventListener('change', showMode); $('provider').addEventListener('change', showMode); showMode();
  const bindFaq = () => view().querySelectorAll('.fdel').forEach(x => (x.onclick = () => { x.closest('.faq').remove(); setDirty(true); showMode(); }));
  $('faqAdd').onclick = () => { $('faqs').insertAdjacentHTML('beforeend', faqRow({})); bindFaq(); setDirty(true); showMode(); };
  bindFaq();
  $('bizPick').onchange = () => { if (dirty && !confirm('Discard unsaved changes?')) { $('bizPick').value = bizId; return; } setDirty(false); location.hash = '#/business/' + encodeURIComponent(val('bizPick')); };
  $('bizNew').onclick = run(async () => { const n = prompt('Name of the new business profile'); if (!n) return; const nb = await api('POST', '/api/businesses', { name: n }); setDirty(false); location.hash = '#/business/' + encodeURIComponent(nb.id); });
  if ($('bzDefault')) $('bzDefault').onclick = run(async () => { await api('POST', `/api/businesses/${encodeURIComponent(bizId)}/activate`); toast('Default profile changed'); go(); });
  if ($('bzDel')) $('bzDel').onclick = run(async () => { if (!confirm('Delete ' + b.name + '?')) return; await api('DELETE', `/api/businesses/${encodeURIComponent(bizId)}`); setDirty(false); location.hash = '#/business'; });
  $('tBtn').onclick = run(async () => {
    if (dirty) toast('Save first to test your latest changes');
    $('tOut').hidden = false; $('tOut').innerHTML = '<span class="spin"></span>';
    const d = await api('POST', '/api/draft', { text: val('tMsg') }); $('tOut').textContent = d.draft;
  });
  editable(async () => {
    const faqs = [...view().querySelectorAll('.faq')].map(r => ({ keywords: r.querySelector('.fk').value.split(',').map(s => s.trim()).filter(Boolean), reply: r.querySelector('.fr').value.trim() })).filter(f => f.keywords.length && f.reply);
    await api('PUT', `/api/businesses/${encodeURIComponent(bizId)}`, {
      name: val('bzName'), language: val('bzLang'), instructions: val('bzInstr'), faqs,
      hours: { enabled: val('hEn'), timezone: val('hTz'), schedule: Object.fromEntries(DAYS.map(([d]) => [d, val('h_' + d).trim()])), awayMessage: val('hAway') }
    });
    await api('PATCH', '/api/settings', {
      autoReply: val('autoReply'), autoReplyMode: val('autoReplyMode'), autoReplyMessage: val('autoReplyMessage'), autoReplyMessageEveryHours: val('autoReplyMessageEveryHours'),
      agentAckMessage: val('agentAckMessage'), agentFallbackSeconds: val('agentFallbackSeconds'), understandMedia: val('understandMedia'),
      autoReplyGroups: val('autoReplyGroups'), autoReplyTyping: val('autoReplyTyping'), autoReplyCooldownSeconds: val('autoReplyCooldownSeconds'),
      humanTakeoverMinutes: val('humanTakeoverMinutes'), autoReplyIgnore: csv('autoReplyIgnore'), autoReplyOnly: csv('autoReplyOnly')
    });
    const ai = { provider: val('provider'), model: val('model'), baseUrl: val('baseUrl'), maxTokens: val('maxTokens'), temperature: val('temperature'), effort: val('effort'), historyLength: val('historyLength'), vision: val('vision'), transcriptionProvider: val('tprov'), transcriptionModel: val('tmodel') };
    if (val('apiKey')) ai.apiKey = val('apiKey');
    if (val('tkey')) ai.transcriptionApiKey = val('tkey');
    await api('PUT', '/api/ai', ai);
    $('apiKey').value = ''; $('tkey').value = '';
  });
};

V.more = () => {
  refreshStatus();
  view().innerHTML = `${head('More', '')}
    ${section('Tools', MORE.slice(0, 5).map(([k, ic, l]) => linkRow('#/' + k, ic, l, MORE_SUB[k], k === 'inbox' && lastStatus?.pendingMessages ? `<span class="badge">${lastStatus.pendingMessages}</span>` : '')).join(''))}
    ${section('Vin Bot', linkRow('#/deploy', 'upload', 'Deploy a new bot', 'Heroku, Render, Koyeb, Railway, a VPS…') + linkRow('#/bots', 'server', 'Your bots', bots.length + ' on this device') + linkRow('#/install', 'phone', 'Install the app', 'Add Vin Bot to your home screen') + linkRow(REPO_DEFAULT + '#readme', 'github', 'Source code and guide', 'GitHub'))}`;
};

V.chats = async () => {
  refreshStatus();
  const draw = async () => {
    const chats = await api('GET', '/api/chats?limit=150');
    if (current !== 'chats') return;
    view().innerHTML = `${head('Chats', 'Recent conversations on your number.')}` + (chats.length ? `<div class="card rows">${chats.map(c => {
      const nm = c.name || '+' + c.jid.split('@')[0];
      return `<a class="row" href="#/chat/${encodeURIComponent(c.jid)}"><span class="av">${esc(initials(nm))}</span><div class="txt"><b>${esc(nm)}${c.paused ? '<span class="tag">Paused</span>' : ''}${c.isGroup ? '<span class="tag">Group</span>' : ''}</b><small>${esc(c.lastMessage)}</small></div><span class="end" style="flex-direction:column;align-items:flex-end;gap:4px"><small>${c.lastTs ? ago(c.lastTs) : ''}</small>${c.unread ? `<span class="badge">${c.unread}</span>` : ''}</span></a>`;
    }).join('')}</div>` : empty('chat', 'No chats yet', 'Conversations appear here once WhatsApp is paired.'));
  };
  await draw(); timer = setInterval(run(draw), 8000);
};

V.chat = async arg => {
  const jid = decodeURIComponent(arg || '');
  const draw = async keep => {
    const [msgs, chats, L] = await Promise.all([api('GET', `/api/chats/${encodeURIComponent(jid)}/messages?limit=80`), api('GET', '/api/chats?limit=300'), api('GET', '/api/businesses')]);
    const c = chats.find(x => x.jid === jid) || { jid }, nm = c.name || '+' + jid.split('@')[0];
    const typed = keep && $('rtext') ? $('rtext').value : '';
    const bottom = !keep || innerHeight + scrollY >= document.body.scrollHeight - 80;
    view().innerHTML = `<a class="back" href="#/chats">${I('left')}Chats</a>
      <div class="head" style="display:flex;align-items:center;gap:12px"><span class="av">${esc(initials(nm))}</span><div style="flex:1;min-width:0"><h1 style="font-size:20px">${esc(nm)}</h1><p class="small" style="margin:0">${c.paused ? 'Bot paused in this chat' : 'Bot active in this chat'}</p></div>
        <button class="btn ghost sm" id="cTog" type="button">${c.paused ? 'Resume bot' : 'Pause bot'}</button></div>
      ${L.businesses.length > 1 ? `<div class="card" style="margin-bottom:16px">${field('Business profile for this chat', select('cBiz', L.chatAssignments[jid] || '', [['', 'Default (' + (L.businesses.find(x => x.id === L.activeBusiness)?.name || L.activeBusiness) + ')'], ...L.businesses.map(x => [x.id, x.name])]))}</div>` : ''}
      <div class="thread">${msgs.map(m => `<div class="msg ${m.fromMe ? 'me' : ''}">${esc(m.text)}<div class="meta">${m.fromMe ? (m.byBot ? 'Bot' : 'You') : esc(m.senderName || '')} · ${new Date(m.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div></div>`).join('') || empty('chat', 'No messages')}</div>
      <div class="composer"><button class="btn ghost icon" id="cDraft" type="button" title="Write with AI">${I('wand')}</button><textarea id="rtext" rows="1" placeholder="Message">${esc(typed)}</textarea><button class="btn icon" id="cSend" type="button" title="Send">${I('send')}</button></div>`;
    if (bottom) scrollTo(0, document.body.scrollHeight);
    $('cSend').onclick = run(async () => { const t = $('rtext').value.trim(); if (!t) return; await api('POST', `/api/chats/${encodeURIComponent(jid)}/reply`, { text: t }); $('rtext').value = ''; draw(); });
    $('cDraft').onclick = run(async () => { $('rtext').value = 'Writing…'; $('rtext').value = (await api('POST', '/api/draft', { chat: jid })).draft; });
    $('cTog').onclick = run(async () => { await api('POST', `/api/chats/${encodeURIComponent(jid)}/${c.paused ? 'resume' : 'pause'}`, {}); draw(true); });
    if ($('cBiz')) $('cBiz').onchange = run(async () => { await api('PUT', `/api/chats/${encodeURIComponent(jid)}/business`, { businessId: val('cBiz') || undefined }); toast('Profile changed'); });
  };
  await draw();
  timer = setInterval(() => { if (!$('rtext') || !$('rtext').value) run(draw)(true); }, 7000);
};

V.inbox = async () => {
  refreshStatus();
  const p = await api('GET', '/api/pending');
  view().innerHTML = `${head('Inbox', 'In agent mode, customer messages wait here until you or your AI agent answers.')}` +
    (p.length ? p.map((m, i) => `<div class="card" style="margin-bottom:12px"><div class="row"><span class="av">${esc(initials(m.senderName || m.chatId))}</span><div class="txt"><b>${esc(m.senderName || '+' + m.chatId.split('@')[0])}</b><small>${ago(m.timestamp || m.queuedAt || Date.now())}</small></div></div>
      <div style="padding:0 16px 16px"><p style="margin:0 0 12px;white-space:pre-wrap">${esc(m.text)}</p>${area('pr' + i, '', 'Your reply', 70)}
      <div class="actions" style="margin-top:10px"><button class="btn sm" data-a="send" data-i="${i}" type="button">Send</button><button class="btn ghost sm" data-a="draft" data-i="${i}" type="button">Write with AI</button><button class="btn ghost sm" data-a="skip" data-i="${i}" type="button">Dismiss</button></div></div></div>`).join('')
      : empty('inbox', 'All caught up', 'No messages are waiting.'));
  view().querySelectorAll('[data-a]').forEach(b => (b.onclick = run(async () => {
    const m = p[b.dataset.i], ta = $('pr' + b.dataset.i);
    if (b.dataset.a === 'send') { await api('POST', `/api/chats/${encodeURIComponent(m.chatId)}/reply`, { text: ta.value }); toast('Sent'); V.inbox(); }
    if (b.dataset.a === 'draft') { ta.value = 'Writing…'; ta.value = (await api('POST', '/api/draft', { chat: m.chatId })).draft; }
    if (b.dataset.a === 'skip') { await api('DELETE', `/api/pending/${encodeURIComponent(m.id)}`); V.inbox(); }
  })));
};

V.broadcast = async () => {
  refreshStatus();
  const st = await api('GET', '/api/broadcast');
  const prog = s => s.total ? `${s.sent} of ${s.total} sent${s.failed ? ', ' + s.failed + ' failed' : ''}${s.running ? '' : ' · finished'}` : 'No broadcast yet';
  view().innerHTML = `${head('Broadcast', 'Send one message to every group your number is in.')}
    <div class="card rows">${field('Message', area('bcText', '', 'Write your announcement…', 140))}
      ${field('Pause between groups (seconds)', input('bcDelay', 5, '', 'number'), 'A longer pause looks more natural and is safer for your number.')}
      <div class="field"><button class="btn block" id="bcGo" type="button" ${st.running ? 'disabled' : ''}>${I('megaphone')}Send to all groups</button></div></div>
    ${section('Last broadcast', `<div class="row"><div class="txt"><b id="bcProg">${prog(st)}</b>${st.text ? `<small>${esc(st.text)}</small>` : ''}</div></div>`)}
    <div class="note" style="margin-top:16px">${I('info')}<span>Groups where only admins can post are skipped unless you are an admin. Many identical messages can get a number restricted by WhatsApp, so use this sparingly.</span></div>`;
  $('bcGo').onclick = run(async () => {
    const t = val('bcText').trim(); if (!t) throw new Error('Write a message first');
    if (!confirm('Send this message to all your groups?')) return;
    const r = await api('POST', '/api/broadcast', { text: t, delaySeconds: val('bcDelay') });
    toast(`Sending to ${r.groups} groups`); V.broadcast();
  });
  if (st.running) timer = setInterval(run(async () => { const s = await api('GET', '/api/broadcast'); if ($('bcProg')) $('bcProg').textContent = prog(s); if (!s.running) { clearInterval(timer); V.broadcast(); } }), 3000);
};

V.agents = () => {
  refreshStatus();
  const b = bot(), mcp = baseOf(b) + '/mcp';
  const cli = `claude mcp add --transport http vinbot ${mcp} --header "Authorization: Bearer ${b.token}"`;
  const json = JSON.stringify({ mcpServers: { vinbot: { command: 'npx', args: ['-y', 'mcp-remote', mcp, '--header', 'Authorization: Bearer ' + b.token] } } }, null, 2);
  const block = (title, sub, text) => `<div class="sec"><h2>${title}</h2><button class="btn ghost sm" data-c="${esc(text)}" type="button">${I('copy')}Copy</button></div>${sub ? `<p class="muted small" style="margin:-4px 0 10px">${sub}</p>` : ''}<pre class="out">${esc(text)}</pre>`;
  view().innerHTML = `${head('AI agents', 'Any MCP-capable AI agent can read chats, reply and change settings. In Business, set “How to reply” to “Wait for me or my AI agent” to let it answer customers.')}
    ${block('MCP address', 'Send the header Authorization: Bearer followed by your API token.', mcp)}
    ${block('Claude Code', '', cli)}
    ${block('Claude Desktop, Cursor and others', 'Paste into the app\'s MCP settings file.', json)}
    ${block('REST API', '', `curl -H "Authorization: Bearer ${b.token}" ${baseOf(b)}/api/status`)}`;
  view().querySelectorAll('[data-c]').forEach(x => (x.onclick = () => copy(x.dataset.c)));
};

V.backup = () => {
  refreshStatus();
  view().innerHTML = `${head('Backup', 'Heroku, Render, Koyeb and Hugging Face erase files on every restart. Save these two values as environment variables on your host so the bot stays paired and keeps its settings.')}
    ${section('Values', `<div class="row"><div class="txt"><b>SESSION_ID</b><small>Keeps WhatsApp paired. Gives full access to the account: keep it secret.</small></div><button class="btn ghost sm" id="exS" type="button">Show</button></div>
      <div class="row"><div class="txt"><b>BOT_CONFIG</b><small>Keeps every setting, including API keys.</small></div><button class="btn ghost sm" id="exC" type="button">Show</button></div>`)}
    <div id="exBox" hidden style="margin-top:12px"><pre class="out" id="exOut"></pre><button class="btn block" id="exCopy" type="button" style="margin-top:10px">${I('copy')}Copy value</button></div>
    ${section('AI memory', `<div class="row"><div class="txt"><b>Clear AI memory</b><small>The AI forgets earlier messages in every chat.</small></div><button class="btn danger sm" id="clr" type="button">Clear</button></div>`)}`;
  const show = (k, v) => { $('exBox').hidden = false; $('exOut').textContent = k + '=' + v; $('exCopy').onclick = () => copy(v); };
  $('exS').onclick = run(async () => show('SESSION_ID', (await api('GET', '/api/export/session')).SESSION_ID));
  $('exC').onclick = run(async () => show('BOT_CONFIG', (await api('GET', '/api/export/config')).BOT_CONFIG));
  $('clr').onclick = run(async () => { if (confirm('Clear the AI memory of all chats?')) { await api('DELETE', '/api/memory'); toast('Cleared'); } });
};

V.bots = () => {
  refreshStatus();
  view().innerHTML = `${head('Your bots', 'Saved on this device only. Switch bots from the name at the top.')}
    <div class="card rows">${bots.map(b => `<button class="row" data-id="${esc(b.id)}" type="button"><span class="ic">${I('server')}</span><div class="txt"><b>${esc(b.name || 'Vin Bot')}</b><small>${esc(baseOf(b))}</small></div><span class="end">${b.id === bot()?.id ? '<span class="tag">Active</span>' : ''}${I('right')}</span></button>`).join('') || '<div class="row muted">No bots yet</div>'}</div>
    <div class="actions" style="margin-top:16px"><button class="btn" id="add" type="button">${I('plus')}Connect a bot</button><a class="btn ghost" href="#/deploy">${I('upload')}Deploy new</a></div>`;
  view().querySelectorAll('[data-id]').forEach(el => (el.onclick = () => botForm({ id: el.dataset.id })));
  $('add').onclick = () => botForm();
};

V.install = () => {
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent), standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  view().innerHTML = `${head('Install the app', 'Vin Bot works like a normal app from your home screen.')}
    <div class="card pad" style="text-align:center"><img src="icons/icon.svg" width="64" height="64" alt="" style="border-radius:16px">
    <p>${standalone ? 'Installed. You are using the app.' : installPrompt ? 'Add Vin Bot to your home screen.' : ios ? 'In Safari, tap Share, then Add to Home Screen.' : 'Open your browser menu and choose Install app or Add to Home screen.'}</p>
    ${installPrompt && !standalone ? '<button class="btn" id="inst" type="button">Install</button>' : ''}</div>`;
  if ($('inst')) $('inst').onclick = async () => { installPrompt.prompt(); await installPrompt.userChoice; installPrompt = null; V.install(); };
};

// ---------- deploy ----------
const ENV_FIELDS = [
  { k: 'SESSION_ID', label: 'Session ID', secret: true, link: true, area: true, req: true, hint: 'From the Pair WhatsApp step. Keeps the bot paired.' },
  { k: 'OWNER_NUMBER', label: 'Your WhatsApp number', ph: '255712345678', type: 'tel', req: true, hint: 'Country code and number, no +' },
  { k: 'API_TOKEN', label: 'API token', token: true, req: true, hint: 'The password for this app and for AI agents. Keep it secret.' },
  { k: 'BOT_NAME', label: 'Bot name', def: 'Vin Bot' },
  { k: 'PREFIX', label: 'Command prefix', def: '.', adv: true },
  { k: 'TIMEZONE', label: 'Timezone', def: (Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'), adv: true },
  { k: 'AI_PROVIDER', label: 'AI provider', opts: PROVIDERS.filter(p => p[0] !== 'ollama'), def: 'anthropic', adv: true },
  { k: 'AI_API_KEY', label: 'AI API key', secret: true, type: 'password', hint: 'You can also add it later in the app, under Business.', adv: true },
  { k: 'BUSINESS_NAME', label: 'Business name', def: 'My Business', adv: true },
  { k: 'BUSINESS_INSTRUCTIONS', label: 'Instructions for the AI', area: true, ph: 'What you sell, prices, delivery, tone…', adv: true },
  { k: 'GROQ_API_KEY', label: 'Groq API key (voice notes)', secret: true, type: 'password', adv: true },
  { k: 'AI_MODEL', label: 'AI model', ph: 'Default', adv: true },
  { k: 'AUTO_STATUS_VIEW', label: 'Auto view status', bool: true, def: 'true', adv: true },
  { k: 'AUTO_STATUS_REACT', label: 'Auto like status', bool: true, def: 'false', adv: true },
  { k: 'AUTO_REPLY', label: 'Auto-reply on at start', bool: true, def: 'false', adv: true },
  { k: 'BOT_CONFIG', label: 'BOT_CONFIG', secret: true, area: true, adv: true, hint: 'From Backup, to keep your settings' }
];
function deployState() {
  const s = LS.get('deploy', {}), env = {};
  for (const f of ENV_FIELDS) env[f.k] = s.env?.[f.k] ?? f.def ?? '';
  if (!env.API_TOKEN) env.API_TOKEN = genToken();
  return { env, repo: s.repo || REPO_DEFAULT, branch: s.branch || BRANCH_DEFAULT, appName: s.appName || 'vin-bot', secretsInLinks: !!s.secretsInLinks };
}
V.deploy = () => {
  if (bot()) refreshStatus();
  const s = deployState();
  const f2h = f => {
    const id = 'e_' + f.k, v = s.env[f.k];
    if (f.bool) return switchRow(id, f.label, '', v === 'true');
    if (f.opts) return field(f.label, select(id, v, f.opts), f.hint);
    if (f.area) return field(f.label, area(id, v, f.ph || '', f.adv ? 70 : 100), f.hint);
    if (f.token) return field(f.label, `<div class="inline">${input(id, v)}<button class="btn ghost icon" id="regen" type="button" title="New token">${I('refresh')}</button></div>`, f.hint);
    return field(f.label, input(id, v, f.ph || '', f.type || 'text'), f.hint);
  };
  view().innerHTML = `${bot() ? '' : `<a class="back" href="#/start">${I('left')}Back</a>`}${head('Deploy the bot', 'Put your bot on a server so it runs day and night. The buttons open the host with your settings filled in.')}
    ${s.env.SESSION_ID ? '' : `<div class="note" style="margin-bottom:12px">${I('info')}<span>Pair WhatsApp first to get your session ID. <a href="#/pair">Pair now</a></span></div>`}
    ${section('1. Your settings', ENV_FIELDS.filter(f => !f.adv).map(f2h).join(''))}
    <div class="card" style="margin-top:12px"><details><summary>More settings (optional, you can change them later in the app)${I('down')}</summary><div class="rows">
      ${ENV_FIELDS.filter(f => f.adv).map(f2h).join('')}
      ${field('App name', input('d_app', s.appName))}
      ${field('GitHub repository', input('d_repo', s.repo, REPO_DEFAULT, 'url'), 'Use your own fork if you changed the code.')}
      ${field('Branch', input('d_branch', s.branch))}
      ${switchRow('d_secrets', 'Put secret keys in deploy links', 'Off: add the AI key, Groq key and BOT_CONFIG on the host yourself', s.secretsInLinks)}
    </div></details></div>
    <div class="sec"><h2>2. Choose a host</h2></div><div class="card rows" id="hosts"></div>
    <pre class="out" id="dOut" hidden style="margin-top:12px"></pre>
    ${section('3. After it is running', `<div class="field"><ol class="steps"><li>Wait until the host says it is live (about 5 minutes)</li><li>The bot sends you a WhatsApp message with a <b>Manage your bot</b> link</li><li>Tap it: your dashboard opens, already logged in</li></ol></div><div class="field"><button class="btn ghost block" id="dAdd" type="button">No message? Connect it by hand</button></div>`)}`;
  const collect = () => {
    const env = {};
    for (const f of ENV_FIELDS) { const v = val('e_' + f.k); env[f.k] = f.bool ? String(!!v) : (v || '').trim(); }
    const st = { env, repo: (val('d_repo') || REPO_DEFAULT).trim().replace(/\/+$/, '').replace(/\.git$/, ''), branch: (val('d_branch') || BRANCH_DEFAULT).trim(), appName: (val('d_app') || 'vin-bot').trim().toLowerCase().replace(/[^a-z0-9-]/g, '-'), secretsInLinks: !!val('d_secrets') };
    LS.set('deploy', { ...LS.get('deploy', {}), ...st }); return st;
  };
  const draw = () => { const st = collect(); $('hosts').innerHTML = hostsHtml(st); bindHosts(st); };
  view().querySelectorAll('input,select,textarea').forEach(el => el.addEventListener(el.type === 'checkbox' || el.tagName === 'SELECT' ? 'change' : 'input', draw));
  $('regen').onclick = () => { $('e_API_TOKEN').value = genToken(); draw(); };
  $('dAdd').onclick = () => { const st = collect(); LS.set('deploy', { ...st, deployed: true }); botForm({ token: st.env.API_TOKEN }); };
  draw();
};
function envPairs(st, forLink) {
  return ENV_FIELDS.filter(f => st.env[f.k] !== '' && (!forLink || !f.secret || f.link || st.secretsInLinks) && !(forLink && f.def !== undefined && st.env[f.k] === f.def && f.k !== 'BOT_NAME')).map(f => [f.k, st.env[f.k]]);
}
const dotenv = st => envPairs(st, false).map(([k, v]) => `${k}=${/[\s#"'$`\\]/.test(v) ? JSON.stringify(v) : v}`).join('\n');
function hostsHtml(st) {
  const q = envPairs(st, true).map(([k, v]) => `env[${encodeURIComponent(k)}]=${encodeURIComponent(v)}`).join('&');
  const tree = st.branch && st.branch !== 'main' ? `${st.repo}/tree/${encodeURIComponent(st.branch)}` : st.repo;
  const heroku = `https://www.heroku.com/deploy?template=${encodeURI(tree)}${q ? '&' + q : ''}`;
  const koyeb = `https://app.koyeb.com/deploy?type=git&builder=dockerfile&repository=${encodeURI(st.repo.replace(/^https?:\/\//, ''))}&branch=${encodeURIComponent(st.branch)}&name=${encodeURIComponent(st.appName)}&ports=3000;http;/${q ? '&' + q : ''}`;
  const render = `https://render.com/deploy?repo=${encodeURI(tree)}`;
  const miss = ENV_FIELDS.filter(f => f.req && !st.env[f.k]).map(f => f.label);
  const H = (logo, name, tag, note, actions) => `<div class="host"><span class="logo">${logo}</span><div class="txt" style="flex:1;min-width:0"><b>${name}</b>${tag}<small style="display:block;color:var(--mute);font-size:13px;margin-top:2px">${note}</small></div><div class="actions" style="flex:none">${actions}</div></div>`;
  const free = '<span class="tag free">Free</span>', paid = t => `<span class="tag">${t}</span>`;
  const open = (href, label = 'Deploy') => `<a class="btn sm" href="${esc(href)}" target="_blank" rel="noopener">${label}</a>`;
  const btn = (attr, label) => `<button class="btn ghost sm" ${attr} type="button">${label}</button>`;
  return (miss.length ? `<div class="row"><div class="txt"><small style="color:var(--amber)">Fill in: ${miss.join(', ')}</small></div></div>` : '') +
    H('R', 'Render', free + ' <span class="tag">Recommended</span>', 'Free, no card needed. Sign in with GitHub, then paste your session ID and number when asked.', btn('data-copy="sid"', 'Copy session ID') + open(render)) +
    H('K', 'Koyeb', free, 'Values filled in for you.', open(koyeb)) +
    H('H', 'Heroku', paid('From $5/mo'), 'Values filled in for you. Most reliable.', open(heroku)) +
    H('R', 'Railway', paid('Trial, then ~$5/mo'), 'Deploy from GitHub, then paste the values in Variables, Raw editor.', btn('data-copy="env"', 'Copy values') + open('https://railway.com/new', 'Open')) +
    H('HF', 'Hugging Face', free, 'New Docker Space, add the values as Secrets, plus PORT=7860.', btn('data-copy="hf"', 'Copy values') + open('https://huggingface.co/new-space?sdk=docker', 'Open')) +
    H('VM', 'Oracle or Google Cloud', free, 'Always-free virtual machine that never sleeps.', btn('data-show="vps"', 'Commands')) +
    H('D', 'Any VPS or PC', '', 'Docker on any Linux server.', btn('data-show="docker"', 'docker run') + btn('data-download="env"', '.env'));
}
function scripts(st) {
  const env = dotenv(st), dir = st.appName;
  return {
    env, hf: env + '\nPORT=7860', sid: st.env.SESSION_ID || '',
    vps: `# 1. Install Docker (skip if installed)\ncurl -fsSL https://get.docker.com | sh\n\n# 2. Get Vin Bot\ngit clone -b ${st.branch} ${st.repo} ${dir} && cd ${dir}\ncat > .env <<'EOF'\n${env}\nEOF\n\n# 3. Build and run (restarts by itself)\ndocker build -t vin-bot .\ndocker run -d --name ${dir} --restart unless-stopped --env-file .env -p 3000:3000 \\\n  -v ${dir}-data:/app/data -v ${dir}-session:/app/session vin-bot\n\n# 4. Free https address for the app\ndocker run -d --name ${dir}-tunnel --restart unless-stopped --network host cloudflare/cloudflared tunnel --url http://localhost:3000\ndocker logs ${dir}-tunnel 2>&1 | grep -o 'https://[^ ]*trycloudflare.com'`,
    docker: `docker run -d --name ${dir} --restart unless-stopped -p 3000:3000 \\\n  -v ${dir}-data:/app/data -v ${dir}-session:/app/session \\\n` + envPairs(st, false).map(([k, v]) => `  -e ${k}=${JSON.stringify(v)} \\`).join('\n') + `\n  $(docker build -q ${st.repo}.git#${st.branch})`
  };
}
function bindHosts(st) {
  const S = scripts(st);
  $('hosts').querySelectorAll('[data-copy]').forEach(b => (b.onclick = () => copy(S[b.dataset.copy])));
  $('hosts').querySelectorAll('[data-show]').forEach(b => (b.onclick = () => { const o = $('dOut'); o.textContent = S[b.dataset.show]; o.hidden = false; o.scrollIntoView({ behavior: 'smooth', block: 'center' }); }));
  $('hosts').querySelectorAll('[data-download]').forEach(b => (b.onclick = () => download('.env', S.env + '\n')));
}

// ---------- router ----------
let current = 'home';
const PUBLIC = ['start', 'pair', 'login', 'deploy', 'install', 'bots'];
async function route() {
  clearInterval(timer); timer = null; closeSheet(); saver = null; setDirty(false);
  view().removeEventListener('input', onEdit); view().removeEventListener('change', onEdit);
  const [name, arg] = (location.hash.replace(/^#\/?/, '') || (bot() ? 'home' : 'start')).split('/');
  current = V[name] ? name : bot() ? 'home' : 'start';
  renderChrome(current);
  scrollTo(0, 0);
  if (!bot() && !PUBLIC.includes(current)) { current = 'start'; renderChrome(current); return V.start(); }
  loading();
  try { await V[current](arg); } catch (e) {
    view().innerHTML = `${empty('info', 'Something went wrong', esc(e.message))}<div class="actions" style="max-width:360px;margin:0 auto"><button class="btn" id="retry" type="button">Try again</button>${bot() ? '<button class="btn ghost" id="editBot" type="button">Edit bot</button>' : ''}</div>`;
    $('retry').onclick = route;
    if ($('editBot')) $('editBot').onclick = () => botForm({ id: bot().id });
  }
}
let lastHash = location.hash;
function go() { lastHash = location.hash; route(); }
addEventListener('hashchange', () => {
  if (dirty && !confirm('You have unsaved changes. Leave without saving?')) { history.replaceState(null, '', lastHash || '#/home'); return; }
  go();
});
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installPrompt = e; });

// ---------- boot ----------
(function boot() {
  const qs = new URLSearchParams(location.search);
  if (qs.get('token')) { // one-tap link from the bot's .app command
    const url = (qs.get('url') || '').replace(/\/+$/, '');
    const ex = bots.find(b => baseOf(b) === (url || location.origin));
    if (ex) { ex.token = qs.get('token'); activeId = ex.id; }
    else { const nb = { id: 'b' + Date.now().toString(36), name: qs.get('name') || '', url, token: qs.get('token') }; bots.push(nb); activeId = nb.id; }
    saveBots(); history.replaceState(null, '', location.pathname + location.hash);
  }
  if (!activeId && bots[0]) activeId = bots[0].id;
  go();
})();
if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => { }));
