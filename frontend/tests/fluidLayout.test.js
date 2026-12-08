import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL('../src/' + path, import.meta.url), 'utf8');
const dashboard = read('pages/dashboard/DashboardPage.module.css');
const rooms = read('pages/rooms/RoomPage.module.css');
const calendar = read('features/calendar/PersonalCalendar.module.css');

test('dashboard cards reflow with available content width, not a device breakpoint', () => {
    assert.match(dashboard, /container:dashboard\s*\/\s*inline-size/);
    assert.match(dashboard, /repeat\(auto-fit,minmax\(min\(100%,310px\),1fr\)\)/);
    assert.match(dashboard, /@container dashboard \(max-width:780px\)/);
    assert.doesNotMatch(dashboard, /@media\s*\((?:min-width:1500px|max-width:1050px)\)/);
});
test('rooms header and search respond to the actual panel while cards stay intrinsic', () => {
    assert.match(rooms, /container:rooms\s*\/\s*inline-size/);
    assert.match(rooms, /@container rooms \(max-width:570px\)/);
    assert.match(rooms, /repeat\(auto-fill,minmax\(min\(100%,270px\),1fr\)\)/);
    assert.doesNotMatch(rooms, /@media\s*\(max-width:1100px\)/);
});
test('calendar preserves seven day columns and constrains the options popover to its header', () => {
    assert.match(calendar, /container:calendar\s*\/\s*inline-size/);
    assert.match(calendar, /grid-template-columns:repeat\(7,minmax\(0,1fr\)\)/);
    assert.match(calendar, /\.header\s*\{[^}]*position:relative/);
    assert.match(calendar, /\.options\s*\{\s*position:static/);
    assert.match(calendar, /\.optionsBody\s*\{[^}]*width:min\(390px,100%\)/);
    assert.match(calendar, /\.page \.day,\.blank\s*\{[^}]*min-height:clamp\(44px,min\(10cqi,12dvh\),100px\)/);
    assert.match(calendar, /\.toolbar\s*\{[^}]*flex-wrap:wrap/);
    assert.match(calendar, /\.filters\s*\{[^}]*min-inline-size:0/);
    assert.match(calendar, /\.optionsBody \.filters select\s*\{[^}]*width:min\(100%,250px\)/);
    assert.doesNotMatch(calendar, /@media\s*\(max-width:700px\)/);
});
