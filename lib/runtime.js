/** Shared runtime state: the live socket, connection status and linking info (QR + pairing code). */
const PhoneNumber = require('awesome-phonenumber');

const state = {
    sock: null,
    connection: 'starting', // starting | connecting | open | close
    registered: false,
    pairingCode: null,
    pairingNumber: null,
    pairingCodeAt: null,
    qr: null,
    qrAt: null,
    user: null,
    startedAt: Date.now(),
    connectedAt: null,
    stats: { autoReplies: 0, agentReplies: 0, statusesViewed: 0, statusesLiked: 0, antiDelete: 0, antiViewOnce: 0, voiceTranscribed: 0, imagesSeen: 0 }
};

function setSock(s) { state.sock = s; }
function getSock() {
    if (!state.sock || state.connection !== 'open') {
        const e = new Error('WhatsApp is not connected yet');
        e.code = 'not_connected';
        throw e;
    }
    return state.sock;
}
function bump(stat, n = 1) { state.stats[stat] = (state.stats[stat] || 0) + n; }

/**
 * Ask WhatsApp for an 8-character pairing code for this number (alternative to scanning the QR).
 * Works while the bot is not linked yet and the socket is up (a QR has been generated).
 */
async function requestPairing(number) {
    const n = String(number || '').replace(/[^0-9]/g, '');
    if (!PhoneNumber('+' + n).isValid()) throw new Error('Invalid phone number. Use full international format without + or spaces, e.g. 254712345678');
    if (state.connection === 'open' || state.registered) throw new Error('WhatsApp is already linked');
    if (!state.sock) throw new Error('Bot is still starting, try again in a few seconds');
    let code = await state.sock.requestPairingCode(n);
    code = code?.match(/.{1,4}/g)?.join('-') || code;
    state.pairingCode = code;
    state.pairingNumber = n;
    state.pairingCodeAt = Date.now();
    return code;
}

/** Linking info for the /pair page, REST and MCP. */
async function linkInfo({ withQrImage = false } = {}) {
    const info = {
        connection: state.connection,
        linked: state.connection === 'open',
        user: state.user ? { id: state.user.id, name: state.user.name } : null,
        pairingCode: state.pairingCode,
        pairingNumber: state.pairingNumber,
        pairingCodeAgeSeconds: state.pairingCodeAt ? Math.round((Date.now() - state.pairingCodeAt) / 1000) : null,
        qrAvailable: !!state.qr && state.connection !== 'open'
    };
    if (withQrImage && info.qrAvailable) {
        info.qrImage = await require('qrcode').toDataURL(state.qr, { margin: 1, width: 300 });
    }
    return info;
}

module.exports = { state, setSock, getSock, bump, requestPairing, linkInfo };
