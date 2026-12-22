import { startYouTubePlayback } from '../src/features/video-workbench/utils/youtube.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { bindPlayerShortcuts, playerShortcut } from '../src/features/video-workbench/utils/shortcuts.js';
import { nextRate, playbackRates } from '../src/features/video-workbench/utils/speed.js';

function shortcut(key, options = {}) {
    const body = { closest: () => null };
    const stage = {
        ownerDocument: {
            body,
            documentElement: { dataset: { inputMode: options.mode } },
            querySelector: () => options.dialog,
        },
        contains: () => Boolean(options.inside),
    };
    return playerShortcut({ key, target: body, ...options }, stage);
}

test('player shortcuts distinguish five-second arrows, ten-second skips, speed, volume and positions', () => {
    for (const [key, action] of Object.entries({
        f: 'fullscreen', F: 'fullscreen', t: 'cinema', T: 'cinema', ' ': 'space',
        k: 'play', MediaPlayPause: 'play', m: 'mute', M: 'mute', ArrowLeft: 'back5', ArrowRight: 'forward5',
        j: 'back10', l: 'forward10', ArrowUp: 'louder', ArrowDown: 'quieter', Home: 0, End: 1,
    })) assert.equal(shortcut(key), action);
    assert.equal(shortcut('<', { shiftKey: true }), 'slower');
    assert.equal(shortcut('>', { shiftKey: true }), 'faster');
    for (let i = 0; i <= 9; i++) assert.equal(shortcut(String(i)), i / 10);
});

test('typing, native controls, dialogs and browser shortcuts leave playback alone', () => {
    for (const options of [
        { target: {} },
        { inside: true, target: { isContentEditable: true } },
        { inside: true, target: { closest: selector => selector.includes('select') } },
        { ctrlKey: true }, { metaKey: true }, { altKey: true }, { isComposing: true },
        { defaultPrevented: true }, { dialog: true },
    ]) {
        for (const key of ['f', 't', ' ', 'm', 'k', 'j', 'l', '0', '>', 'Home', 'ArrowLeft', 'ArrowRight']) {
            assert.equal(shortcut(key, options), null);
        }
    }
    assert.equal(shortcut('ArrowRight', { shiftKey: true }), null);
    assert.equal(shortcut('Enter'), null);
    const button = { closest: selector => selector === 'button' };
    assert.equal(shortcut(' ', { inside: true, target: button, mode: 'keyboard' }), null);
    assert.equal(shortcut(' ', { inside: true, target: button, mode: 'pointer' }), 'space');
});

function keyboard(context) {
    context.mock.timers.enable({ apis: ['setTimeout'] });
    const doc = new EventTarget();
    doc.defaultView = new EventTarget();
    doc.closest = doc.querySelector = () => null;
    const stage = { ownerDocument: doc, contains: element => element === doc, setPointerCapture: id => { doc.captured = id; } };
    const actions = [];
    const unbind = bindPlayerShortcuts(stage, action => {
        actions.push(action);
        if (action === 'boost' || action === 'pointerBoost') return () => actions.push('restored');
        return action !== 'mute';
    });
    context.after(unbind);
    function send(type, key = ' ', repeat = false) {
        const event = Object.assign(new Event(type, { cancelable: true }), { key, repeat });
        doc.dispatchEvent(event);
        return event.defaultPrevented;
    }
    return { doc, send, actions, unbind };
}

test('Space taps toggle once, holds restore the original rate without pausing', context => {
    const { send, actions } = keyboard(context);
    assert.ok(send('keydown'));
    context.mock.timers.tick(100);
    assert.ok(send('keyup'));
    assert.deepEqual(actions, ['play']);
    send('keydown');
    context.mock.timers.tick(500);
    send('keydown', ' ', true);
    assert.deepEqual(actions, ['play', 'boost']);
    assert.ok(send('keyup'));
    assert.deepEqual(actions, ['play', 'boost', 'restored']);
});

test('pointer holds boost until release, cancellation or lost capture and leave controls alone', context => {
    const { doc, actions } = keyboard(context);
    const pointer = (type, id = 3) => doc.dispatchEvent(Object.assign(new Event(type), {
        isPrimary: true, pointerId: id, button: 0,
    }));
    doc.matches = () => false;
    pointer('pointerdown');
    context.mock.timers.tick(500);
    assert.equal(doc.captured, undefined);
    doc.matches = selector => selector === '.wb-player-stage';
    pointer('pointerdown');
    context.mock.timers.tick(150);
    pointer('pointerup');
    context.mock.timers.tick(500);
    assert.deepEqual(actions, []);
    for (const end of ['pointerup', 'pointercancel', 'lostpointercapture']) {
        pointer('pointerdown');
        assert.equal(doc.captured, 3);
        context.mock.timers.tick(400);
        pointer('pointerup', 4);
        assert.deepEqual(actions, ['pointerBoost']);
        pointer(end);
        pointer('lostpointercapture');
        assert.deepEqual(actions.splice(0), ['pointerBoost', 'restored']);
    }
});

test('losing focus, hiding the page and unmounting release held keys', context => {
    const { doc, send, actions, unbind } = keyboard(context);
    send('keydown');
    doc.defaultView.dispatchEvent(new Event('blur'));
    context.mock.timers.tick(500);
    assert.deepEqual(actions, []);
    for (const cancel of [
        () => doc.defaultView.dispatchEvent(new Event('blur')),
        () => doc.dispatchEvent(new Event('visibilitychange')),
        unbind,
    ]) {
        send('keydown');
        context.mock.timers.tick(500);
        cancel();
        send('keyup');
        assert.deepEqual(actions.splice(0), ['boost', 'restored']);
    }
    assert.equal(send('keydown', 'k'), false);
});

test('repeat seeks and volume changes, ignore repeated toggles and retain disabled controls', context => {
    const { send, actions } = keyboard(context);
    assert.equal(send('keydown', 'm'), false);
    assert.ok(send('keydown', 'ArrowLeft', true));
    assert.ok(send('keydown', 'ArrowUp', true));
    assert.ok(send('keydown', 'k', true));
    assert.deepEqual(actions, ['mute', 'back5', 'louder']);
});

test('speed controls use only supported steps and keep normal speed available', () => {
    assert.deepEqual(playbackRates([]), [1]);
    const steps = playbackRates([1.25, 0.5, 2, 0, 1.25, NaN, 0.25, 1.5, 1.75]);
    assert.deepEqual(steps, [0.25, 0.5, 1, 1.25, 1.5, 1.75, 2]);
    assert.equal(nextRate(steps, 1, -1), 0.5);
    assert.equal(nextRate(steps, 1, 1), 1.25);
    assert.equal(nextRate(steps, 2, 1), undefined);
});

test('YouTube starts at a low volume before seeking or playing, without raising a quiet player', () => {
    for (const [original, expected] of [[100, 25], [10, 10], [0, 0], [undefined, 25]]) {
        for (const time of [0, 42]) {
            const calls = [];
            startYouTubePlayback({
                getVolume: () => original,
                setVolume: value => calls.push(['volume', value]),
                seekTo: (seconds, allowSeekAhead) => calls.push(['seek', seconds, allowSeekAhead]),
                playVideo: () => calls.push(['play']),
            }, time);
            assert.deepEqual(calls, [['volume', expected], ...(time ? [['seek', time, true]] : []), ['play']]);
        }
    }
});
