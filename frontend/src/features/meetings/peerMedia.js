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

    function ensure(id) {
        if (id === localId || peers.has(id) || typeof RTCPeerConnection === 'undefined') return peers.get(id);
        const pc = new RTCPeerConnection({ iceServers });
        const peer = { id, pc, queue: Promise.resolve(), candidates: [], stream: new MediaStream() };
        peers.set(id, peer);
        peer.timeout = setTimeout(() => {
            if (pc.connectionState !== 'connected') onConnection(id, 'failed');
        }, 15000);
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
            if (state === 'failed' && localId < id && !peer.restarting) {
                peer.restarting = true;
                offer(peer, { iceRestart: true });
            }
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
                for (const pending of peer.candidates.splice(0)) await pc.addIceCandidate(pending);
            } else if (candidate) {
                if (pc.remoteDescription) await pc.addIceCandidate(candidate);
                else peer.candidates.push(candidate);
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
