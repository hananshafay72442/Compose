const CONNECTION_TIMEOUT = 15000;
const DISCONNECT_GRACE = 3500;

export function createPeerMedia({ iceServers, localId, signal, tracks, onMedia, onConnection }) {
    const peers = new Map();

    function enqueue(peer, operation) {
        peer.queue = peer.queue.then(async () => {
            if (peer.pc.signalingState !== 'closed') await operation(peer.pc);
        }).catch(() => {
            if (peer.pc.signalingState !== 'closed') onConnection(peer.id, 'failed');
        });
    }

    function updateSenders(pc) {
        const current = tracks();
        return Promise.all(pc.getTransceivers().map(transceiver => (
            transceiver.sender.replaceTrack(current[transceiver.receiver.track.kind] ?? null)
        )));
    }

    function watchConnection(peer, delay = CONNECTION_TIMEOUT) {
        clearTimeout(peer.timeout);
        peer.timeout = setTimeout(() => recoverConnection(peer), delay);
    }

    function recoverConnection(peer) {
        const { pc, id } = peer;
        if (pc.connectionState === 'connected' || pc.signalingState === 'closed') return;
        if (localId < id && !peer.restarting && pc.remoteDescription && pc.signalingState === 'stable') {
            // Only the original offerer retries, so two simultaneous ICE restarts cannot collide.
            peer.restarting = true;
            onConnection(id, 'disconnected');
            offer(peer, { iceRestart: true });
            watchConnection(peer);
        } else {
            onConnection(id, 'failed');
        }
    }

    function ensure(id) {
        if (id === localId || peers.has(id) || typeof RTCPeerConnection === 'undefined') return peers.get(id);
        const pc = new RTCPeerConnection({ iceServers });
        const peer = { id, pc, queue: Promise.resolve(), candidates: [], stream: new MediaStream() };
        peers.set(id, peer);
        watchConnection(peer, localId < id ? CONNECTION_TIMEOUT : CONNECTION_TIMEOUT * 2);
        pc.onicecandidate = ({ candidate }) => {
            if (candidate) signal(id, { candidate: candidate.toJSON() });
        };
        pc.ontrack = ({ track }) => {
            peer.stream.addTrack(track);
            onMedia(id, peer.stream);
        };
        pc.onconnectionstatechange = () => {
            const state = pc.connectionState;
            onConnection(id, state);
            if (state === 'connected') {
                clearTimeout(peer.timeout);
                peer.restarting = false;
            }
            if (state === 'disconnected') watchConnection(peer, localId < id ? DISCONNECT_GRACE : CONNECTION_TIMEOUT * 2);
            if (state === 'failed' && localId < id) recoverConnection(peer);
        };
        if (localId < id) {
            pc.addTransceiver('audio', { direction: 'sendrecv' });
            pc.addTransceiver('video', { direction: 'sendrecv' });
            offer(peer);
        }
        return peer;
    }

    function offer(peer, options) {
        enqueue(peer, async pc => {
            await updateSenders(pc);
            const description = await pc.createOffer(options);
            await pc.setLocalDescription(description);
            signal(peer.id, { description: pc.localDescription.toJSON() });
        });
    }

    function candidateMatches(description, candidate) {
        if (!description) return false;
        return !candidate.usernameFragment || description.sdp.split(/\r?\n/)
            .includes('a=ice-ufrag:' + candidate.usernameFragment);
    }

    async function addCandidate(pc, candidate) {
        try {
            await pc.addIceCandidate(candidate);
        } catch (error) {
            // One unusable candidate should not interrupt signaling or discard the remaining routes.
            if (error.name !== 'OperationError') throw error;
        }
    }

    function receive({ from, description, candidate }) {
        const peer = ensure(from);
        if (!peer) return;
        enqueue(peer, async pc => {
            if (description) {
                await pc.setRemoteDescription(description);
                if (description.type === 'offer') {
                    for (const transceiver of pc.getTransceivers()) transceiver.direction = 'sendrecv';
                    await updateSenders(pc);
                    await pc.setLocalDescription(await pc.createAnswer());
                    signal(from, { description: pc.localDescription.toJSON() });
                }
                for (const pending of peer.candidates.splice(0)) {
                    if (candidateMatches(pc.remoteDescription, pending)) await addCandidate(pc, pending);
                    else peer.candidates.push(pending);
                }
            } else if (candidate) {
                if (candidateMatches(pc.remoteDescription, candidate)) {
                    await addCandidate(pc, candidate);
                } else {
                    if (peer.candidates.length >= 128) peer.candidates.shift();
                    peer.candidates.push(candidate);
                }
            }
        });
    }

    function remove(id) {
        const peer = peers.get(id);
        if (!peer) return;
        peers.delete(id);
        clearTimeout(peer.timeout);
        peer.pc.onconnectionstatechange = null;
        peer.pc.close();
    }

    return {
        ensure,
        receive,
        remove,
        update: () => peers.forEach(peer => enqueue(peer, updateSenders)),
        close: () => peers.forEach(peer => remove(peer.id)),
    };
}
