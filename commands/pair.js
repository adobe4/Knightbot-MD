/* .pair <number>: gets a WhatsApp pairing code from the free Vin Bot pairing service
 * (vin-bot.vercel.app/#/pair). When the person links the device, the service sends their
 * SESSION_ID to their own WhatsApp chat. */
const runtime = require('../lib/runtime');

const PAIR_API = (process.env.PAIR_API || runtime.MANAGER_URL + '/api/pair-session');

async function pairCommand(sock, chatId, message, q) {
    const say = text => sock.sendMessage(chatId, { text }, { quoted: message });
    const number = String(q || '').split(',')[0].replace(/[^0-9]/g, '');
    if (!number) return say('Send the number with the country code.\nExample: .pair 255712345678\n\nOr pair on the website: ' + runtime.MANAGER_URL + '/#/pair');
    if (number.length < 8 || number.length > 15 || number.startsWith('0')) return say('Use the country code, without + or a leading 0. Example: .pair 255712345678');

    try {
        const [res] = await sock.onWhatsApp(number + '@s.whatsapp.net');
        if (!res?.exists) return say('That number is not on WhatsApp.');
    } catch { }

    await say('Getting a pairing code...');
    let r;
    try {
        r = await fetch(PAIR_API + '?number=' + number);
    } catch {
        return say('The pairing service is not reachable right now. Try again, or use ' + runtime.MANAGER_URL + '/#/pair');
    }
    // Read the stream in the background: it stays open until the device is linked.
    (async () => {
        const reader = r.body.getReader(), dec = new TextDecoder();
        let buf = '';
        try {
            for (; ;) {
                const { value, done } = await reader.read();
                if (done) break;
                buf += dec.decode(value, { stream: true });
                let i;
                while ((i = buf.indexOf('\n')) >= 0) {
                    const line = buf.slice(0, i); buf = buf.slice(i + 1);
                    let m; try { m = JSON.parse(line); } catch { continue; }
                    if (m.type === 'code') await say(`Pairing code for +${number}:\n\n*${m.code}*\n\nOn that phone: WhatsApp > Settings > Linked devices > Link a device > Link with phone number instead, then type the code.`);
                    if (m.type === 'session') await say(`+${number} is paired. The SESSION_ID was sent to that number's own WhatsApp chat.`);
                    if (m.type === 'error') await say('Pairing stopped: ' + m.message);
                }
            }
        } catch {
            await say('Pairing stopped. Try again.').catch(() => { });
        }
    })();
}

module.exports = pairCommand;
