import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { filterRoomDirectory } from '../src/pages/rooms/roomDirectory.js';
import { selectDesktopChat } from '../src/pages/chats/chatInbox.js';

const read=path=>readFileSync(new URL('../src/'+path,import.meta.url),'utf8');

test('room ownership, type and text filters combine without mutating room lists',()=>{
    const rooms=[{token:'1',roomName:'Software Engineering',description:'Project',preset:'university',isOwner:true},
                 {token:'2',roomName:'Project team',description:'Software',preset:'project',isOwner:false}];
    assert.deepEqual(filterRoomDirectory(rooms,{query:' software ',ownership:'owned'}),[rooms[0]]);
    assert.deepEqual(filterRoomDirectory(rooms,{query:'project',type:'project',ownership:'joined'}),[rooms[1]]);
    assert.deepEqual(filterRoomDirectory(rooms,{ownership:'joined',type:'university'}),[]);
    assert.equal(rooms.length,2);
});

test('desktop inbox keeps explicit selection after sorting/filtering and never falls back after revocation',()=>{
    const a={key:'one:1'},b={key:'two:2'};
    assert.equal(selectDesktopChat([a,b],[b,a],null),b);
    assert.equal(selectDesktopChat([a,b],[b],a.key),a);
    assert.equal(selectDesktopChat([b],[b],a.key),null);
    assert.equal(selectDesktopChat([],[],null),null);
});

test('desktop rooms retain pointer-origin ripple, reduced motion and real active avatars',()=>{
    const jsx=read('pages/rooms/RoomPage.jsx'),css=read('pages/rooms/RoomPage.module.css');
    assert.match(jsx,/onPointerEnter=\{setRoomRippleOrigin\}/);
    assert.match(jsx,/presence\.members\.slice\(0,2\)/);
    assert.match(css,/prefers-reduced-motion:reduce/);
    assert.match(css,/--room-ripple-x/);
});

test('desktop chats reuse the current messaging component and mobile list',()=>{
    const page=read('pages/chats/ChatsPage.jsx');
    assert.match(page,/if \(!mobile\) return <DesktopChats/);
    assert.match(page,/<RoomMessaging room=\{workspace\.room\}/);
    assert.match(page,/<MobileChatList/);
    assert.match(page,/next\.delete\('message'\)/);
    assert.match(page,/err\.status===401 \|\| err\.status===403 \|\| err\.status===404/);
});

test('video library shows thumbnails and starts the YouTube player on play',()=>{
    const library=read('features/video-workbench/RoomVideos.jsx'),player=read('features/video-workbench/VideoPlayer.jsx');
    assert.match(library,/getYoutubeId\(link\.trim\(\)\)/);
    assert.match(library,/Add YouTube video/);
    assert.match(library,/desktop \|\| linkedId \? recordings\?\.find\(item => item\.id === linkedId\)/);
    assert.match(library,/unavailableId === linkedId && !selected/);
    assert.match(library,/next\.delete\('recording'\)/);
    assert.match(library,/<VideoThumbnail recordingId=\{item\.id\} lazy/);
    assert.match(player,/onClick=\{\(\) => setAllowedVideo\(videoId\)\}/);
    assert.match(player,/allowedVideo !== videoId/);
    assert.match(player,/autoplay: 1/);
});

test('video review exposes native YouTube audio settings alongside the annotated Compose seek bar', () => {
    const player = read('features/video-workbench/VideoPlayer.jsx');
    const controls = read('features/video-workbench/ControlBar.jsx');
    const workbench = read('features/video-workbench/Workbench.jsx');
    assert.match(player, /controls:\s*1/);
    const settings = read('features/video-workbench/PlaybackSettings.jsx');
    assert.doesNotMatch(controls + settings, /wb-audio|Original Audio|YouTube audio tracks/);
    assert.match(settings, /aria-label="Playback speed"/);
    assert.match(player, /<ControlBar[\s\S]*?notes=\{notes\}[\s\S]*?onSeek=\{onSeek\}/);
    assert.match(controls, /aria-label="Playback position"/);
    assert.match(controls, /data-kind=\{note.kind\}[\s\S]*?onClick=\{\(\) => onSeek\(note.time\)\}/);
    assert.match(workbench, /if \(player\?\.seekTo\) player\.seekTo\(target, true\)/);
});

test('only the default video view leaves a gap below navigation and cinema spans the room', () => {
    const room = read('features/rooms/RoomWorkspace.module.css');
    const workbench = read('features/video-workbench/Workbench.jsx');
    const css = read('features/video-workbench/workbench.css');
    assert.match(room, /data-view='videos'\]:has\(:global\(\.wb-library\[data-video-detail\]\)\) \.roomMain\s*\{\s*padding-block-start:/);
    assert.match(room, /\.wb-review-layout\.is-cinema\)\) \.roomMain\s*\{\s*padding-block-start: 0;/);
    assert.match(room, /data-view='videos'\]:has\(:global\(\.wb-review-layout\.is-cinema\)\)[^{}]*\{\s*grid-template-columns: minmax\(0, 1fr\)/);
    assert.match(workbench, /const \[cinemaMode, setCinemaMode\] = useState\(false\)/);
    assert.match(css, /\.wb-library\[data-desktop-video\]\[data-video-detail\]\s*\{[^}]*max-width: none;[^}]*padding: 0 0/);
    assert.match(css, /\.wb-video-frame\s*\{[^}]*width: 100%;[^}]*aspect-ratio: 16 \/ 9/);
    assert.doesNotMatch(css, /--wb-cinema-(?:media|picture)-width/);
    assert.match(css, /\.wb-review-layout\s*\{[^}]*position: relative/);
    assert.doesNotMatch(css, /\.wb-library \.wb-notes-list\s*\{[^}]*overflow(?:-y)?:\s*(?:auto|scroll)\b/);
});

test('cinema fits the full picture and the actual control rows in the visible room', () => {
    const room = read('features/rooms/RoomWorkspace.module.css');
    const css = read('features/video-workbench/workbench.css');
    const player = read('features/video-workbench/VideoPlayer.jsx');
    assert.match(room, /\.wb-review-layout\.is-cinema\)\) \.content\s*\{[^}]*container-type: size/);
    assert.match(css, /\.is-cinema \.wb-player-stage:not\(:fullscreen, \[popover\]\)\s*\{[^}]*flex-direction: column;[^}]*max-height: 94cqh/);
    assert.match(css, /\.is-cinema [^{]*:is\(\.wb-video-frame, \.wb-video-preview\)\s*\{[^}]*flex: 0 1 calc\(96cqw \* 9 \/ 16\);[^}]*width: auto;[^}]*min-height: 0/);
    assert.match(css, /\n\.wb-control-deck\s*\{[^}]*flex: none/);
    assert.match(player, /if \(cinemaMode\)[^}]*scrollIntoView\(\{ block: "start"[^}]*container: "nearest"/);
});

test('the player surround stays black and cinema marker previews fit within the controls', () => {
    const css = read('features/video-workbench/workbench.css');
    const controls = read('features/video-workbench/ControlBar.jsx');
    assert.match(controls, /const compact = cinemaMode \|\| isFullscreen/);
    assert.match(controls, /<MarkerPreview id=\{tooltipId\}/);
    assert.match(read('features/video-workbench/Timeline.jsx'), /<MarkerPreview id=\{tooltipId\}/);
    assert.match(read('features/video-workbench/MarkerPreview.jsx'), /<MathText text=\{noteText\(note\.content\)\}/);
    assert.match(css, /--wb-player-surface: var\(--video-black\);/);
    assert.match(css, /--wb-player-accent: color-mix\([^;]*var\(--accent\)/);
    assert.match(controls, /className="wb-playback-row"[\s\S]*?\{compact && markerPreview\}[\s\S]*?className="wb-playback-end"/);
    assert.match(css, /\.wb-cinema-marker-preview > \*\s*\{[^}]*white-space: nowrap;[^}]*text-overflow: ellipsis/);
});

test('cinema fits the thumb and annotation markers on one rail without shrinking seek targets', () => {
    const css = read('features/video-workbench/workbench.css');
    const cinema = css.match(/\.is-cinema \.wb-player-stage:not\(:fullscreen, \[popover\]\) \.wb-video-frame \+ \.wb-control-deck \.wb-player-track\s*\{([^}]+)\}/)?.[1];
    assert.ok(cinema);
    assert.match(cinema, /--wb-seek-padding: calc\(var\(--wb-player-track-height\) - var\(--wb-rail-height\)\)/);
    assert.doesNotMatch(cinema, /overflow|margin-top|translate/);
    assert.match(css, /\.wb-seek-range\s*\{[^}]*height: var\(--wb-player-track-height\)[^}]*padding: 0 0 var\(--wb-seek-padding\)/);
    assert.match(css, /\.wb-player-marker\s*\{[^}]*height: 100%/);
    assert.match(css, /\.wb-player-marker::before\s*\{[^}]*inset: 0 0 var\(--wb-seek-padding\)[^}]*margin: auto/);
    assert.match(css, /::-webkit-slider-thumb\s*\{[^}]*margin-top: calc\(\(var\(--wb-rail-height\) - var\(--wb-thumb-size\)\) \/ 2\)/);
});

test('the seek line and annotation endpoints follow the center of the range thumb', () => {
    const css = read('features/video-workbench/workbench.css');
    assert.match(css, /\.wb-player-markers\s*\{[^}]*inset: 0 calc\(var\(--wb-thumb-size\) \/ 2\)/);
    assert.match(css, /\.wb-seek-range\s*\{[^}]*center \/ calc\(100% - var\(--wb-thumb-size\)\)/);
    assert.match(css, /\.wb-seek-range::-webkit-slider-runnable-track\s*\{[^}]*background: var\(--wb-rail\)/);
    assert.match(css, /\.wb-seek-range::-moz-range-track\s*\{[^}]*background: var\(--wb-rail\)/);
});

test('video control auto-hide fades buttons, timeline, and markers together without collapsing the player', () => {
    const css = read('features/video-workbench/workbench.css');
    const controls = read('features/video-workbench/ControlBar.jsx');
    const player = read('features/video-workbench/VideoPlayer.jsx');
    const idleControls = css.match(/\.wb-control-deck\[data-playing\]:where\(:not\(\[data-controls-active\], \[data-input-mode="keyboard"\] :has\(:focus-visible\)\)\)\s*\{([^}]+)\}/)?.[1];
    assert.ok(idleControls);
    assert.match(idleControls, /opacity: 0/);
    assert.doesNotMatch(idleControls, /grid-template-rows|height:|display:/);
    assert.match(controls, /className="wb-player-track"[\s\S]*className="wb-playback-row"/);
    assert.match(css, /(?:^|\n)\.wb-control-deck\s*\{[^}]*background: transparent;[^}]*transition: opacity/);
    assert.match(css, /\.wb-player-stage\[data-preview\] \.wb-control-deck\s*\{\s*position: absolute;/);
    assert.match(player, /className="wb-player-stage"[^>]*onPointerOver=\{revealControls\}[^>]*onPointerMove=\{revealControls\}/);
    assert.match(player, /setTimeout\(\(\) => setControlsActive\(false\), 2500\)/);
});

test('cinema controls follow the measured picture when the room resizes', () => {
    const css = read('features/video-workbench/workbench.css');
    const player = read('features/video-workbench/VideoPlayer.jsx');
    assert.match(player, /className="wb-video-frame" ref=\{pictureRef\}/);
    assert.match(player, /new ResizeObserver\(syncWidth\)[\s\S]*observer\.observe\(picture\)[\s\S]*observer\.disconnect\(\)/);
    assert.match(css, /\.is-cinema \.wb-player-stage:not\(:fullscreen, \[popover\]\) \.wb-control-deck\s*\{[^}]*var\(--wb-picture-width,[^}]*margin-inline: auto/);
});

test('room creation preview uses real draft values and sends chosen avatar',()=>{
    const page=read('features/rooms/RoomCreate.jsx'),api=read('features/rooms/roomApi.js');
    assert.match(page,/aria-label="Room preview"/);
    assert.match(page,/avatar=\{values\.avatar\}/);
    assert.match(page,/settings: permissionDraft/);
    assert.match(api,/preset, avatar, settings/);
});

test('desktop scoped settings layouts retain the original narrow panel and mobile view',()=>{
    assert.match(read('features/rooms/RoomDetail.jsx'),/fullPage=\{!isMobile\}/);
    assert.match(read('features/rooms/RoomSettings.jsx'),/fullPage = false/);
    assert.match(read('pages/settings/DesktopAccount.module.css'),/@media\(min-width:761px\)/);
    assert.match(read('pages/admin/AdminProfile.module.css'),/\.details \{ display:none; \}/);
    assert.match(read('features/meetings/MeetingLobby.jsx'),/Camera and mic are off when you join/);
});

test('desktop university picker hides the sibling illustration and retains browse/search',()=>{
    const css=read('pages/moellim/UniversityConnect.module.css'),jsx=read('pages/moellim/UniversityConnect.jsx');
    assert.match(css,/\.layout > \.directoryArt \{ display:none; \}/);
    assert.match(jsx,/Browse institutions/);
    assert.match(jsx,/api\('\/moellim\/directory'/);
});
test('desktop chat refresh is cancelled when switching rooms',()=>{
    const page=read('pages/chats/ChatsPage.jsx');
    assert.match(page,/refreshRequest\.current\?\.controller\.abort\(\)/);
    assert.match(page,/if\(refreshRequest\.current===request\) refreshRequest\.current=null/);
});
