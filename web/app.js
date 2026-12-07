/* Vin Bot — manager app (PWA). Talks to one or more Vin Bot servers over their REST API.
 * Bots are saved on this device only (localStorage): { id, name, url, token }. */
'use strict';

const REPO_DEFAULT = 'https://github.com/adobe4/Knightbot-MD';
const BRANCH_DEFAULT = 'main';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const view = () => $('view');
let timer = null;
let installPrompt = null;

// ---------- storage ----------
const LS = { get: (k, d) => { try { return JSON.parse(localStorage.getItem('vinbot.' + k)) ?? d; } catch { return d; } }, set: (k, v) => localStorage.setItem('vinbot.' + k, JSON.stringify(v)) };
let bots = LS.get('bots', []);
let activeId = LS.get('active', null);
const bot = () => bots.find(b => b.id === activeId) || bots[0] || null;
const saveBots = () => { LS.set('bots', bots); LS.set('active', activeId); };
const baseOf = b => (b.url || location.origin).replace(/\/+$/, '');

// ---------- ui helpers ----------
function toast(msg, err) {
  const t = $('toast'); t.textContent = msg; t.className = 'toast' + (err ? ' err' : ''); t.style.display = 'block';
  clearTimeout(t._h); t._h = setTimeout(() => (t.style.display = 'none'), 3200);
}
function openSheet(html) { $('sheet').innerHTML = html; $('sheet').classList.add('on'); $('sheetBg').classList.add('on'); }
function closeSheet() { $('sheet').classList.remove('on'); $('sheetBg').classList.remove('on'); }
$('sheetBg').onclick = closeSheet;
const run = fn => async (...a) => { try { return await fn(...a); } catch (e) { toast(e.message, true); } };
const sw = (id, on) => `<label class="sw"><input type="checkbox" id="${id}" ${on ? 'checked' : ''}><span></span></label>`;
const li = (icon, title, sub, right = '<span class="go">›</span>', href) =>
  `<${href ? `a href="${href}"` : 'div'} class="li"><span class="ic">${icon}</span><span class="lt"><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</span>${right}</${href ? 'a' : 'div'}>`;
const swRow = (id, title, sub, on, icon = '•') => li(icon, title, sub, sw(id, on));
const inRow = (label, input, hint) => `<div class="li col"><label>${label}</label>${input}${hint ? `<small class="muted">${hint}</small>` : ''}</div>`;
const txt = (id, v, ph = '', type = 'text') => `<input type="${type}" id="${id}" value="${esc(v)}" placeholder="${esc(ph)}" autocomplete="off">`;
const num = (id, v) => `<input type="number" inputmode="decimal" id="${id}" value="${esc(v)}" step="any">`;
const sel = (id, v, opts) => `<select id="${id}">${opts.map(o => { const [val, lab] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(val)}" ${val === v ? 'selected' : ''}>${esc(lab)}</option>`; }).join('')}</select>`;
const val = id => { const e = $(id); if (!e) return undefined; return e.type === 'checkbox' ? e.checked : e.type === 'number' ? Number(e.value) : e.value; };
const csv = id => (val(id) || '').split(',').map(s => s.trim()).filter(Boolean);
const loading = () => { view().innerHTML = '<div class="empty"><span class="spin"></span></div>'; };
const ago = t => { const s = (Date.now() - new Date(t)) / 1000; return s < 60 ? 'now' : s < 3600 ? Math.floor(s / 60) + 'm' : s < 86400 ? Math.floor(s / 3600) + 'h' : new Date(t).toLocaleDateString(); };
async function copy(text) { try { await navigator.clipboard.writeText(text); toast('Copied'); } catch { prompt('Copy:', text); } }
function download(name, text) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }
const genToken = () => [...crypto.getRandomValues(new Uint8Array(24))].map(b => b.toString(16).padStart(2, '0')).join('');

// ---------- api ----------
async function api(method, path, body, b = bot()) {
  if (!b) throw new Error('Add a bot first');
  let r;
  try {
    r = await fetch(baseOf(b) + path, { method, headers: { Authorization: 'Bearer ' + b.token, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  } catch {
    const mixed = location.protocol === 'https:' && baseOf(b).startsWith('http:');
    throw new Error(mixed ? 'This app is on HTTPS, so the bot URL must be HTTPS too' : 'Bot unreachable. Check the URL and that it is running.');
  }
  let d = {}; try { d = await r.json(); } catch { }
  if (r.status === 401) throw new Error('Wrong API token for this bot');
  if (!r.ok) throw new Error(d.error || 'HTTP ' + r.status);
  return d;
}

async function refreshHeader() {
  const b = bot();
  $('botTitle').textContent = b ? b.name || 'Vin Bot' : 'Vin Bot';
  $('botSub').textContent = b ? baseOf(b).replace(/^https?:\/\//, '') : 'No bot added';
  $('connDot').className = 'dot';
  if (!b) return null;
  try {
    const s = await api('GET', '/api/status');
    $('connDot').className = 'dot ' + (s.connection === 'open' ? 'ok' : 'warn');
    $('botSub').textContent = s.connection === 'open' ? (s.user?.id?.split(':')[0].split('@')[0] ? '+' + s.user.id.split(':')[0].split('@')[0] : 'Connected') : 'WhatsApp: ' + s.connection;
    $('inboxBadge').textContent = s.pendingMessages || '';
    if (s.botName && s.botName !== b.name) { b.name = s.botName; saveBots(); $('botTitle').textContent = b.name; }
    return s;
  } catch (e) { $('connDot').className = 'dot err'; $('botSub').textContent = e.message; throw e; }
}

// ---------- bots ----------
function botSheet(prefill = {}) {
  const b = prefill.id ? bots.find(x => x.id === prefill.id) : null;
  const p = { name: '', url: '', token: '', ...b, ...prefill };
  openSheet(`<h2>${b ? 'Edit bot' : 'Add a bot'}</h2>
    <p class="muted small">Your bot's web address and its <b>API token</b> (send <code>.apitoken</code> to the bot on WhatsApp, or find it in the logs).</p>
    <div class="list">
      ${inRow('Name', txt('bName', p.name, 'My shop bot'))}
      ${inRow('Bot URL', txt('bUrl', p.url, 'https://my-bot.up.railway.app', 'url'), 'Leave empty if this app is opened from the bot itself.')}
      ${inRow('API token', txt('bToken', p.token, 'API_TOKEN', 'password'))}
    </div>
    <div class="btns"><button class="btn" id="bSave">${b ? 'Save' : 'Connect'}</button>${b ? '<button class="btn danger" id="bDel">Remove</button>' : ''}</div>`);
  $('bSave').onclick = run(async () => {
    let url = val('bUrl').trim().replace(/\/+$/, '');
    if (url && !/^https?:\/\//.test(url)) url = 'https://' + url;
    const nb = { id: b?.id || 'b' + Date.now().toString(36), name: val('bName').trim(), url, token: val('bToken').trim() };
    $('bSave').disabled = true; $('bSave').innerHTML = '<span class="spin"></span>';
    try {
      const s = await api('GET', '/api/status', null, nb);
      nb.name = nb.name || s.botName || 'Vin Bot';
      if (b) Object.assign(b, nb); else bots.push(nb);
      activeId = nb.id; saveBots(); closeSheet(); toast('Connected to ' + nb.name);
      route();
    } finally { $('bSave').disabled = false; $('bSave').textContent = b ? 'Save' : 'Connect'; }
  });
  if (b) $('bDel').onclick = () => { if (!confirm('Remove ' + (b.name || 'this bot') + ' from this device?')) return; bots = bots.filter(x => x.id !== b.id); activeId = bots[0]?.id || null; saveBots(); closeSheet(); route(); };
}

$('botSwitch').onclick = () => {
  openSheet(`<h2>Your bots</h2><div class="list">${bots.map(b => `<button class="li" data-id="${esc(b.id)}"><span class="ic">🤖</span><span class="lt"><b>${esc(b.name || 'Vin Bot')}</b><small>${esc(baseOf(b))}</small></span>${b.id === bot()?.id ? '<span class="ok">✓</span>' : ''}</button>`).join('') || '<div class="li muted">No bots yet</div>'}</div>
    <div class="btns"><button class="btn" id="addB">＋ Add bot</button><a class="btn sec" href="#/deploy" id="depB">🚀 Deploy new</a></div>`);
  document.querySelectorAll('#sheet [data-id]').forEach(el => (el.onclick = () => { activeId = el.dataset.id; saveBots(); closeSheet(); route(); }));
  $('addB').onclick = () => botSheet();
  $('depB').onclick = closeSheet;
};

// ---------- views ----------
const V = {};

V.welcome = () => {
  view().innerHTML = `
    <div class="card hero center" style="padding:28px 18px">
      <img src="icons/icon.svg" width="76" height="76" alt="" style="border-radius:20px;box-shadow:0 10px 30px rgba(0,0,0,.25)">
      <h1 style="margin:14px 0 4px">Vin Bot</h1>
      <p class="muted" style="margin:0">WhatsApp business bot: AI auto-replies, auto status view &amp; like, anti-delete, AI-agent control.</p>
    </div>
    <div class="list">
      <button class="li" id="wAdd"><span class="ic">🔌</span><span class="lt"><b>I already have a bot</b><small>Connect with its URL and API token</small></span><span class="go">›</span></button>
      ${li('🚀', 'Deploy a new bot', 'Heroku, Render, Koyeb, Railway, VPS… with your settings', undefined, '#/deploy')}
      ${li('📲', 'Install this app', 'Add Vin Bot to your home screen', undefined, '#/install')}
    </div>`;
  $('wAdd').onclick = () => botSheet();
};

V.home = async () => {
  if (!bot()) return V.welcome();
  loading();
  const s = await refreshHeader();
  const c = await api('GET', '/api/settings');
  const st = s.stats || {};
  const linked = s.connection === 'open';
  view().innerHTML = `
    <div class="card hero">
      <div class="inline" style="justify-content:space-between">
        <div><div class="muted small">WhatsApp</div><div style="font-size:1.3rem;font-weight:700">${linked ? '● Connected' : '○ ' + esc(s.connection)}</div>
        <div class="muted small">${s.user ? esc(s.user.name || '') + ' +' + esc(s.user.id.split(':')[0].split('@')[0]) : 'Not linked yet'}</div></div>
        ${linked ? '' : '<a class="btn sec" href="#/link" style="background:#fff;color:#4f46e5">Link now</a>'}
      </div>
      <div class="muted small" style="margin-top:10px">AI: ${esc(s.ai.provider)} · ${esc(s.ai.model)} ${s.ai.hasKey ? '🔑' : '⚠️ no key'} · Business: ${esc(s.activeBusiness)} · Up ${Math.round(s.uptimeSeconds / 60)} min</div>
    </div>
    ${!s.ai.hasKey ? `<a class="card" href="#/ai" style="display:block;text-decoration:none;color:inherit;border-color:var(--warn)">⚠️ <b>Add an AI API key</b><div class="muted small">Needed for automatic AI replies. Tap to set it.</div></a>` : ''}
    <div class="stats">
      ${[['Auto replies', st.autoReplies], ['Statuses seen', st.statusesViewed], ['Statuses liked', st.statusesLiked], ['Inbox', s.pendingMessages], ['Deleted saved', st.antiDelete], ['View-once', st.antiViewOnce]]
        .map(([k, v]) => `<div class="stat"><div class="v">${v || 0}</div><div class="k">${k}</div></div>`).join('')}
    </div>
    <h3 class="sec">Quick switches</h3>
    <div class="list">
      ${swRow('q_autoReply', 'Auto-reply', 'Mode: ' + esc(c.autoReply.mode), c.autoReply.enabled, '💬')}
      ${swRow('q_statusAutoView', 'Auto view statuses', '', c.status.autoView, '👀')}
      ${swRow('q_statusAutoReact', 'Auto like statuses', 'Emoji: ' + esc(c.status.randomEmoji ? 'random' : c.status.emoji), c.status.autoReact, '❤️')}
      ${swRow('q_antiDelete', 'Anti-delete', 'Send to ' + esc(c.antiDelete.sendTo), c.antiDelete.enabled, '🗑️')}
      ${swRow('q_antiViewOnce', 'Anti view-once', 'Send to ' + esc(c.antiViewOnce.sendTo), c.antiViewOnce.enabled, '🔓')}
      ${swRow('q_alwaysOnline', 'Always online', '', c.alwaysOnline, '🟢')}
    </div>`;
  document.querySelectorAll('[id^=q_]').forEach(el => (el.onchange = run(async () => {
    try { await api('PATCH', '/api/settings', { [el.id.slice(2)]: el.checked }); toast('Saved'); } catch (e) { el.checked = !el.checked; throw e; }
  })));
  timer = setInterval(() => refreshHeader().catch(() => { }), 15000);
};

V.chats = async () => {
  if (!bot()) return V.welcome();
  loading();
  refreshHeader().catch(() => { });
  const draw = async () => {
    const chats = await api('GET', '/api/chats?limit=150');
    if (location.hash !== '#/chats') return;
    view().innerHTML = `<h1 class="pt">Chats</h1>` + (chats.length ? `<div class="list">${chats.map(c => {
      const nm = c.name || c.jid.split('@')[0];
      return `<a class="li chat-item" href="#/chat/${encodeURIComponent(c.jid)}"><span class="av">${c.isGroup ? '👥' : esc(nm.replace(/[^\p{L}\p{N}]/gu, '').slice(0, 1).toUpperCase() || '#')}</span>
        <span class="lt"><b>${esc(nm)}${c.paused ? ' ⏸️' : ''}</b><small>${esc(c.lastMessage)}</small></span>
        <span class="time">${c.lastTs ? ago(c.lastTs) : ''}${c.unread ? `<br><span class="pill">${c.unread}</span>` : ''}</span></a>`;
    }).join('')}</div>` : `<div class="empty"><div class="big">💬</div>No chats yet. Messages appear here once WhatsApp is linked.</div>`);
  };
  await draw();
  timer = setInterval(run(draw), 8000);
};

V.chat = async jid => {
  loading();
  refreshHeader().catch(() => { });
  const draw = async keep => {
    const [msgs, chats] = await Promise.all([api('GET', `/api/chats/${encodeURIComponent(jid)}/messages?limit=80`), api('GET', '/api/chats?limit=300')]);
    const c = chats.find(x => x.jid === jid) || { jid };
    const typed = keep ? val('rtext') : '';
    const atBottom = keep ? innerHeight + scrollY >= document.body.scrollHeight - 80 : true;
    view().innerHTML = `
      <div class="inline" style="margin:2px 0 10px"><a href="#/chats" class="btn ghost sm">‹ Chats</a>
        <b style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(c.name || jid.split('@')[0])}</b>
        <button class="btn sec sm" id="cMore">⋯</button></div>
      ${c.paused ? '<div class="card small">⏸️ Bot is paused in this chat. <a href="#" id="cResume">Resume</a></div>' : ''}
      <div class="thread">${msgs.map(m => `<div class="bubble ${m.fromMe ? 'me' : ''}">${esc(m.text)}<div class="meta">${m.fromMe ? (m.byBot ? '🤖 bot' : '👤 you') : esc(m.senderName || '')} · ${new Date(m.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div></div>`).join('') || '<div class="empty">No messages</div>'}</div>
      <div class="composer"><button class="btn sec" id="cDraft" title="AI draft">✨</button><textarea id="rtext" rows="1" placeholder="Message">${esc(typed)}</textarea><button class="btn" id="cSend" title="Send">➤</button></div>`;
    if (atBottom) scrollTo(0, document.body.scrollHeight);
    $('cSend').onclick = run(async () => { const t = val('rtext').trim(); if (!t) return; await api('POST', `/api/chats/${encodeURIComponent(jid)}/reply`, { text: t }); $('rtext').value = ''; draw(); });
    $('cDraft').onclick = run(async () => { $('rtext').value = '…'; $('rtext').value = (await api('POST', '/api/draft', { chat: jid })).draft; });
    if ($('cResume')) $('cResume').onclick = run(async e => { e.preventDefault(); await api('POST', `/api/chats/${encodeURIComponent(jid)}/resume`); draw(); });
    $('cMore').onclick = run(async () => {
      const L = await api('GET', '/api/businesses');
      openSheet(`<h2>${esc(c.name || jid.split('@')[0])}</h2><p class="muted small">${esc(jid)}</p>
        <div class="list">${inRow('Business for this chat', sel('cBiz', L.chatAssignments[jid] || '', [['', '(default: ' + L.activeBusiness + ')'], ...L.businesses.map(b => [b.id, b.name])]))}</div>
        <div class="btns">${c.paused ? '<button class="btn" id="sRes">▶️ Resume bot</button>' : '<button class="btn sec" id="sPause">⏸️ Pause bot here</button>'}</div>`);
      $('cBiz').onchange = run(async () => { await api('PUT', `/api/chats/${encodeURIComponent(jid)}/business`, { businessId: val('cBiz') || undefined }); toast('Business updated'); });
      if ($('sPause')) $('sPause').onclick = run(async () => { await api('POST', `/api/chats/${encodeURIComponent(jid)}/pause`, {}); closeSheet(); draw(); });
      if ($('sRes')) $('sRes').onclick = run(async () => { await api('POST', `/api/chats/${encodeURIComponent(jid)}/resume`); closeSheet(); draw(); });
    });
  };
  await draw();
  timer = setInterval(() => { if (document.activeElement?.id !== 'rtext' || !val('rtext')) run(draw)(true); }, 7000);
};

V.inbox = async () => {
  if (!bot()) return V.welcome();
  loading();
  refreshHeader().catch(() => { });
  const p = await api('GET', '/api/pending');
  view().innerHTML = `<h1 class="pt">Inbox</h1><p class="muted small" style="margin:-8px 6px 12px">In <b>agent</b> mode, customer messages wait here for you or your AI agent.</p>` +
    (p.length ? p.map((m, i) => `<div class="card"><div class="inline" style="justify-content:space-between"><b>${esc(m.senderName || m.chatId.split('@')[0])}</b><small class="muted">${ago(m.timestamp || m.queuedAt || Date.now())} · ${esc(m.business)}</small></div>
      <p style="white-space:pre-wrap;margin:8px 0">${esc(m.text)}</p>
      <textarea id="pr${i}" style="min-height:70px" placeholder="Your reply"></textarea>
      <div class="btns" style="margin-top:8px"><button class="btn sm" data-a="send" data-i="${i}">Send</button><button class="btn sec sm" data-a="draft" data-i="${i}">✨ AI draft</button><button class="btn ghost sm" data-a="skip" data-i="${i}">Skip</button></div></div>`).join('')
      : '<div class="empty"><div class="big">📥</div>All caught up.</div>');
  view().querySelectorAll('[data-a]').forEach(b => (b.onclick = run(async () => {
    const m = p[b.dataset.i], ta = $('pr' + b.dataset.i);
    if (b.dataset.a === 'send') { await api('POST', `/api/chats/${encodeURIComponent(m.chatId)}/reply`, { text: ta.value }); toast('Sent'); V.inbox(); }
    if (b.dataset.a === 'draft') { ta.value = '…'; ta.value = (await api('POST', '/api/draft', { chat: m.chatId })).draft; }
    if (b.dataset.a === 'skip') { await api('DELETE', `/api/pending/${encodeURIComponent(m.id)}`); V.inbox(); }
  })));
};

V.settings = async () => {
  if (!bot()) return V.welcome();
  loading();
  refreshHeader().catch(() => { });
  const c = await api('GET', '/api/settings');
  view().innerHTML = `<h1 class="pt">Settings</h1>
    <h3 class="sec">General</h3><div class="list">
      ${inRow('Bot name', txt('botName', c.botName))}
      ${inRow('Command prefix', txt('prefix', c.prefix, '.'), 'Commands start with this, e.g. <code>' + esc(c.prefix) + 'menu</code>')}
      ${inRow('Owner number', txt('ownerNumber', c.ownerNumber, '254712345678', 'tel'))}
      ${inRow('Mode', sel('mode', c.mode, [['public', 'Public: anyone can use commands'], ['private', 'Private: only owner']]))}
      ${inRow('Timezone', txt('timezone', c.timezone, 'Africa/Nairobi'))}
      ${swRow('alwaysOnline', 'Always online', '', c.alwaysOnline, '🟢')}
    </div>
    <h3 class="sec">Status</h3><div class="list">
      ${swRow('statusAutoView', 'Auto view statuses', '', c.status.autoView, '👀')}
      ${swRow('statusAutoReact', 'Auto like statuses', '', c.status.autoReact, '❤️')}
      ${inRow('Like emoji', txt('statusEmoji', c.status.emoji, '💚'))}
      ${swRow('statusRandomEmoji', 'Random emoji', 'Pick from the list below', c.status.randomEmoji, '🎲')}
      ${inRow('Random emoji list', txt('statusEmojiList', c.status.emojiList.join(','), '💚,🔥,😍'), 'Comma separated')}
      ${inRow('Never view these numbers', txt('statusIgnore', c.status.ignore.join(','), '2547…'), 'Comma separated')}
    </div>
    <h3 class="sec">Protection</h3><div class="list">
      ${swRow('antiDelete', 'Anti-delete', 'Recover deleted messages', c.antiDelete.enabled, '🗑️')}
      ${inRow('Send deleted messages to', sel('antiDeleteSendTo', c.antiDelete.sendTo, [['owner', 'Me (owner)'], ['chat', 'Same chat']]))}
      ${swRow('antiViewOnce', 'Anti view-once', 'Save view-once photos & videos', c.antiViewOnce.enabled, '🔓')}
      ${inRow('Send view-once media to', sel('antiViewOnceSendTo', c.antiViewOnce.sendTo, [['owner', 'Me (owner)'], ['chat', 'Same chat']]))}
    </div>
    <h3 class="sec">Auto-reply</h3><div class="list">
      ${swRow('autoReply', 'Auto-reply', '', c.autoReply.enabled, '💬')}
      ${inRow('Mode', sel('autoReplyMode', c.autoReply.mode, [['ai', 'AI replies automatically'], ['agent', 'Agent: wait for me / my AI agent'], ['keywords', 'Keywords (FAQ) only']]))}
      ${swRow('autoReplyGroups', 'Reply in groups', 'Only when mentioned or replied to', c.autoReply.groups, '👥')}
      ${swRow('understandMedia', 'Understand voice notes & images', '', c.autoReply.understandMedia, '🎙️')}
      ${swRow('autoReplyTyping', 'Show typing…', '', c.autoReply.typing, '⌨️')}
      ${swRow('autoReplyReadMessages', 'Mark messages read', '', c.autoReply.readMessages, '✔️')}
      ${inRow('Wait for more messages (seconds)', num('autoReplyCooldownSeconds', c.autoReply.cooldownSeconds))}
      ${inRow('Pause after I reply myself (minutes)', num('humanTakeoverMinutes', c.autoReply.humanTakeoverMinutes))}
      ${inRow('Never reply to', txt('autoReplyIgnore', c.autoReply.ignore.join(','), 'numbers, comma separated'))}
      ${inRow('Only reply to', txt('autoReplyOnly', c.autoReply.only.join(','), 'empty = everyone'))}
      ${inRow('Agent mode: instant acknowledgement', txt('agentAckMessage', c.autoReply.agentAckMessage, 'Thanks! One moment…'))}
      ${inRow('Agent mode: AI answers after (seconds)', num('agentFallbackSeconds', c.autoReply.agentFallbackSeconds), '0 = never')}
      ${inRow('Message when the AI fails', txt('autoReplyErrorMessage', c.autoReply.errorMessage))}
    </div>
    <h3 class="sec">Webhook</h3><div class="list">
      ${inRow('Webhook URL', txt('webhookUrl', c.webhook.url, 'https://…', 'url'), 'New customer messages are POSTed here in agent mode')}
      ${inRow('Webhook secret', txt('webhookSecret', '', c.webhook.secret ? 'set (' + c.webhook.secret + '), type to change' : 'none', 'password'))}
    </div>
    <div class="savebar"><button class="btn block" id="saveS">Save settings</button></div>`;
  $('saveS').onclick = run(async () => {
    const b = {
      botName: val('botName'), prefix: val('prefix'), ownerNumber: val('ownerNumber'), mode: val('mode'), timezone: val('timezone'), alwaysOnline: val('alwaysOnline'),
      statusAutoView: val('statusAutoView'), statusAutoReact: val('statusAutoReact'), statusEmoji: val('statusEmoji'), statusRandomEmoji: val('statusRandomEmoji'),
      statusEmojiList: csv('statusEmojiList'), statusIgnore: csv('statusIgnore'),
      antiDelete: val('antiDelete'), antiDeleteSendTo: val('antiDeleteSendTo'), antiViewOnce: val('antiViewOnce'), antiViewOnceSendTo: val('antiViewOnceSendTo'),
      autoReply: val('autoReply'), autoReplyMode: val('autoReplyMode'), autoReplyGroups: val('autoReplyGroups'), autoReplyCooldownSeconds: val('autoReplyCooldownSeconds'),
      humanTakeoverMinutes: val('humanTakeoverMinutes'), autoReplyTyping: val('autoReplyTyping'), autoReplyReadMessages: val('autoReplyReadMessages'), understandMedia: val('understandMedia'),
      autoReplyIgnore: csv('autoReplyIgnore'), autoReplyOnly: csv('autoReplyOnly'), agentAckMessage: val('agentAckMessage'), agentFallbackSeconds: val('agentFallbackSeconds'),
      autoReplyErrorMessage: val('autoReplyErrorMessage'), webhookUrl: val('webhookUrl')
    };
    if (val('webhookSecret')) b.webhookSecret = val('webhookSecret');
    await api('PATCH', '/api/settings', b); toast('Settings saved'); refreshHeader().catch(() => { });
  });
};

V.more = async () => {
  refreshHeader().catch(() => { });
  const b = bot();
  view().innerHTML = `<h1 class="pt">More</h1>
    ${b ? `<h3 class="sec">${esc(b.name || 'This bot')}</h3><div class="list">
      ${li('🔗', 'Link WhatsApp', 'QR code or pairing code', undefined, '#/link')}
      ${li('🧠', 'AI', 'Provider, API key, model, voice notes', undefined, '#/ai')}
      ${li('🏪', 'Businesses', 'Instructions, FAQs, opening hours', undefined, '#/biz')}
      ${li('🤝', 'Connect an AI agent', 'MCP for Claude, Cursor, any agent', undefined, '#/connect')}
      ${li('💾', 'Backup &amp; restore', 'SESSION_ID and BOT_CONFIG', undefined, '#/backup')}
    </div>` : ''}
    <h3 class="sec">Vin Bot</h3><div class="list">
      ${li('🚀', 'Deploy a new bot', 'Heroku, Render, Koyeb, Railway, VPS, free options', undefined, '#/deploy')}
      ${li('🤖', 'My bots', bots.length + ' saved on this device', undefined, '#/bots')}
      ${li('📲', 'Install app', 'Add to home screen', undefined, '#/install')}
      ${li('📖', 'Docs &amp; source', 'GitHub', '<span class="go">↗</span>', REPO_DEFAULT + '#readme')}
    </div>`;
};

V.link = async () => {
  if (!bot()) return V.welcome();
  loading();
  await refreshHeader().catch(() => { });
  let tab = 'qr';
  view().innerHTML = `<h1 class="pt">Link WhatsApp</h1>
    <div id="lStatus" class="card"><span class="spin"></span> Checking…</div>
    <div id="lBody">
      <div class="seg"><button data-t="qr" class="on">QR code</button><button data-t="code">Pairing code</button></div>
      <div class="card center" id="tQr">
        <div id="lQr" class="qr"><span class="spin"></span></div>
        <ol class="steps" style="text-align:left"><li>Open WhatsApp on the bot's phone</li><li>Settings → <b>Linked devices</b> → <b>Link a device</b></li><li>Scan this code (it refreshes by itself)</li></ol>
      </div>
      <div class="card" id="tCode" style="display:none">
        <label>Bot's WhatsApp number with country code</label>
        <div class="inline" style="margin-top:6px">${txt('lNum', '', '254712345678', 'tel')}<button class="btn" id="lGo">Get code</button></div>
        <div id="lCode"></div>
        <ol class="steps"><li>WhatsApp → Settings → <b>Linked devices</b> → <b>Link a device</b></li><li>Tap <b>Link with phone number instead</b></li><li>Enter the 8-character code</li></ol>
      </div>
    </div>`;
  view().querySelectorAll('.seg button').forEach(bt => (bt.onclick = () => {
    tab = bt.dataset.t; view().querySelectorAll('.seg button').forEach(x => x.classList.toggle('on', x === bt));
    $('tQr').style.display = tab === 'qr' ? '' : 'none'; $('tCode').style.display = tab === 'code' ? '' : 'none';
  }));
  const showCode = code => { $('lCode').innerHTML = code ? `<div class="code">${esc(code)}</div><button class="btn sec block sm" id="cpCode">Copy code</button>` : ''; if (code) $('cpCode').onclick = () => copy(code.replace('-', '')); };
  $('lGo').onclick = run(async () => { $('lGo').disabled = true; try { showCode((await api('POST', '/api/pair', { number: val('lNum') })).pairingCode); } finally { $('lGo').disabled = false; } });
  const poll = async () => {
    try {
      const d = await api('GET', '/api/pair');
      if (!$('lStatus')) return;
      if (d.linked) {
        $('lStatus').innerHTML = `<b class="ok">✅ Linked</b> as +${esc((d.user?.id || '').split(':')[0].split('@')[0])}<br><a href="#/home">Go to home →</a>`;
        $('lBody').style.display = 'none'; return;
      }
      $('lBody').style.display = '';
      $('lStatus').innerHTML = `<b class="warn">Not linked</b> <span class="muted small">(connection: ${esc(d.connection)})</span>`;
      $('lQr').innerHTML = d.qrImage ? `<img src="${d.qrImage}" alt="QR code">` : '<span class="muted small">Waiting for a QR code…</span>';
      if (d.pairingCode && !$('lCode').innerHTML) showCode(d.pairingCode);
    } catch (e) { if ($('lStatus')) $('lStatus').innerHTML = `<span class="err">${esc(e.message)}</span>`; }
  };
  await poll();
  timer = setInterval(poll, 4000);
};

V.ai = async () => {
  if (!bot()) return V.welcome();
  loading();
  refreshHeader().catch(() => { });
  const a = (await api('GET', '/api/settings')).ai;
  view().innerHTML = `<h1 class="pt">AI</h1>
    <h3 class="sec">Automatic replies</h3><div class="list">
      ${inRow('Provider', sel('provider', a.provider, [['anthropic', 'Anthropic (Claude)'], ['openai', 'OpenAI'], ['gemini', 'Google Gemini'], ['groq', 'Groq (free tier)'], ['openrouter', 'OpenRouter'], ['deepseek', 'DeepSeek'], ['ollama', 'Ollama (self-hosted)'], ['custom', 'Custom (OpenAI-compatible)']]))}
      ${inRow('API key', `<input type="password" id="apiKey" autocomplete="off" placeholder="${esc(a.apiKey ? 'set: ' + a.apiKey + ' (' + a.apiKeySource + '), type to change' : 'not set')}">`)}
      ${inRow('Model', txt('model', a.model, 'default: ' + a.effectiveModel))}
      ${inRow('Base URL', txt('baseUrl', a.baseUrl, 'only for custom / ollama', 'url'))}
      ${inRow('Max tokens', num('maxTokens', a.maxTokens))}
      ${inRow('Temperature', num('temperature', a.temperature), 'Not used by Anthropic')}
      ${inRow('Effort (Anthropic)', sel('effort', a.effort || 'low', ['low', 'medium', 'high']))}
      ${inRow('Memory (messages per chat)', num('historyLength', a.historyLength))}
      ${swRow('vision', 'Show images to the AI', '', a.vision !== false, '🖼️')}
    </div>
    <h3 class="sec">Voice notes</h3><div class="list">
      ${inRow('Transcription', sel('tprov', a.transcription?.provider || 'auto', [['auto', 'Auto'], ['groq', 'Groq (free)'], ['openai', 'OpenAI Whisper'], ['gemini', 'Gemini'], ['off', 'Off']]), 'Claude cannot hear audio: add a free Groq key for voice notes.')}
      ${inRow('Transcription API key', `<input type="password" id="tkey" autocomplete="off" placeholder="${esc(a.transcription?.apiKey ? 'set: ' + a.transcription.apiKey : 'reuse main key / env')}">`)}
      ${inRow('Transcription model', txt('tmodel', a.transcription?.model || '', 'default'))}
    </div>
    <div class="savebar"><button class="btn block" id="saveAi">Save AI settings</button></div>
    <h3 class="sec">Try it</h3><div class="card">
      <div class="inline">${txt('testMsg', 'Hi, what do you sell and how much?')}<button class="btn sec" id="testBtn">Ask</button></div>
      <p id="testOut" style="white-space:pre-wrap;margin-bottom:0"></p></div>`;
  $('saveAi').onclick = run(async () => {
    const b = { provider: val('provider'), model: val('model'), baseUrl: val('baseUrl'), maxTokens: val('maxTokens'), temperature: val('temperature'), effort: val('effort'), historyLength: val('historyLength'), vision: val('vision'), transcriptionProvider: val('tprov'), transcriptionModel: val('tmodel') };
    if (val('apiKey')) b.apiKey = val('apiKey');
    if (val('tkey')) b.transcriptionApiKey = val('tkey');
    await api('PUT', '/api/ai', b); toast('AI settings saved'); V.ai();
  });
  $('testBtn').onclick = run(async () => { $('testOut').innerHTML = '<span class="spin"></span>'; const d = await api('POST', '/api/draft', { text: val('testMsg') }); $('testOut').textContent = `(${d.business}) ${d.draft}`; });
};

V.biz = async () => {
  if (!bot()) return V.welcome();
  loading();
  refreshHeader().catch(() => { });
  const L = await api('GET', '/api/businesses');
  view().innerHTML = `<h1 class="pt">Businesses</h1><p class="muted small" style="margin:-8px 6px 12px">Each business has its own AI instructions, FAQs and hours. Assign chats to a business from the chat screen.</p>
    <div class="list">${L.businesses.map(b => li('🏪', esc(b.name) + (b.id === L.activeBusiness ? ' <span class="tag">default</span>' : ''), esc(b.id) + ' · ' + b.faqs + ' FAQs', undefined, '#/biz/' + encodeURIComponent(b.id))).join('')}</div>
    <div class="card"><label>New business</label><div class="inline" style="margin-top:6px">${txt('newBiz', '', 'e.g. Mama Shop Bakery')}<button class="btn" id="addBiz">Add</button></div></div>`;
  $('addBiz').onclick = run(async () => { const b = await api('POST', '/api/businesses', { name: val('newBiz') }); location.hash = '#/biz/' + encodeURIComponent(b.id); });
};

V.bizEdit = async id => {
  loading();
  const [b, L] = await Promise.all([api('GET', `/api/businesses/${encodeURIComponent(id)}`), api('GET', '/api/businesses')]);
  const days = [['mon', 'Monday'], ['tue', 'Tuesday'], ['wed', 'Wednesday'], ['thu', 'Thursday'], ['fri', 'Friday'], ['sat', 'Saturday'], ['sun', 'Sunday']];
  const faqRow = f => `<div class="li col faq"><input type="text" class="fk" placeholder="keywords, comma separated" value="${esc((f.keywords || []).join(', '))}"><div class="inline"><input type="text" class="fr" placeholder="reply" value="${esc(f.reply)}"><button class="btn ghost sm" onclick="this.closest('.faq').remove()">✕</button></div></div>`;
  view().innerHTML = `<div class="inline" style="margin:2px 0 10px"><a href="#/biz" class="btn ghost sm">‹ Businesses</a></div>
    <h1 class="pt">${esc(b.name)}</h1>
    <div class="list">
      ${inRow('Name', txt('bzName', b.name))}
      ${inRow('Reply language', txt('bzLang', b.language, 'auto (same as the customer)'))}
      ${inRow('AI instructions', `<textarea id="bzInstr" style="min-height:200px" placeholder="Who you are, products, prices, delivery, payment, tone, what not to say…">${esc(b.instructions)}</textarea>`)}
    </div>
    <h3 class="sec">FAQ rules (instant, no AI)</h3><div class="list" id="faqs">${(b.faqs || []).map(faqRow).join('')}</div>
    <button class="btn sec block sm" id="addFaq">＋ Add FAQ</button>
    <h3 class="sec">Opening hours</h3><div class="list">
      ${swRow('hEn', 'Use opening hours', 'Send the away message when closed', b.hours?.enabled, '🕘')}
      ${inRow('Timezone', txt('hTz', b.hours?.timezone, 'Africa/Nairobi'))}
      ${days.map(([d, n]) => inRow(n, txt('h_' + d, b.hours?.schedule?.[d] || '', 'closed, or 09:00-17:00'))).join('')}
      ${inRow('Away message', txt('hAway', b.hours?.awayMessage, "We're closed now, we'll reply when we open."))}
    </div>
    <div class="savebar"><button class="btn block" id="saveBiz">Save business</button></div>
    <div class="btns" style="margin-top:12px">${b.id !== L.activeBusiness ? '<button class="btn sec" id="actBiz">⭐ Make default</button><button class="btn danger" id="delBiz">Delete</button>' : '<span class="muted small center" style="flex:1">This is the default business</span>'}</div>`;
  $('addFaq').onclick = () => $('faqs').insertAdjacentHTML('beforeend', faqRow({}));
  $('saveBiz').onclick = run(async () => {
    const faqs = [...document.querySelectorAll('.faq')].map(r => ({ keywords: r.querySelector('.fk').value.split(',').map(s => s.trim()).filter(Boolean), reply: r.querySelector('.fr').value.trim() })).filter(f => f.keywords.length && f.reply);
    const schedule = Object.fromEntries(days.map(([d]) => [d, val('h_' + d).trim()]));
    await api('PUT', `/api/businesses/${encodeURIComponent(id)}`, { name: val('bzName'), language: val('bzLang'), instructions: val('bzInstr'), faqs, hours: { enabled: val('hEn'), timezone: val('hTz'), schedule, awayMessage: val('hAway') } });
    toast('Business saved');
  });
  if ($('actBiz')) $('actBiz').onclick = run(async () => { await api('POST', `/api/businesses/${encodeURIComponent(id)}/activate`); toast('Default business set'); V.bizEdit(id); });
  if ($('delBiz')) $('delBiz').onclick = run(async () => { if (!confirm('Delete ' + b.name + '?')) return; await api('DELETE', `/api/businesses/${encodeURIComponent(id)}`); location.hash = '#/biz'; });
};

V.connect = async () => {
  if (!bot()) return V.welcome();
  refreshHeader().catch(() => { });
  const b = bot(), mcp = baseOf(b) + '/mcp';
  const cli = `claude mcp add --transport http vinbot ${mcp} --header "Authorization: Bearer ${b.token}"`;
  const json = JSON.stringify({ mcpServers: { vinbot: { command: 'npx', args: ['-y', 'mcp-remote', mcp, '--header', 'Authorization: Bearer ' + b.token] } } }, null, 2);
  view().innerHTML = `<h1 class="pt">Connect an AI agent</h1>
    <p class="muted small" style="margin:-8px 6px 12px">Any MCP-capable agent can read chats, reply, change settings and manage businesses. Set auto-reply mode to <b>agent</b> to let it answer customers.</p>
    <div class="card"><h2>MCP endpoint</h2><pre class="out">${esc(mcp)}</pre><p class="small muted">Header: <code>Authorization: Bearer &lt;API token&gt;</code></p><button class="btn sec sm" data-c="${esc(mcp)}">Copy URL</button> <button class="btn sec sm" data-c="${esc(b.token)}">Copy token</button></div>
    <div class="card"><h2>Claude Code</h2><pre class="out">${esc(cli)}</pre><button class="btn sec sm" data-c="${esc(cli)}">Copy</button></div>
    <div class="card"><h2>Claude Desktop, Cursor, others (JSON)</h2><pre class="out">${esc(json)}</pre><button class="btn sec sm" data-c="${esc(json)}">Copy</button></div>
    <div class="card"><h2>REST API</h2><pre class="out">curl -H "Authorization: Bearer ${esc(b.token)}" ${esc(baseOf(b))}/api/status</pre></div>`;
  view().querySelectorAll('[data-c]').forEach(x => (x.onclick = () => copy(x.dataset.c)));
};

V.backup = async () => {
  if (!bot()) return V.welcome();
  refreshHeader().catch(() => { });
  view().innerHTML = `<h1 class="pt">Backup</h1>
    <div class="card"><p class="small" style="margin-top:0">Heroku, Render and Koyeb wipe the disk on restart. Paste these into your host's environment variables so the bot <b>stays linked</b> and <b>keeps its settings</b>.</p>
    <p class="small err">Keep them secret: SESSION_ID gives full access to the WhatsApp account; BOT_CONFIG contains your API keys.</p>
    <div class="btns"><button class="btn sec" id="exS">SESSION_ID</button><button class="btn sec" id="exC">BOT_CONFIG</button></div>
    <pre class="out" id="exOut" style="display:none"></pre><button class="btn block sm" id="exCopy" style="display:none">Copy</button></div>
    <div class="card"><h2>AI memory</h2><p class="muted small">Forget what the AI remembers about every chat.</p><button class="btn danger" id="clrMem">Clear AI memory</button></div>`;
  const show = t => { $('exOut').textContent = t; $('exOut').style.display = ''; $('exCopy').style.display = ''; $('exCopy').onclick = () => copy(t.slice(t.indexOf('=') + 1)); };
  $('exS').onclick = run(async () => show('SESSION_ID=' + (await api('GET', '/api/export/session')).SESSION_ID));
  $('exC').onclick = run(async () => show('BOT_CONFIG=' + (await api('GET', '/api/export/config')).BOT_CONFIG));
  $('clrMem').onclick = run(async () => { if (confirm('Clear the AI memory of all chats?')) { await api('DELETE', '/api/memory'); toast('Cleared'); } });
};

V.bots = () => {
  refreshHeader().catch(() => { });
  view().innerHTML = `<h1 class="pt">My bots</h1><p class="muted small" style="margin:-8px 6px 12px">Saved on this device only.</p>
    <div class="list">${bots.map(b => `<button class="li" data-id="${esc(b.id)}"><span class="ic">🤖</span><span class="lt"><b>${esc(b.name || 'Vin Bot')}</b><small>${esc(baseOf(b))}</small></span>${b.id === bot()?.id ? '<span class="tag">active</span>' : ''}<span class="go">✎</span></button>`).join('') || '<div class="li muted">No bots yet</div>'}</div>
    <div class="btns"><button class="btn" id="addB">＋ Add bot</button><a class="btn sec" href="#/deploy">🚀 Deploy new</a></div>`;
  view().querySelectorAll('[data-id]').forEach(el => (el.onclick = () => botSheet({ id: el.dataset.id })));
  $('addB').onclick = () => botSheet();
};

V.install = () => {
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  view().innerHTML = `<h1 class="pt">Install Vin Bot</h1><div class="card center">
    <img src="icons/icon.svg" width="84" height="84" alt="" style="border-radius:22px">
    ${standalone ? '<p class="ok"><b>✅ Installed.</b> You are using the app.</p>'
      : installPrompt ? '<p>Add Vin Bot to your home screen. It opens full screen like a normal app.</p><button class="btn block" id="inst">Install</button>'
      : ios ? '<p>On iPhone/iPad (Safari): tap <b>Share</b> <span style="font-size:1.2em">⎋</span> then <b>Add to Home Screen</b>.</p>'
      : '<p>Open your browser menu <b>⋮</b> and choose <b>Install app</b> or <b>Add to Home screen</b>.</p>'}</div>`;
  if ($('inst')) $('inst').onclick = async () => { installPrompt.prompt(); await installPrompt.userChoice; installPrompt = null; V.install(); };
};

// ---------- deploy ----------
const ENV_FIELDS = [
  { k: 'OWNER_NUMBER', label: 'Your WhatsApp number (owner)', ph: '254712345678', type: 'tel', req: true },
  { k: 'API_TOKEN', label: 'API token (password for this app and AI agents)', token: true, req: true },
  { k: 'BOT_NAME', label: 'Bot name', def: 'Vin Bot' },
  { k: 'PAIRING_NUMBER', label: 'Bot number for a pairing code (optional)', ph: 'leave empty to use the QR code', type: 'tel' },
  { k: 'PREFIX', label: 'Command prefix', def: '.' },
  { k: 'TIMEZONE', label: 'Timezone', def: (Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC') },
  { k: 'AI_PROVIDER', label: 'AI provider', opts: ['anthropic', 'openai', 'gemini', 'groq', 'openrouter', 'deepseek', 'custom'], def: 'anthropic' },
  { k: 'AI_API_KEY', label: 'AI API key', secret: true, type: 'password' },
  { k: 'AI_MODEL', label: 'AI model (empty = default)', ph: 'default' },
  { k: 'GROQ_API_KEY', label: 'Groq key for voice notes (optional, free)', secret: true, type: 'password' },
  { k: 'BUSINESS_NAME', label: 'Business name', def: 'My Business' },
  { k: 'BUSINESS_INSTRUCTIONS', label: 'AI instructions for your business', area: true, ph: 'We sell… Prices… Delivery… Be friendly and short.' },
  { k: 'AUTO_REPLY', label: 'Auto-reply on at start', bool: true, def: 'false' },
  { k: 'AUTO_STATUS_VIEW', label: 'Auto view statuses', bool: true, def: 'true' },
  { k: 'AUTO_STATUS_REACT', label: 'Auto like statuses', bool: true, def: 'false' },
  { k: 'STATUS_EMOJI', label: 'Status like emoji', def: '💚' },
  { k: 'SESSION_ID', label: 'SESSION_ID (from Backup, keeps the bot linked)', secret: true, area: true, adv: true },
  { k: 'BOT_CONFIG', label: 'BOT_CONFIG (from Backup, keeps settings)', secret: true, area: true, adv: true }
];

function envState() {
  const saved = LS.get('deploy', {});
  const env = {};
  for (const f of ENV_FIELDS) env[f.k] = saved.env?.[f.k] ?? f.def ?? '';
  if (!env.API_TOKEN) env.API_TOKEN = genToken();
  return { env, repo: saved.repo || REPO_DEFAULT, branch: saved.branch || BRANCH_DEFAULT, appName: saved.appName || 'vin-bot', secretsInLinks: !!saved.secretsInLinks };
}

V.deploy = () => {
  const s = envState();
  const fieldHtml = f => {
    const id = 'e_' + f.k, v = s.env[f.k];
    if (f.bool) return swRow(id, f.label, '', v === 'true', '•');
    if (f.opts) return inRow(f.label, sel(id, v, f.opts));
    if (f.area) return inRow(f.label, `<textarea id="${id}" placeholder="${esc(f.ph || '')}" style="min-height:${f.adv ? 70 : 110}px">${esc(v)}</textarea>`);
    if (f.token) return inRow(f.label, `<div class="inline">${txt(id, v, '', 'text')}<button class="btn sec sm" id="regen" type="button">↻</button></div>`, 'You will log in to this app with it. Keep it secret.');
    return inRow(f.label + (f.req ? ' *' : ''), txt(id, v, f.ph || '', f.type || 'text'));
  };
  view().innerHTML = `<h1 class="pt">Deploy a bot</h1>
    <p class="muted small" style="margin:-8px 6px 12px">Fill in your settings once. Every button below opens the host with them pre-filled, and you can still edit them there.</p>
    <h3 class="sec">1 · Your settings</h3>
    <div class="list">${ENV_FIELDS.filter(f => !f.adv).map(fieldHtml).join('')}</div>
    <details class="card"><summary>Advanced: restore an existing bot, source repo</summary><div class="list" style="margin-top:10px">
      ${ENV_FIELDS.filter(f => f.adv).map(fieldHtml).join('')}
      ${inRow('App name', txt('d_app', s.appName))}
      ${inRow('GitHub repo', txt('d_repo', s.repo, REPO_DEFAULT, 'url'), 'Use your fork if you changed the code.')}
      ${inRow('Branch', txt('d_branch', s.branch))}
      ${swRow('d_secrets', 'Put secret keys in deploy links', 'Off: add AI_API_KEY, GROQ_API_KEY, SESSION_ID, BOT_CONFIG on the host yourself', s.secretsInLinks, '🔐')}
    </div></details>
    <h3 class="sec">2 · Pick a host</h3>
    <div id="plats"></div>
    <h3 class="sec">3 · After it's running</h3>
    <div class="card"><ol class="steps">
      <li>Copy your app's public <b>https://</b> address from the host.</li>
      <li>Tap <b>Add to Vin Bot</b>, paste the address. The API token is filled in.</li>
      <li>Open <b>Link WhatsApp</b> and scan the QR or use a pairing code.</li>
      <li>On Heroku / Render / Koyeb, save <b>SESSION_ID</b> and <b>BOT_CONFIG</b> from <b>Backup</b> into the host's variables.</li></ol>
      <button class="btn block" id="dAdd">＋ Add to Vin Bot</button></div>`;

  const collect = () => {
    const env = {};
    for (const f of ENV_FIELDS) { const v = val('e_' + f.k); env[f.k] = f.bool ? String(!!v) : (v || '').trim(); }
    const st = { env, repo: (val('d_repo') || REPO_DEFAULT).trim().replace(/\/+$/, '').replace(/\.git$/, ''), branch: (val('d_branch') || BRANCH_DEFAULT).trim(), appName: (val('d_app') || 'vin-bot').trim().toLowerCase().replace(/[^a-z0-9-]/g, '-'), secretsInLinks: !!val('d_secrets') };
    LS.set('deploy', st);
    return st;
  };
  const draw = () => { const st = collect(); $('plats').innerHTML = platformsHtml(st); bindPlats(st); };
  view().querySelectorAll('input,select,textarea').forEach(el => el.addEventListener(el.type === 'checkbox' || el.tagName === 'SELECT' ? 'change' : 'input', draw));
  $('regen').onclick = () => { $('e_API_TOKEN').value = genToken(); draw(); };
  $('dAdd').onclick = () => { const st = collect(); botSheet({ name: st.env.BOT_NAME || 'Vin Bot', token: st.env.API_TOKEN }); };
  draw();
};

function envPairs(st, forLink) {
  return ENV_FIELDS.filter(f => st.env[f.k] !== '' && (!forLink || !f.secret || st.secretsInLinks) && !(f.def !== undefined && st.env[f.k] === f.def && forLink && f.k !== 'BOT_NAME'))
    .map(f => [f.k, st.env[f.k]]);
}
const dotenv = st => envPairs(st, false).map(([k, v]) => `${k}=${/[\s#"'$`\\]/.test(v) ? JSON.stringify(v) : v}`).join('\n');
const ghPath = st => st.repo.replace(/^https?:\/\//, '');
const missingReq = st => ENV_FIELDS.filter(f => f.req && !st.env[f.k]).map(f => f.k);

function platformsHtml(st) {
  const linkEnv = envPairs(st, true);
  const q = linkEnv.map(([k, v]) => `env[${encodeURIComponent(k)}]=${encodeURIComponent(v)}`).join('&');
  const tree = st.branch && st.branch !== 'main' ? `${st.repo}/tree/${encodeURIComponent(st.branch)}` : st.repo;
  const heroku = `https://www.heroku.com/deploy?template=${encodeURI(tree)}${q ? '&' + q : ''}`;
  const koyeb = `https://app.koyeb.com/deploy?type=git&builder=dockerfile&repository=${encodeURI(ghPath(st))}&branch=${encodeURIComponent(st.branch)}&name=${encodeURIComponent(st.appName)}&ports=3000;http;/${q ? '&' + q : ''}`;
  const render = `https://render.com/deploy?repo=${encodeURI(tree)}`;
  const miss = missingReq(st);
  const P = (logo, color, name, tags, desc, actions) => `<div class="card"><div class="plat"><span class="logo" style="background:${color}">${logo}</span><div style="flex:1"><b>${name}</b> ${tags}<div class="muted small">${desc}</div></div></div><div class="btns" style="margin-top:12px">${actions}</div></div>`;
  const free = '<span class="tag free">free</span>', paid = t => `<span class="tag">${t}</span>`;
  return (miss.length ? `<div class="card small warn">Fill in: ${miss.join(', ')}</div>` : '') +
    P('H', '#6762a6', 'Heroku', paid('from $5/mo'), 'Most reliable one-click. Every setting is pre-filled on the next screen; edit anything before you press Deploy.',
      `<a class="btn" href="${esc(heroku)}" target="_blank" rel="noopener">Deploy to Heroku</a>`) +
    P('R', '#7b3fe4', 'Railway', paid('trial credit, then ~$5/mo'), 'Always on, keeps files. New project → Deploy from GitHub repo, then Variables → <b>Raw Editor</b> and paste.',
      `<button class="btn sec" data-copy="env">Copy variables</button><a class="btn" href="https://railway.com/new" target="_blank" rel="noopener">Open Railway</a>`) +
    P('K', '#121212', 'Koyeb', free + paid('sleeps after 1 h idle'), 'Pre-filled. Free instance sleeps without traffic: add a free uptime monitor on <code>/health</code> every 5 minutes.',
      `<a class="btn" href="${esc(koyeb)}" target="_blank" rel="noopener">Deploy to Koyeb</a>`) +
    P('R', '#4351e8', 'Render', free + paid('sleeps after 15 min idle'), 'Uses <code>render.yaml</code> and asks for each value. Paste them from here. Add an uptime monitor on <code>/health</code>.',
      `<button class="btn sec" data-copy="env">Copy variables</button><a class="btn" href="${esc(render)}" target="_blank" rel="noopener">Deploy to Render</a>`) +
    P('🤗', '#ff9d00', 'Hugging Face Spaces', free, 'Free Docker Space. Create a Space with SDK <b>Docker</b>, import the repo, add the variables as <b>Secrets</b> plus <code>PORT=7860</code>.',
      `<button class="btn sec" data-copy="hf">Copy variables</button><a class="btn" href="https://huggingface.co/new-space?sdk=docker" target="_blank" rel="noopener">New Space</a>`) +
    P('☁️', '#c74634', 'Free VPS: Oracle Cloud / Google Cloud', free + paid('always free tier'), 'Oracle Always Free ARM VM or Google e2-micro, never sleeps. Run this on the server (Docker installed):',
      `<button class="btn sec" data-show="vps">Show commands</button><button class="btn" data-copy="vps">Copy</button>`) +
    P('🐳', '#1d63ed', 'Any VPS / Docker / your PC', '', 'DigitalOcean, Hetzner, Contabo, a Raspberry Pi… For an https address use Cloudflare Tunnel or Caddy.',
      `<button class="btn sec" data-show="docker">Show docker run</button><button class="btn sec" data-download="env">Download .env</button>`) +
    `<pre class="out" id="dOut" style="display:none"></pre>`;
}

function scripts(st) {
  const env = dotenv(st);
  const dir = st.appName;
  const vps = `# 1) install Docker (skip if installed)\ncurl -fsSL https://get.docker.com | sh\n\n# 2) get Vin Bot\ngit clone -b ${st.branch} ${st.repo} ${dir} && cd ${dir}\ncat > .env <<'EOF'\n${env}\nEOF\n\n# 3) build and run (restarts by itself)\ndocker build -t vin-bot .\ndocker run -d --name ${dir} --restart unless-stopped --env-file .env -p 3000:3000 \\\n  -v ${dir}-data:/app/data -v ${dir}-session:/app/session vin-bot\n\n# 4) free https address for the Vin Bot app (prints a https://….trycloudflare.com URL)\ndocker run -d --name ${dir}-tunnel --restart unless-stopped --network host cloudflare/cloudflared tunnel --url http://localhost:3000\ndocker logs ${dir}-tunnel 2>&1 | grep -o 'https://[^ ]*trycloudflare.com'`;
  const docker = `docker run -d --name ${dir} --restart unless-stopped -p 3000:3000 \\\n  -v ${dir}-data:/app/data -v ${dir}-session:/app/session \\\n` +
    envPairs(st, false).map(([k, v]) => `  -e ${k}=${JSON.stringify(v)} \\`).join('\n') + `\n  $(docker build -q ${st.repo}.git#${st.branch})`;
  return { env, vps, docker, hf: env + '\nPORT=7860' };
}

function bindPlats(st) {
  const S = scripts(st);
  $('plats').querySelectorAll('[data-copy]').forEach(b => (b.onclick = () => copy(S[b.dataset.copy])));
  $('plats').querySelectorAll('[data-show]').forEach(b => (b.onclick = () => { const o = $('dOut'); o.textContent = S[b.dataset.show]; o.style.display = ''; o.scrollIntoView({ behavior: 'smooth', block: 'center' }); }));
  $('plats').querySelectorAll('[data-download]').forEach(b => (b.onclick = () => download('.env', S.env + '\n')));
}

// ---------- router ----------
const TAB_OF = { home: 'home', chats: 'chats', chat: 'chats', inbox: 'inbox', settings: 'settings' };
async function route() {
  clearInterval(timer); timer = null; closeSheet();
  const [name, arg] = (location.hash.replace(/^#\/?/, '') || 'home').split('/');
  const tab = TAB_OF[name] || 'more';
  document.querySelectorAll('#tabbar a').forEach(a => a.classList.toggle('active', a.dataset.tab === tab));
  window.scrollTo(0, 0);
  const fn = { home: V.home, chats: V.chats, chat: () => V.chat(decodeURIComponent(arg || '')), inbox: V.inbox, settings: V.settings, more: V.more, link: V.link, ai: V.ai,
    biz: () => (arg ? V.bizEdit(decodeURIComponent(arg)) : V.biz()), connect: V.connect, backup: V.backup, bots: V.bots, deploy: V.deploy, install: V.install }[name] || V.home;
  try { await fn(); } catch (e) {
    view().innerHTML = `<div class="empty"><div class="big">⚠️</div><p>${esc(e.message)}</p><div class="btns" style="max-width:360px;margin:0 auto"><button class="btn" id="retry">Retry</button>${bot() ? '<button class="btn sec" id="editBot">Edit bot</button>' : ''}</div></div>`;
    $('retry').onclick = route;
    if ($('editBot')) $('editBot').onclick = () => botSheet({ id: bot().id });
  }
}
addEventListener('hashchange', route);
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installPrompt = e; });

// ---------- boot ----------
(async function boot() {
  // quick-add from a link: ?url=…&token=…&name=…  (removed from the address bar right away)
  const qs = new URLSearchParams(location.search);
  if (qs.get('token')) {
    const url = (qs.get('url') || '').replace(/\/+$/, '');
    const existing = bots.find(b => baseOf(b) === (url || location.origin));
    if (existing) { existing.token = qs.get('token'); activeId = existing.id; }
    else { const nb = { id: 'b' + Date.now().toString(36), name: qs.get('name') || '', url, token: qs.get('token') }; bots.push(nb); activeId = nb.id; }
    saveBots();
    history.replaceState(null, '', location.pathname + location.hash);
  }
  // opened from a bot's own server: offer it automatically
  if (!bots.length) {
    try {
      const r = await fetch('health', { cache: 'no-store' });
      const d = r.ok && (r.headers.get('content-type') || '').includes('json') ? await r.json() : null;
      if (d && 'connection' in d) { route(); botSheet({ url: '', name: '' }); return; }
    } catch { }
  }
  if (!activeId && bots[0]) activeId = bots[0].id;
  route();
})();

if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => { }));
