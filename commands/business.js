/**
 * Business / AI owner commands:
 *   bizmenu, setprefix, setemoji, autoreply, setai, business (biz), antiviewonce, alwaysonline,
 *   pausebot, resumebot, botconfig, apitoken, save
 */
const { downloadContentFromMessage } = require('@whiskeysockets/baileys');
const botConfig = require('../lib/botConfig');
const { actions } = require('../server/actions');
const runtime = require('../lib/runtime');

const COMMANDS = ['bizmenu', 'setprefix', 'setemoji', 'statusemoji', 'autoreply', 'setai', 'business', 'biz', 'antiviewonce', 'antivv',
    'alwaysonline', 'pausebot', 'resumebot', 'botconfig', 'apitoken', 'save', 'autostatusreact', 'getsession', 'exportconfig', 'dashboard', 'app'];

const onOff = v => (/^(on|enable|true|yes|1)$/i.test(v) ? true : /^(off|disable|false|no|0)$/i.test(v) ? false : null);
const yes = b => (b ? '✅ ON' : '❌ OFF');

function menu(p) {
    const c = botConfig.get();
    const ai = botConfig.getAiSettings();
    return `*💼 BUSINESS BOT MENU*

*Status*
• Prefix: ${c.prefix}
• Auto-reply: ${yes(c.autoReply.enabled)} (mode: ${c.autoReply.mode})
• AI: ${ai.provider} / ${ai.model} ${ai.apiKey ? '🔑' : '⚠️ no key'}
• Business: ${c.businesses[c.activeBusiness]?.name} (${c.activeBusiness})
• Status view: ${yes(c.status.autoView)} | like: ${yes(c.status.autoReact)} ${c.status.randomEmoji ? '🎲' : c.status.emoji}
• Anti-delete: ${yes(c.antiDelete.enabled)} | Anti-view-once: ${yes(c.antiViewOnce.enabled)}

*Auto-reply*
${p}autoreply on/off
${p}autoreply mode ai | agent | keywords | message
${p}autoreply groups on/off
${p}autoreply takeover <minutes>
${p}autoreply delay <seconds>
${p}autoreply ack <text|off>
${p}pausebot [minutes] / ${p}resumebot  (in a chat)

*AI*
${p}setai provider anthropic|openai|gemini|groq|openrouter|deepseek|ollama|custom
${p}setai key <api-key>
${p}setai model <model>
${p}setai baseurl <url>
${p}setai test <message>
${p}setai voice auto|groq|openai|gemini|off [key]
${p}setai vision on/off
${p}autoreply media on/off  (understand voice notes & images)

*Businesses / instructions*
${p}biz list | ${p}biz show [id]
${p}biz add <name>
${p}biz use <id>
${p}biz set instructions <text>
${p}biz set name|language|away <text>
${p}biz faq add price,cost | Our prices start at...
${p}biz faq list | ${p}biz faq del <number>
${p}biz hours on/off | ${p}biz hours mon 09:00-17:00
${p}biz timezone Africa/Nairobi
${p}biz assign <id>  (this chat uses that business)
${p}biz delete <id>

*Features*
${p}setprefix <symbol>
${p}setemoji <emoji> | random on/off | list 😍,🔥,💯
${p}autostatus on/off  |  ${p}autostatusreact on/off
${p}antidelete on/off [chat|owner]
${p}antiviewonce on/off [chat|owner]
${p}alwaysonline on/off
${p}save  (reply to a status to save it)
${p}botconfig | ${p}apitoken | ${p}app (phone app link)

*Backup (Heroku)*
${p}getsession   (SESSION_ID, sent to your own chat)
${p}exportconfig (BOT_CONFIG, sent to your own chat)`;
}

async function saveStatus(sock, chatId, message) {
    const ctx = message.message?.extendedTextMessage?.contextInfo;
    const q = ctx?.quotedMessage;
    if (!q) return '❌ Reply to a status with this command.';
    const types = [['imageMessage', 'image'], ['videoMessage', 'video'], ['audioMessage', 'audio']];
    const self = sock.user.id.split(':')[0] + '@s.whatsapp.net';
    for (const [k, t] of types) {
        if (!q[k]) continue;
        const stream = await downloadContentFromMessage(q[k], t);
        let buffer = Buffer.from([]);
        for await (const chunk of stream) buffer = Buffer.concat([buffer, chunk]);
        const caption = `📥 Saved status${ctx.participant ? ` from @${ctx.participant.split('@')[0]}` : ''}${q[k].caption ? `\n\n${q[k].caption}` : ''}`;
        const content = t === 'audio' ? { audio: buffer, mimetype: q[k].mimetype || 'audio/mpeg' } : { [t]: buffer, caption, mentions: ctx.participant ? [ctx.participant] : [] };
        await sock.sendMessage(self, content);
        return chatId === self ? null : '✅ Status saved to your chat.';
    }
    const text = q.conversation || q.extendedTextMessage?.text;
    if (text) { await sock.sendMessage(self, { text: `📥 Saved status:\n\n${text}` }); return '✅ Status saved to your chat.'; }
    return '❌ Unsupported status type.';
}

async function business(args, rest, chatId) {
    const c = botConfig.get();
    const sub = (args[0] || 'list').toLowerCase();
    const active = c.activeBusiness;
    const b = c.businesses[active];

    if (sub === 'list') {
        return '*🏢 Businesses*\n\n' + Object.values(c.businesses).map(x => `${x.id === active ? '⭐' : '•'} *${x.id}* — ${x.name} (${(x.faqs || []).length} FAQs)`).join('\n') +
            `\n\nPer-chat assignments: ${Object.keys(c.chatBusiness).length}`;
    }
    if (sub === 'show') {
        const x = actions.getBusiness(args[1] || active);
        return `*🏢 ${x.name}* (${x.id})\n\n*Instructions:*\n${x.instructions}\n\n*Language:* ${x.language || 'auto'}\n*FAQs:* ${(x.faqs || []).length}\n` +
            `*Hours:* ${x.hours?.enabled ? Object.entries(x.hours.schedule).map(([d, r]) => `${d} ${r || 'closed'}`).join(', ') + ` (${x.hours.timezone})` : 'always open'}`;
    }
    if (sub === 'add') {
        const name = rest.replace(/^add\s*/i, '').trim();
        if (!name) return '❌ Usage: biz add <business name>';
        const nb = botConfig.upsertBusiness({ name });
        return `✅ Business *${nb.name}* created with id *${nb.id}*.\nSwitch to it with: biz use ${nb.id}\nThen: biz set instructions <text>`;
    }
    if (sub === 'use') { actions.setActiveBusiness(args[1]); return `✅ Active business: *${c.businesses[args[1]].name}*`; }
    if (sub === 'delete') { actions.deleteBusiness(args[1]); return `🗑️ Deleted business ${args[1]}`; }
    if (sub === 'assign') { const r = actions.assignBusiness(chatId, args[1]); return `✅ This chat now uses *${r.business}*`; }
    if (sub === 'unassign') { actions.assignBusiness(chatId); return '✅ This chat now uses the active business.'; }
    if (sub === 'timezone') { botConfig.upsertBusiness({ id: active, hours: { timezone: args[1] } }); return `✅ Timezone: ${args[1]}`; }

    if (sub === 'set') {
        const field = (args[1] || '').toLowerCase();
        const value = rest.replace(/^set\s+\S+\s*/i, '').trim();
        if (!value) return '❌ Usage: biz set instructions|name|language|away <text>';
        const map = { instructions: { instructions: value }, prompt: { instructions: value }, name: { name: value }, language: { language: value }, away: { hours: { awayMessage: value } } };
        if (!map[field]) return '❌ Field must be instructions, name, language or away';
        botConfig.upsertBusiness({ id: active, ...map[field] });
        return `✅ Updated *${field}* for ${b.name}`;
    }

    if (sub === 'faq') {
        const action = (args[1] || 'list').toLowerCase();
        const faqs = [...(b.faqs || [])];
        if (action === 'list') return faqs.length ? '*❓ FAQs*\n\n' + faqs.map((f, i) => `${i + 1}. [${[].concat(f.keywords).join(', ')}] → ${f.reply}`).join('\n') : 'No FAQs yet. Add: biz faq add price,cost | Our prices start at...';
        if (action === 'add') {
            const body = rest.replace(/^faq\s+add\s*/i, '');
            const [kw, ...replyParts] = body.split('|');
            const reply = replyParts.join('|').trim();
            if (!kw?.trim() || !reply) return '❌ Usage: biz faq add keyword1,keyword2 | reply text';
            faqs.push({ keywords: kw.split(',').map(s => s.trim()).filter(Boolean), reply });
        } else if (action === 'del' || action === 'delete') {
            const i = Number(args[2]) - 1;
            if (!(i >= 0 && i < faqs.length)) return '❌ Usage: biz faq del <number from faq list>';
            faqs.splice(i, 1);
        } else return '❌ Usage: biz faq add|list|del';
        b.faqs = faqs; // replace the whole list (deepMerge would merge arrays as values anyway)
        botConfig.save();
        return `✅ FAQs updated (${faqs.length} total)`;
    }

    if (sub === 'hours') {
        const v = onOff(args[1]);
        if (v !== null) { botConfig.upsertBusiness({ id: active, hours: { enabled: v } }); return `✅ Business hours ${yes(v)}`; }
        const day = (args[1] || '').toLowerCase().slice(0, 3);
        if (!['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].includes(day)) return '❌ Usage: biz hours on/off | biz hours mon 09:00-17:00 | biz hours sun closed';
        const range = /^closed$/i.test(args[2] || '') ? '' : args[2];
        if (range && !/^\d{2}:\d{2}-\d{2}:\d{2}$/.test(range)) return '❌ Time format: 09:00-17:00';
        botConfig.upsertBusiness({ id: active, hours: { schedule: { [day]: range } } });
        return `✅ ${day}: ${range || 'closed'}`;
    }
    return '❌ Unknown sub-command. See bizmenu.';
}

/**
 * @returns {Promise<boolean>} true if the message was one of these commands
 */
async function handleBusinessCommand(sock, chatId, message, rawText, { isOwner }) {
    const text = (rawText || '').trim();
    if (!text.startsWith('.')) return false; // main.js already normalized the prefix to "."
    const args = text.slice(1).trim().split(/\s+/);
    const cmd = (args.shift() || '').toLowerCase();
    if (!COMMANDS.includes(cmd)) return false;
    const rest = text.slice(1).trim().slice(cmd.length).trim();
    const p = botConfig.getPrefix();
    const reply = t => t && sock.sendMessage(chatId, { text: t }, { quoted: message });

    if (!isOwner) { await reply('❌ This command is only for the bot owner.'); return true; }

    try {
        switch (cmd) {
            case 'bizmenu': await reply(menu(p)); break;

            case 'setprefix': {
                const np = args[0];
                if (!np) { await reply(`Current prefix: *${p}*\nUsage: ${p}setprefix !`); break; }
                actions.updateSettings({ prefix: np });
                await reply(`✅ Prefix changed to *${np}*\nExample: ${np}menu`);
                break;
            }

            case 'setemoji':
            case 'statusemoji': {
                const a = (args[0] || '').toLowerCase();
                if (!a) { const s = botConfig.get().status; await reply(`Status like emoji: ${s.emoji}\nRandom: ${yes(s.randomEmoji)} (${s.emojiList.join(' ')})\n\nUsage: ${p}setemoji 🔥 | ${p}setemoji random on | ${p}setemoji list 😍,🔥,💯`); break; }
                if (a === 'random') { const v = onOff(args[1]); actions.updateSettings({ statusRandomEmoji: !!v }); await reply(`✅ Random status emoji ${yes(!!v)}`); break; }
                if (a === 'list') {
                    const list = rest.replace(/^list\s*/i, '').split(/[,\s]+/).filter(Boolean);
                    if (!list.length) { await reply('❌ Usage: setemoji list 😍,🔥,💯'); break; }
                    actions.updateSettings({ statusEmojiList: list });
                    await reply(`✅ Random emoji list: ${list.join(' ')}`);
                    break;
                }
                actions.updateSettings({ statusEmoji: args[0], statusRandomEmoji: false, statusAutoReact: true });
                await reply(`✅ Statuses will be liked with ${args[0]}`);
                break;
            }

            case 'autostatusreact': {
                const v = onOff(args[0]);
                if (v === null) { await reply(`Usage: ${p}autostatusreact on/off`); break; }
                actions.updateSettings({ statusAutoReact: v });
                await reply(`✅ Status likes ${yes(v)}`);
                break;
            }

            case 'autoreply': {
                const a = (args[0] || '').toLowerCase();
                const v = onOff(a);
                if (v !== null) { actions.updateSettings({ autoReply: v }); await reply(`✅ Auto-reply ${yes(v)} (mode: ${botConfig.get().autoReply.mode})`); break; }
                if (a === 'mode') { actions.updateSettings({ autoReplyMode: (args[1] || '').toLowerCase() }); await reply(`✅ Auto-reply mode: *${args[1]}*`); break; }
                if (a === 'groups') { const g = !!onOff(args[1]); actions.updateSettings({ autoReplyGroups: g }); await reply(`✅ Group replies (when mentioned) ${yes(g)}`); break; }
                if (a === 'takeover') { actions.updateSettings({ humanTakeoverMinutes: Number(args[1]) || 0 }); await reply(`✅ Bot pauses ${Number(args[1]) || 0} min in a chat after you reply manually (0 = never)`); break; }
                if (a === 'delay') { actions.updateSettings({ autoReplyCooldownSeconds: Number(args[1]) || 0 }); await reply(`✅ Reply delay: ${Number(args[1]) || 0}s`); break; }
                if (a === 'media') { const v = !!onOff(args[1]); actions.updateSettings({ understandMedia: v }); await reply(`✅ Voice notes & images understood: ${yes(v)}`); break; }
                if (a === 'ack') { const t = rest.replace(/^ack\s*/i, ''); actions.updateSettings({ agentAckMessage: /^off$/i.test(t) ? '' : t }); await reply('✅ Agent acknowledgement updated'); break; }
                const ar = botConfig.get().autoReply;
                await reply(`*💬 Auto-reply*\nEnabled: ${yes(ar.enabled)}\nMode: ${ar.mode}\nGroups: ${yes(ar.groups)}\nDelay: ${ar.cooldownSeconds}s\nHuman takeover: ${ar.humanTakeoverMinutes} min\n\nUsage: ${p}autoreply on/off | mode ai/agent/keywords/message | groups on/off | takeover <min> | delay <sec> | ack <text|off>`);
                break;
            }

            case 'setai': {
                const a = (args[0] || '').toLowerCase();
                if (a === 'provider') { const r = actions.setAi({ provider: args[1] }); await reply(`✅ AI provider: ${r.provider} (model: ${r.effectiveModel})`); break; }
                if (a === 'key') {
                    if (!args[1]) { await reply('❌ Usage: setai key <api-key>'); break; }
                    actions.setAi({ apiKey: args[1] });
                    try { await sock.sendMessage(chatId, { delete: message.key }); } catch { } // don't leave the key in the chat
                    await sock.sendMessage(chatId, { text: `✅ API key saved (${botConfig.maskKey(args[1])}). I tried to delete your message containing it.` });
                    break;
                }
                if (a === 'model') { const r = actions.setAi({ model: args[1] || '' }); await reply(`✅ Model: ${r.effectiveModel}`); break; }
                if (a === 'baseurl') { actions.setAi({ baseUrl: args[1] || '' }); await reply(`✅ Base URL: ${args[1] || 'default'}`); break; }
                if (a === 'voice') {
                    const prov = (args[1] || '').toLowerCase();
                    if (!['auto', 'groq', 'openai', 'gemini', 'off'].includes(prov)) { await reply('❌ Usage: setai voice auto|groq|openai|gemini|off [api-key]'); break; }
                    actions.setAi({ transcriptionProvider: prov, ...(args[2] ? { transcriptionApiKey: args[2] } : {}) });
                    if (args[2]) { try { await sock.sendMessage(chatId, { delete: message.key }); } catch { } }
                    const tr = require('../lib/ai').transcriptionSettings();
                    await reply(`✅ Voice transcription: ${prov}${tr ? ` → using ${tr.provider} (${tr.model})` : prov === 'off' ? '' : ' ⚠️ no usable key found, add one: setai voice groq <key>'}`);
                    break;
                }
                if (a === 'vision') { const v = !!onOff(args[1]); actions.setAi({ vision: v }); await reply(`✅ AI sees images: ${yes(v)}`); break; }
                if (a === 'test') {
                    const q = rest.replace(/^test\s*/i, '') || 'Hi, what do you sell?';
                    const r = await actions.draftReply(null, q);
                    await reply(`🧪 *AI test* (${r.business})\n\n*Customer:* ${q}\n*Bot:* ${r.draft}`);
                    break;
                }
                const ai = botConfig.getPublic().ai;
                await reply(`*🧠 AI settings*\nProvider: ${ai.provider}\nModel: ${ai.effectiveModel}\nKey: ${ai.apiKey || 'missing'} (${ai.apiKeySource})\nBase URL: ${ai.baseUrl || 'default'}\n\nUsage: ${p}setai provider|key|model|baseurl|test`);
                break;
            }

            case 'business':
            case 'biz': await reply(await business(args, rest, chatId)); break;

            case 'antiviewonce':
            case 'antivv': {
                const v = onOff(args[0]);
                if (v === null) { const s = botConfig.get().antiViewOnce; await reply(`Anti-view-once: ${yes(s.enabled)} (send to: ${s.sendTo})\nUsage: ${p}antiviewonce on/off [owner|chat]`); break; }
                actions.updateSettings({ antiViewOnce: v, ...(args[1] ? { antiViewOnceSendTo: args[1].toLowerCase() } : {}) });
                await reply(`✅ Anti-view-once ${yes(v)}`);
                break;
            }

            case 'alwaysonline': {
                const v = onOff(args[0]);
                if (v === null) { await reply(`Usage: ${p}alwaysonline on/off`); break; }
                actions.updateSettings({ alwaysOnline: v });
                sock.sendPresenceUpdate(v ? 'available' : 'unavailable').catch(() => { });
                await reply(`✅ Always online ${yes(v)}`);
                break;
            }

            case 'pausebot': { const m = Number(args[0]) || 0; actions.pauseChat(chatId, m); await reply(`⏸️ Auto-reply paused in this chat ${m ? `for ${m} min` : 'until resumebot'}`); break; }
            case 'resumebot': actions.resumeChat(chatId); await reply('▶️ Auto-reply resumed in this chat'); break;

            case 'botconfig': {
                const s = actions.status();
                await reply(`*⚙️ Bot config*\n\`\`\`${JSON.stringify({ ...s, user: undefined }, null, 2)}\`\`\``);
                break;
            }

            case 'apitoken': {
                const self = sock.user.id.split(':')[0] + '@s.whatsapp.net';
                const { API_TOKEN } = require('../server/http');
                const base = runtime.publicUrl() || 'https://<your-domain>';
                await sock.sendMessage(self, { text: `🔑 *API / MCP token*\n${API_TOKEN}\n\nMCP URL: ${base}/mcp\nHeader: Authorization: Bearer <token>` });
                if (chatId !== self) await reply('🔑 Sent the token to your own chat (Message yourself).');
                break;
            }

            case 'save': await reply(await saveStatus(sock, chatId, message)); break;

            case 'getsession':
            case 'exportconfig': {
                const self = sock.user.id.split(':')[0] + '@s.whatsapp.net';
                const isSession = cmd === 'getsession';
                const value = isSession ? actions.exportSession().SESSION_ID : actions.exportConfig().BOT_CONFIG;
                await sock.sendMessage(self, { text: `${isSession ? 'SESSION_ID' : 'BOT_CONFIG'}=${value}` });
                await sock.sendMessage(self, { text: `⚠️ Keep this secret. ${isSession ? 'It gives full access to this WhatsApp account.' : 'It contains your API keys.'}\nPaste it as a config var on Heroku so the bot ${isSession ? 'stays linked' : 'keeps its settings'} after restarts.` });
                if (chatId !== self) await reply('🔐 Sent to your own chat (Message yourself).');
                break;
            }

            case 'dashboard':
            case 'app': {
                // one-tap login link: sent only to the owner's own chat because it carries the API token
                const self = sock.user.id.split(':')[0] + '@s.whatsapp.net';
                const { API_TOKEN } = require('../server/http');
                const base = runtime.publicUrl();
                const q = new URLSearchParams({ url: base, token: API_TOKEN, name: botConfig.get().botName }).toString();
                const local = `http://localhost:${Number(process.env.PORT) || 3000}/?token=${API_TOKEN}#/home`;
                if (!base) {
                    await sock.sendMessage(self, { text: `📱 *Vin Bot app*\n\nOpen this on the PC or phone that runs the bot:\n${local}\n\n⚠️ This link contains your API token. Don't share it.` });
                    if (chatId !== self) await reply('📱 Sent the app link to your own chat (Message yourself).');
                    break;
                }
                await sock.sendMessage(self, { text: `📱 *Vin Bot app*\n\nOpen to manage this bot (tap, then "Add to Home Screen"):\n${runtime.MANAGER_URL}/?${q}#/home` +
                    (base ? `\n\nOr on the bot itself: ${base}/?token=${API_TOKEN}#/home` : `\n\nOn the device running the bot: http://localhost:${Number(process.env.PORT) || 3000}/?token=${API_TOKEN}#/home`) +
                    `\n\n⚠️ These links contain your API token. Don't share them.` });
                if (chatId !== self) await reply('📱 Sent the app link to your own chat (Message yourself).');
                break;
            }
        }
    } catch (e) {
        await reply(`❌ ${e.message}`);
    }
    return true;
}

module.exports = { handleBusinessCommand, COMMANDS };
