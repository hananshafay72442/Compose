import test from 'node:test';
import assert from 'node:assert/strict';
import { runPlayerShortcut } from '../src/features/video-workbench/utils/shortcuts.js';

function press(key, options = {}) {
    const body = { closest: () => null };
    const stage = {
        ownerDocument: {
            body,
            documentElement: { dataset: { inputMode: options.mode } },
            querySelector: () => options.dialog,
        },
        contains: () => Boolean(options.inside),
        querySelector: selector => {
            if (options.disabled) return null;
            assert.match(selector, /:enabled$/);
            return { click() { clicked = selector.match(/aria-keyshortcuts="([^"]+)"/)[1]; } };
        },
    };
    let clicked = null;
    let prevented = false;
    const event = { key, target: body, preventDefault() { prevented = true; }, ...options };
    const handled = runPlayerShortcut(event, stage);
    assert.equal(prevented, handled);
    return { handled, clicked };
}

test('player shortcuts activate the corresponding control and prevent native scrolling', () => {
    for (const [key, shortcut] of Object.entries({
        f: 'F', F: 'F', t: 'T', T: 'T', ' ': 'Space', ArrowLeft: 'ArrowLeft', ArrowRight: 'ArrowRight',
    })) {
        assert.deepEqual(press(key), { handled: true, clicked: shortcut });
    }
    assert.equal(press('ArrowLeft', { repeat: true }).clicked, 'ArrowLeft');
    for (const key of ['f', 't', ' ']) {
        assert.deepEqual(press(key, { repeat: true }), { handled: true, clicked: null });
    }
});

test('typing, native controls, dialogs and browser shortcuts leave playback alone', () => {
    for (const options of [
        { target: {} }, // Any focus outside the player, including the notes panel.
        { inside: true, target: { isContentEditable: true } },
        { inside: true, target: { closest: selector => selector.includes('select') } },
        { ctrlKey: true }, { metaKey: true }, { altKey: true }, { isComposing: true },
        { defaultPrevented: true }, { dialog: true }, { disabled: true },
    ]) {
        for (const key of ['f', 't', ' ', 'ArrowLeft', 'ArrowRight']) {
            assert.deepEqual(press(key, options), { handled: false, clicked: null });
        }
    }
    assert.equal(press('ArrowRight', { shiftKey: true }).handled, false);
    assert.equal(press('Enter').handled, false);
    const button = { closest: selector => selector === 'button' };
    assert.equal(press(' ', { inside: true, target: button, mode: 'keyboard' }).handled, false);
    assert.equal(press(' ', { inside: true, target: button, mode: 'pointer' }).clicked, 'Space');
});
