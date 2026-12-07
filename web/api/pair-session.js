/* Free pairing for Vin Bot: links a WhatsApp number and hands back a SESSION_ID.
 *
 * GET /api/pair-session?number=255712345678   -> pairing code
 * GET /api/pair-session?mode=qr               -> QR code (scan with the phone that has WhatsApp)
 *
 * The answer is a stream of JSON lines:
 *   {"type":"code","code":"ABCD-EFGH"}   type it in WhatsApp > Linked devices > Link with phone number
 *   {"type":"qr","image":"data:image/png;base64,..."}
 *   {"type":"linked","number":"255..."}
 *   {"type":"session","session":"VINBOT~...","number":"255..."}   put it in SESSION_ID when deploying
 *   {"type":"error","message":"..."}
 *
 * Nothing is stored: the session lives in a temp folder for the length of this request, is sent to
 * the browser (and to the user's own WhatsApp chat as a backup), then the folder is deleted. */
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import pino from 'pino';
import QRCode from 'qrcode';
import makeWASocket, { useMultiFileAuthState, fetchLatestBaileysVersion, DisconnectReason, jidNormalizedUser, delay } from '@whiskeysockets/baileys';

const LIMIT_MS = 280 * 1000; // stay under the function's 300 s limit
const BROWSER = ['Ubuntu', 'Chrome', '20.0.04']; // same as the bot

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (req.method === 'OPTIONS') { res.statusCode = 204; return res.end(); }
  res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Accel-Buffering', 'no');

  const url = new URL(req.url, 'http://localhost');
  const mode = url.searchParams.get('mode') === 'qr' ? 'qr' : 'code';
  const number = (url.searchParams.get('number') || '').replace(/\D/g, '');
  if (req.method !== 'GET') { res.statusCode = 405; return res.end(line({ type: 'error', message: 'Use GET' })); }
  if (mode === 'code' && (number.length < 8 || number.length > 15 || number.startsWith('0'))) {
    res.statusCode = 400;
    return res.end(line({ type: 'error', message: 'Enter the number with the country code, without + or a leading 0. Example: 255712345678' }));
  }

  const send = o => { if (!res.writableEnded) res.write(line(o)); };
  const dir = await mkdtemp(join(tmpdir(), 'vinpair-'));
  let sock = null, finished = false, codeFor = null, restarts = 0;

  const finish = async (o) => {
    if (finished) return;
    finished = true;
    clearTimeout(limit); clearInterval(ping);
    if (o) send(o);
    try { sock?.ev.removeAllListeners(); sock?.end(undefined); } catch { }
    await rm(dir, { recursive: true, force: true }).catch(() => { });
    res.end();
  };
  const limit = setTimeout(() => finish({ type: 'error', message: 'Time is up. Start again and enter the code within 2 minutes.' }), LIMIT_MS);
  const ping = setInterval(() => send({ type: 'ping' }), 10000); // keeps proxies from closing the stream
  req.on('close', () => { if (!finished) finish(); });

  let version;
  try { ({ version } = await fetchLatestBaileysVersion()); } catch { }

  const start = async () => {
    const { state, saveCreds } = await useMultiFileAuthState(dir);
    const s = makeWASocket({
      version, auth: state, browser: BROWSER, logger: pino({ level: 'silent' }),
      markOnlineOnConnect: false, syncFullHistory: false, printQRInTerminal: false,
      ...(globalThis.__vinbotAgent ? { agent: globalThis.__vinbotAgent } : {}) // local tests behind a proxy only
    });
    sock = s;
    s.ev.on('creds.update', saveCreds);
    s.ev.on('connection.update', async ({ connection, lastDisconnect, qr }) => {
      if (finished || s !== sock) return;
      try {
        if (qr && mode === 'qr') send({ type: 'qr', image: await QRCode.toDataURL(qr, { margin: 1, width: 320 }) });
        if (qr && mode === 'code' && codeFor !== s) {
          codeFor = s; // one code per connection; a new connection (code expired) gets a new code
          const code = await s.requestPairingCode(number);
          send({ type: 'code', code: code.match(/.{1,4}/g).join('-') });
        }
        if (connection === 'open') {
          const me = jidNormalizedUser(s.user.id);
          send({ type: 'linked', number: me.split('@')[0] });
          await delay(5000); // let the keys finish saving
          const session = 'VINBOT~' + gzipSync(await readFile(join(dir, 'creds.json'))).toString('base64');
          try {
            await s.sendMessage(me, { text: session });
            await s.sendMessage(me, { text: '*Vin Bot*\nAbove is your SESSION_ID. Paste it in SESSION_ID when you deploy the bot.\n\nKeep it secret: anyone with it can use your WhatsApp. To cut it off, remove the device in Linked devices.' });
            await delay(1500);
          } catch { }
          return finish({ type: 'session', session, number: me.split('@')[0] });
        }
        if (connection === 'close') {
          const status = lastDisconnect?.error?.output?.statusCode;
          if (status === DisconnectReason.loggedOut) return finish({ type: 'error', message: 'WhatsApp did not accept the pairing. Start again.' });
          if (++restarts > 6) return finish({ type: 'error', message: 'Could not stay connected to WhatsApp. Start again.' });
          await delay(1000);
          if (!finished) start().catch(e => finish({ type: 'error', message: e.message }));
        }
      } catch (e) {
        finish({ type: 'error', message: 'WhatsApp error: ' + (e?.message || e) });
      }
    });
  };
  start().catch(e => finish({ type: 'error', message: e.message }));
}

function line(o) { return JSON.stringify(o) + '\n'; }
