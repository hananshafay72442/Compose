import test from 'node:test';
import assert from 'node:assert/strict';
import { mobileTabs, mobileSwipeTarget } from '../src/layouts/dashboard/mobileTabs.js';

const swipe = (dx, extra = {}) => ({ dx, dy: 4, duration: 280, width: 390, ...extra });

test('swipes follow the visible tabs in both directions without wrapping', () => {
    mobileTabs.forEach(({ to }, i) => {
        assert.equal(mobileSwipeTarget(to, swipe(-120)), mobileTabs[i + 1]?.to || null);
        assert.equal(mobileSwipeTarget(to, swipe(120)), mobileTabs[i - 1]?.to || null);
    });
});

test('vertical scrolls, diagonals and taps do not change tabs', () => {
    for (const gesture of [swipe(-15), swipe(-110, { dy: 150 }), swipe(-90, { dy: 80 }),
        swipe(-120, { duration: 0 })]) {
        assert.equal(mobileSwipeTarget('/dashboard', gesture), null);
    }
    assert.equal(mobileSwipeTarget('/dashboard', swipe(-50, { duration: 400 })), null);
    assert.equal(mobileSwipeTarget('/dashboard', swipe(-50, { duration: 90 })), '/dashboard/rooms');
});

test('slow deliberate drags settle, while a last-moment reversal returns to the current tab', () => {
    assert.equal(mobileSwipeTarget('/dashboard', swipe(-170, { duration: 1800, velocity: 0 })), '/dashboard/rooms');
    assert.equal(mobileSwipeTarget('/dashboard', swipe(-100, { velocity: 1.2 })), null);
    assert.equal(mobileSwipeTarget('/dashboard/rooms', swipe(40, { velocity: .8 })), '/dashboard');
    assert.equal(mobileSwipeTarget('/dashboard', swipe(-40, { duration: 700, velocity: 0 })), null);
    assert.equal(mobileSwipeTarget('/dashboard', swipe(-20, { duration: 20, velocity: -2 })), null);
});

test('room workspaces, forms, notification pages and settings are outside the tab sequence', () => {
    for (const path of ['/dashboard/rooms/new', '/dashboard/rooms/join', '/dashboard/rooms/example',
        '/dashboard/notifications', '/dashboard/settings', '/dashboard/support']) {
        assert.equal(mobileSwipeTarget(path, swipe(-140)), null);
    }
});


test('calendar replaces deadlines in mobile tabs while the deadline list remains a separate destination', () => {
    assert.deepEqual(mobileTabs[2], { to: '/dashboard/calendar', label: 'Calendar' });
    assert.equal(mobileSwipeTarget('/dashboard/deadlines', swipe(-140)), null);
});

test('approved tab order and profile outside the swipe sequence', () => {
    assert.deepEqual(mobileTabs.map(tab => tab.to), ['/dashboard','/dashboard/rooms','/dashboard/calendar','/dashboard/chats','/dashboard/university']);
    assert.equal(mobileSwipeTarget('/dashboard/profile', swipe(140)), null);
});
for (const width of [320,360,390,430]) {
    test('mobile swipe sequence at ' + width + 'px', () => {
        mobileTabs.forEach(({to}, index) => {
            assert.equal(mobileSwipeTarget(to, swipe(-140,{width})), mobileTabs[index+1]?.to || null);
            assert.equal(mobileSwipeTarget(to, swipe(140,{width})), mobileTabs[index-1]?.to || null);
        });
    });
}
