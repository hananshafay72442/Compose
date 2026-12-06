import test from 'node:test';
import assert from 'node:assert/strict';
import { workspaceSteps, roomSteps, dismissalSettings, placeCard } from '../src/features/onboarding/tourSteps.js';

test('workspace and room tours include the approved navigation topics', () => {
    assert.equal(workspaceSteps.length, 7);
    assert.equal(roomSteps.length, 6);
    assert.ok(workspaceSteps[4].targets.some(s => s.includes('/dashboard/calendar')));
    assert.ok(roomSteps[4].targets.some(s => s.includes('Resource Library')));
});
test('skipping workspace prevents both automatic tours; finishing keeps room tour available', () => {
    assert.deepEqual(dismissalSettings('workspace', true), {workspaceTourSeen:true, roomTourSeen:true});
    assert.deepEqual(dismissalSettings('workspace', false), {workspaceTourSeen:true});
    assert.deepEqual(dismissalSettings('workspace', true, true), {workspaceTourSeen:true});
    assert.deepEqual(dismissalSettings('room', true), {roomTourSeen:true});
});
test('place guide above mobile navigation and beside desktop sidebar', () => {
    assert.deepEqual(placeCard({left:120,right:190,top:700,bottom:750},{width:320,height:220},{width:360,height:760}), {left:16,top:464});
    assert.deepEqual(placeCard({left:20,right:160,top:100,bottom:600},{width:340,height:240},{width:1200,height:700}), {left:176,top:230});
});
test('missing anchor falls back to center', () => {
    assert.deepEqual(placeCard(null,{width:320,height:220},{width:360,height:760}),{left:20,top:270});
});
