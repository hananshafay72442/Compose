import test from 'node:test';
import assert from 'node:assert/strict';
import { trackConversationScroll } from '../src/features/rooms/conversationScroll.js';

function conversationList() {
    return Object.assign(new EventTarget(), { scrollHeight: 600, clientHeight: 280, dataset: {} });
}

test('only overflowing conversations show a scrollbar, and activity restarts its idle timer', t => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const list = conversationList();
    const detach = trackConversationScroll(list);
    t.after(detach);
    assert.equal(list.dataset.scrolling, undefined);
    for (const event of ['pointerenter', 'pointermove', 'scroll', 'focusin']) {
        list.dispatchEvent(new Event(event));
        t.mock.timers.tick(1499);
        assert.equal(list.dataset.scrolling, '');
    }
    t.mock.timers.tick(1);
    assert.equal(list.dataset.scrolling, undefined);
    list.scrollHeight = list.clientHeight;
    list.dispatchEvent(new Event('pointerenter'));
    assert.equal(list.dataset.scrolling, undefined);
});

test('unmounting or remounting the list cancels pending fades and removes old listeners', t => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const list = conversationList();
    const detach = trackConversationScroll(list);
    list.dispatchEvent(new Event('scroll'));
    t.mock.timers.tick(1000);
    detach();
    list.dispatchEvent(new Event('pointermove'));
    assert.equal(list.dataset.scrolling, undefined);
    const cleanup = trackConversationScroll(list);
    list.dispatchEvent(new Event('focusin'));
    t.mock.timers.tick(500);
    assert.equal(list.dataset.scrolling, '');
    cleanup();
    assert.equal(list.dataset.scrolling, undefined);
});
