import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newlyRaised, playHandRaise } from '../src/features/meetings/handRaise.js';

test('only a new raise by another participant triggers a notification', () => {
    const down = { a: { id: 'a', hand: false }, b: { id: 'b', hand: false } };
    const up = { ...down, b: { id: 'b', hand: true } };
    assert.deepEqual(newlyRaised(null, up, 'a'), []);
    assert.deepEqual(newlyRaised({}, up, 'a'), []);
    assert.deepEqual(newlyRaised(down, up, 'b'), []);
    assert.deepEqual(newlyRaised(down, up, 'a'), [up.b]);
    assert.deepEqual(newlyRaised(up, { ...up, b: { ...up.b, camera: true } }, 'a'), []);
    assert.deepEqual(newlyRaised(up, down, 'a'), []);
    assert.deepEqual(newlyRaised(down, up, 'a'), [up.b]);
});

test('two short rising tones go only to local output and are never queued on a suspended context', () => {
    const tones = [];
    const audio = {
        state: 'suspended', currentTime: 5, destination: {},
        createOscillator() {
            const tone = {
                frequency: {}, connect(node) { this.output = node; },
                start(time) { this.startTime = time; }, stop(time) { this.stopTime = time; },
            };
            tones.push(tone);
            return tone;
        },
        createGain() {
            return {
                connect(node) { this.output = node; },
                gain: {
                    setValueAtTime(value) { this.initial = value; },
                    linearRampToValueAtTime(value) { this.peak = value; },
                    exponentialRampToValueAtTime(value) { this.end = value; },
                },
            };
        },
    };
    assert.equal(playHandRaise(null), false);
    assert.equal(playHandRaise(audio), false);
    assert.equal(tones.length, 0);
    audio.state = 'running';
    assert.equal(playHandRaise(audio), true);
    assert.equal(tones.length, 2);
    assert.ok(tones[1].startTime > tones[0].startTime);
    assert.ok(tones[1].frequency.value > tones[0].frequency.value);
    for (const tone of tones) {
        assert.equal(tone.output.output, audio.destination);
        assert.ok(tone.stopTime > tone.startTime && tone.stopTime < audio.currentTime + 0.5);
        assert.equal(tone.output.gain.initial, 0);
        assert.ok(tone.output.gain.peak < 0.1 && tone.output.gain.end < 0.001);
    }
});
