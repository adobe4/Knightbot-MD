/** Shared runtime state: the live socket, connection status and pairing info. */
const state = {
    sock: null,
    connection: 'starting', // starting | connecting | open | close
    pairingCode: null,
    qr: null,
    user: null,
    startedAt: Date.now(),
    connectedAt: null,
    stats: { autoReplies: 0, agentReplies: 0, statusesViewed: 0, statusesLiked: 0, antiDelete: 0, antiViewOnce: 0 }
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

module.exports = { state, setSock, getSock, bump };
