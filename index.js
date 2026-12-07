/**
 * Vin Bot - WhatsApp business bot (built on Knight Bot)
 * WhatsApp bot with AI auto-replies, MCP / REST control and per-business instructions.
 *
 * Credits:
 * - Knight Bot by Professor (MIT)
 * - Baileys Library by @adiwajshing / WhiskeySockets
 * - Pair Code implementation inspired by TechGod143 & DGXEON
 */
require('dotenv').config()
require('./settings')
const fs = require('fs')
const path = require('path')
const zlib = require('zlib')
const chalk = require('chalk')
const PhoneNumber = require('awesome-phonenumber')
const NodeCache = require('node-cache')
const pino = require('pino')
const readline = require('readline')
const {
    default: makeWASocket,
    useMultiFileAuthState,
    DisconnectReason,
    fetchLatestBaileysVersion,
    generateMessageID,
    jidDecode,
    jidNormalizedUser,
    makeCacheableSignalKeyStore,
    delay
} = require('@whiskeysockets/baileys')

const settings = require('./settings')
const botConfig = require('./lib/botConfig')
const runtime = require('./lib/runtime')
const chatLog = require('./lib/chatLog')
const autoReply = require('./lib/autoReply')
const httpServer = require('./server/http')
const { handleMessages, handleGroupParticipantUpdate, handleStatus } = require('./main')
const { smsg } = require('./lib/myfunc')
const store = require('./lib/lightweight_store')

// ---- persistent store -----------------------------------------------------------------------
store.readFromFile()
setInterval(() => store.writeToFile(), settings.storeWriteInterval || 10000)

// ---- memory guard ---------------------------------------------------------------------------
const MAX_RAM_MB = Number(process.env.MAX_RAM_MB) || 450
setInterval(() => { if (global.gc) global.gc() }, 60_000)
setInterval(() => {
    const used = process.memoryUsage().rss / 1024 / 1024
    if (used > MAX_RAM_MB) {
        console.log(`⚠️ RAM too high (>${MAX_RAM_MB}MB), restarting bot...`)
        process.exit(1) // pm2 / Heroku / Railway restart the process
    }
}, 30_000)

// ---- session ----------------------------------------------------------------------------------
const SESSION_DIR = path.resolve(process.env.SESSION_DIR || './session')
fs.mkdirSync(SESSION_DIR, { recursive: true })

/** Restore creds.json from SESSION_ID (base64 / gzip+base64, optional "Prefix!" or "Prefix~" in front). */
function restoreSessionFromEnv() {
    const sid = (process.env.SESSION_ID || '').trim()
    const credsPath = path.join(SESSION_DIR, 'creds.json')
    if (!sid || fs.existsSync(credsPath)) return
    try {
        const b64 = sid.split(/[!~]/).pop()
        let buf = Buffer.from(b64, 'base64')
        try { buf = zlib.gunzipSync(buf) } catch { }
        JSON.parse(buf.toString('utf8')) // validate
        fs.writeFileSync(credsPath, buf)
        console.log(chalk.green('✅ Session restored from SESSION_ID'))
    } catch (e) {
        console.log(chalk.red('❌ SESSION_ID is invalid, ignoring it: ' + e.message))
    }
}

/** One-tap link to the Vin Bot app, already logged in to this bot. Sent only to the owner's own chat. */
function appLinkText(c) {
    const base = runtime.publicUrl()
    if (!base) { // running on a PC or phone with no public address: the bot serves the app itself
        const local = `http://localhost:${Number(process.env.PORT) || 3000}/?token=${httpServer.API_TOKEN}#/home`
        return `\n\n*Manage your bot* (open on the device running the bot):\n${local}\n\nThis link logs you in. Don't share it.`
    }
    const q = new URLSearchParams({ url: base, token: httpServer.API_TOKEN, name: c.botName }).toString()
    return `\n\n*Manage your bot:*\n${runtime.MANAGER_URL}/?${q}#/home\n\nThis link logs you in. Don't share it.`
}

let loggedOut = false
let askedNumber = false
const pairingNumber = (process.env.PAIRING_NUMBER || '').replace(/[^0-9]/g, '')
const rl = process.stdin.isTTY ? readline.createInterface({ input: process.stdin, output: process.stdout }) : null
const question = (text) => new Promise((resolve) => rl.question(text, resolve))

global.botname = botConfig.get().botName
global.themeemoji = '•'

async function startBot() {
    if (!loggedOut) restoreSessionFromEnv()
    const { version } = await fetchLatestBaileysVersion()
    const { state, saveCreds } = await useMultiFileAuthState(SESSION_DIR)
    const msgRetryCounterCache = new NodeCache()
    const cfg = botConfig.get()

    const sock = makeWASocket({
        version,
        logger: pino({ level: 'silent' }),
        browser: ['Ubuntu', 'Chrome', '20.0.04'],
        auth: {
            creds: state.creds,
            keys: makeCacheableSignalKeyStore(state.keys, pino({ level: 'fatal' }).child({ level: 'fatal' })),
        },
        // Staying "online" stops the phone from getting notifications; only do it when asked.
        markOnlineOnConnect: !!cfg.alwaysOnline,
        generateHighQualityLinkPreview: true,
        syncFullHistory: false,
        getMessage: async (key) => {
            const jid = jidNormalizedUser(key.remoteJid)
            const msg = await store.loadMessage(jid, key.id)
            return msg?.message || ''
        },
        msgRetryCounterCache,
        defaultQueryTimeoutMs: undefined,
    })
    runtime.setSock(sock)
    runtime.state.connection = 'connecting'
    store.bind(sock.ev)

    // Tag every message the bot sends, so we can tell bot messages from the owner typing on the phone.
    const rawSend = sock.sendMessage.bind(sock)
    sock.sendMessage = async (jid, content, options = {}) => {
        const messageId = options.messageId || generateMessageID()
        chatLog.markBotSent(messageId)
        return rawSend(jid, content, { ...options, messageId })
    }

    // ---- messages ------------------------------------------------------------------------------
    sock.ev.on('messages.upsert', async (chatUpdate) => {
        for (const mek of chatUpdate.messages || []) {
            try {
                if (!mek.message) continue
                if (Object.keys(mek.message)[0] === 'ephemeralMessage') mek.message = mek.message.ephemeralMessage.message
                const jid = mek.key?.remoteJid
                if (jid === 'status@broadcast') { await handleStatus(sock, { messages: [mek], type: chatUpdate.type }); continue }

                chatLog.record(mek)
                const isRecent = Date.now() / 1000 - Number(mek.messageTimestamp || 0) < 120

                if (mek.key.fromMe) {
                    // The owner replied by hand from their phone -> human takeover for this chat.
                    const text = chatLog.getText(mek).trim()
                    const ownChat = jid && sock.user && jid.split('@')[0] === sock.user.id.split(':')[0]
                    if (isRecent && !chatLog.isBotSent(mek.key.id) && !text.startsWith(botConfig.getPrefix()) && !ownChat) {
                        autoReply.noteHumanReply(jid)
                    }
                } else if (chatUpdate.type === 'notify' && isRecent) {
                    const pr = botConfig.get().presence
                    if (pr.autoRead) sock.readMessages([mek.key]).catch(() => { })
                    if (pr.typing || pr.recording) sock.sendPresenceUpdate(pr.recording ? 'recording' : 'composing', jid).catch(() => { })
                    await autoReply.handleIncoming(sock, mek)
                }

                if (sock?.msgRetryCounterCache) sock.msgRetryCounterCache.clear()
                await handleMessages(sock, { messages: [mek], type: chatUpdate.type }, true)
            } catch (err) {
                console.error('Error in messages.upsert:', err)
            }
        }
    })

    sock.decodeJid = (jid) => {
        if (!jid) return jid
        if (/:\d+@/gi.test(jid)) {
            const decode = jidDecode(jid) || {}
            return (decode.user && decode.server && decode.user + '@' + decode.server) || jid
        }
        return jid
    }

    sock.ev.on('contacts.update', (update) => {
        for (const contact of update) {
            const id = sock.decodeJid(contact.id)
            if (store && store.contacts) store.contacts[id] = { id, name: contact.notify }
            chatLog.setChatName(id, contact.notify)
        }
    })

    sock.getName = (jid, withoutContact = false) => {
        const id = sock.decodeJid(jid)
        withoutContact = sock.withoutContact || withoutContact
        let v
        if (id.endsWith('@g.us')) return new Promise(async (resolve) => {
            v = store.contacts[id] || {}
            if (!(v.name || v.subject)) v = sock.groupMetadata(id) || {}
            resolve(v.name || v.subject || PhoneNumber('+' + id.replace('@s.whatsapp.net', '')).getNumber('international'))
        })
        v = id === '0@s.whatsapp.net' ? { id, name: 'WhatsApp' }
            : id === sock.decodeJid(sock.user.id) ? sock.user : (store.contacts[id] || {})
        return (withoutContact ? '' : v.name) || v.subject || v.verifiedName || PhoneNumber('+' + jid.replace('@s.whatsapp.net', '')).getNumber('international')
    }

    sock.public = true
    sock.serializeM = (m) => smsg(sock, m, store)

    // ---- linking: QR code AND pairing code are both available until the bot is linked -------------
    //  - QR: printed in the terminal/logs and shown at /pair?token=...
    //  - Pairing code: PAIRING_NUMBER env, the terminal prompt, the /pair page form, POST /api/pair or MCP
    runtime.state.registered = !!sock.authState.creds.registered
    if (!runtime.state.registered) {
        let number = pairingNumber
        if (!number && rl && !askedNumber) {
            askedNumber = true
            const answer = await question(chalk.greenBright('Type your WhatsApp number for a pairing code (e.g. 254712345678), or press Enter to scan the QR code: '))
            number = String(answer || '').replace(/[^0-9]/g, '')
        }
        if (number) {
            setTimeout(async () => {
                try {
                    const code = await runtime.requestPairing(number)
                    console.log(chalk.black(chalk.bgGreen('Your Pairing Code :')), chalk.white(code))
                    console.log(chalk.yellow('WhatsApp → Settings → Linked devices → Link a device → Link with phone number instead → enter the code.'))
                } catch (error) {
                    console.error('Error requesting pairing code:', error.message)
                }
            }, 3000)
        }
    }

    // ---- connection --------------------------------------------------------------------------
    let presenceTimer = null
    sock.ev.on('connection.update', async (s) => {
        const { connection, lastDisconnect, qr } = s
        if (qr) {
            runtime.state.qr = qr
            runtime.state.qrAt = Date.now()
            if (!runtime.state.pairingCode) {
                console.log(chalk.yellow('Scan this QR in WhatsApp → Linked devices, or get a pairing code at /pair?token=<API_TOKEN>:'))
                require('qrcode-terminal').generate(qr, { small: true })
            }
        }
        if (connection) runtime.state.connection = connection
        if (connection === 'open') {
            loggedOut = false
            runtime.state.registered = true
            runtime.state.qr = null
            runtime.state.pairingCode = null
            runtime.state.pairingNumber = null
            runtime.state.user = sock.user
            runtime.state.connectedAt = Date.now()
            const c = botConfig.get()
            if (!c.ownerNumber && sock.user?.id) botConfig.set('ownerNumber', sock.user.id.split(':')[0])

            const botNumber = sock.user.id.split(':')[0] + '@s.whatsapp.net'
            const ai = botConfig.getAiSettings()
            await sock.sendMessage(botNumber, {
                text: `🤖 *${c.botName} connected!*\n\n` +
                    `⏰ ${new Date().toLocaleString('en-GB', { timeZone: c.timezone })}\n` +
                    `🔣 Prefix: ${c.prefix}\n` +
                    `💬 Auto-reply: ${c.autoReply.enabled ? `ON (${c.autoReply.mode})` : 'OFF'}\n` +
                    `🧠 AI: ${ai.provider} / ${ai.model} ${ai.apiKey ? '✅' : '❌ no API key'}\n` +
                    `🏢 Business: ${c.businesses[c.activeBusiness]?.name}\n\n` +
                    `Type *${c.prefix}bizmenu* for business commands.` + appLinkText(c)
            }).catch(() => { })

            clearInterval(presenceTimer)
            presenceTimer = setInterval(() => {
                if (botConfig.get().alwaysOnline) sock.sendPresenceUpdate('available').catch(() => { })
            }, 60_000)

            await delay(1000)
            console.log(chalk.green(`\n${global.themeemoji} 🤖 ${c.botName} connected as ${sock.user.id} ✅`))
            console.log(chalk.blue(`Bot Version: ${settings.version}`))
        }
        if (connection === 'close') {
            clearInterval(presenceTimer)
            const statusCode = lastDisconnect?.error?.output?.statusCode
            if (statusCode === DisconnectReason.loggedOut || statusCode === 401) {
                loggedOut = true
                runtime.state.registered = false
                runtime.state.user = null
                try {
                    for (const f of fs.readdirSync(SESSION_DIR)) fs.rmSync(path.join(SESSION_DIR, f), { recursive: true, force: true })
                } catch { }
                console.log(chalk.red('Session logged out. Link the bot again (pairing code / QR).'))
                setTimeout(startBot, 3000)
            } else {
                setTimeout(startBot, statusCode === DisconnectReason.restartRequired ? 0 : 3000)
            }
        }
    })

    // ---- anticall ----------------------------------------------------------------------------
    const antiCallNotified = new Set()
    sock.ev.on('call', async (calls) => {
        try {
            const ac = botConfig.get().antiCall
            if (!ac.enabled) return
            for (const call of calls) {
                const callerJid = call.from || call.peerJid || call.chatId
                if (!callerJid) continue
                try {
                    if (typeof sock.rejectCall === 'function' && call.id) await sock.rejectCall(call.id, callerJid)
                } catch { }
                if (call.status && call.status !== 'offer') continue
                runtime.bump('callsRejected')
                if (!antiCallNotified.has(callerJid)) {
                    antiCallNotified.add(callerJid)
                    setTimeout(() => antiCallNotified.delete(callerJid), 60000)
                    if (ac.message) await sock.sendMessage(callerJid, { text: ac.message }).catch(() => { })
                }
                if (ac.block) setTimeout(() => sock.updateBlockStatus(callerJid, 'block').catch(() => { }), 800)
            }
        } catch { }
    })

    sock.ev.on('creds.update', saveCreds)
    sock.ev.on('group-participants.update', (update) => handleGroupParticipantUpdate(sock, update))
    sock.ev.on('status.update', (status) => handleStatus(sock, status))

    return sock
}

// Flush chat history / AI memory / store on shutdown (Heroku & Railway send SIGTERM on redeploy)
function shutdown(sig) {
    console.log(`${sig} received, saving data...`)
    try { chatLog.flush() } catch { }
    try { require('./lib/ai').flush() } catch { }
    try { store.writeToFile() } catch { }
    process.exit(0)
}
process.on('SIGTERM', () => shutdown('SIGTERM'))
process.on('SIGINT', () => shutdown('SIGINT'))

httpServer.start()
startBot().catch((error) => {
    console.error('Fatal error:', error)
    process.exit(1)
})
process.on('uncaughtException', (err) => console.error('Uncaught Exception:', err))
process.on('unhandledRejection', (err) => console.error('Unhandled Rejection:', err))
