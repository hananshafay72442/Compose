import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { createPeerMedia } from '../src/features/meetings/peerMedia.js';

test('a stalled call bounds retries and waits for the matching ICE description', async context => {
    const originalPeer = globalThis.RTCPeerConnection;
    const originalStream = globalThis.MediaStream;
    globalThis.RTCPeerConnection = class {
        signalingState = 'stable';
        connectionState = 'new';
        candidates = [];

        addTransceiver() {}
        getTransceivers() { return []; }
        createOffer({ iceRestart } = {}) { return { type: 'offer', sdp: iceRestart ? 'restart' : 'initial' }; }
        setLocalDescription(description) {
            this.localDescription = { toJSON: () => description };
            this.signalingState = 'have-local-offer';
        }
        setRemoteDescription(description) {
            this.remoteDescription = description;
            this.signalingState = 'stable';
        }
        addIceCandidate(candidate) { this.candidates.push(candidate); }
        close() { this.signalingState = 'closed'; }
    };
    globalThis.MediaStream = class {};
    context.after(() => {
        globalThis.RTCPeerConnection = originalPeer;
        globalThis.MediaStream = originalStream;
    });
    context.mock.timers.enable({ apis: ['setTimeout'] });

    const sent = [];
    const states = [];
    const peer = createPeerMedia({
        localId: 'a', iceServers: [], tracks: () => ({}),
        signal: (id, data) => sent.push([id, data]),
        onMedia() {}, onConnection: (id, state) => states.push([id, state]),
    });
    context.after(() => peer.close());
    const { pc } = peer.ensure('b');
    await setImmediate();

    peer.receive({ from: 'b', description: { type: 'answer', sdp: 'a=ice-ufrag:first\r\n' } });
    await setImmediate();
    context.mock.timers.tick(15000);
    await setImmediate();
    assert.deepEqual(sent.map(([, { description }]) => description.sdp), ['initial', 'restart']);

    const candidate = { candidate: 'candidate:fixture', sdpMid: '0', usernameFragment: 'again' };
    peer.receive({ from: 'b', candidate });
    await setImmediate();
    assert.deepEqual(pc.candidates, []);

    peer.receive({ from: 'b', description: { type: 'answer', sdp: 'a=ice-ufrag:again\r\n' } });
    await setImmediate();
    assert.deepEqual(pc.candidates, [candidate]);
    context.mock.timers.tick(15000);
    await setImmediate();
    assert.equal(sent.length, 3);
    // Even if the second answer is lost, make one final offer and stop.
    context.mock.timers.tick(15000);
    await setImmediate();
    context.mock.timers.tick(15000);
    await setImmediate();
    assert.deepEqual(sent.map(([, { description }]) => description.sdp), ['initial', 'restart', 'restart', 'restart']);
    assert.deepEqual(states.map(([, state]) => state), ['disconnected', 'disconnected', 'disconnected', 'failed']);

    pc.connectionState = 'connected';
    pc.onconnectionstatechange();
    peer.reconcile(['a', 'b', 'c']);
    await setImmediate();
    assert.equal(peer.ensure('b').pc, pc);
    assert.equal(sent.filter(([id]) => id === 'b').length, 4);
    const other = peer.ensure('c').pc;
    peer.reconcile(['a', 'b']);
    assert.equal(other.signalingState, 'closed');
    assert.notEqual(pc.signalingState, 'closed');

    pc.connectionState = 'disconnected';
    pc.onconnectionstatechange();
    context.mock.timers.tick(3500);
    await setImmediate();
    assert.equal(sent.filter(([id]) => id === 'b').length, 5);
    peer.close();
    context.mock.timers.tick(60000);
    await setImmediate();
    assert.equal(sent.length, 6);
});
