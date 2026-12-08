import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const sidebar = readFileSync(new URL('../src/layouts/dashboard/Sidebar.module.css', import.meta.url), 'utf8');
const layout = readFileSync(new URL('../src/layouts/dashboard/DashboardLayout.module.css', import.meta.url), 'utf8');

test('sidebar uses continuous viewport sizing instead of a height breakpoint', () => {
    assert.match(sidebar, /--sidebar-extra:\s*clamp\(0px,\s*calc\(100dvh - 480px\),\s*160px\)/);
    assert.match(sidebar, /--support-art-space:\s*clamp\(0px,\s*calc\(100dvh - 510px\),\s*100px\)/);
    assert.doesNotMatch(sidebar, /@media\s*\([^)]*(?:min|max)-height/);
    assert.match(sidebar, /\.navigation,\s*\.bottomNavigation\s*\{[^}]*flex-shrink:\s*0/);
    assert.match(sidebar, /\.link\s*\{[^}]*min-height:\s*42px/);
    assert.match(sidebar, /\.bottomNavigation \.link\s*\{[^}]*min-height:\s*48px/);
});

test('dashboard width is fluid and sidebar scroll stays below its fixed controls', () => {
    assert.match(layout, /--sidebar-width:\s*clamp\(200px,\s*20vw,\s*240px\)/);
    assert.match(layout, /\.sidebarSlot\s*\{[^}]*height:\s*100dvh;[^}]*padding-top:\s*68px/);
    assert.match(layout, /\.sidebarSlot \.desktopSidebar\s*\{[^}]*overflow-y:\s*auto;[^}]*height:\s*100%;[^}]*padding-top:\s*0/);
    assert.match(layout, /\.sidebarSlot \.desktopSidebar\s*\{[^}]*overscroll-behavior-y:\s*contain/);
});
