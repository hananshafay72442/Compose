# Testing

From `backend`, after installing requirements, run:

```sh
python -m unittest discover -s tests -q
```

The suite uses disposable fixtures and includes permissions, CSRF, session behavior, room isolation, moderation, messages, events, notifications, university sync and migrations. New upload checks exercise file-type mismatches, durable download after the local directory disappears, and chunk removal. Tests with mocked providers do not establish live external delivery.

From `frontend`:

```sh
npm ci --include=dev
node --test tests/*.test.js
npm run build
```

From `collaboration`:

```sh
npm install
npm test
npm run build:client
```

## GitHub Actions

| Workflow | Coverage |
| --- | --- |
| [Launch checks](../../.github/workflows/launch-checks.yml) | Backend regression suite, onboarding logic, Yjs tests and production builds |
| [Dependency and regression checks](../../.github/workflows/security.yml) | Frontend Node tests and build, npm and Python dependency audits |
| [Collaboration regression](../../.github/workflows/collaboration-regression.yml) | Focused realtime, document, messaging and board checks, available for manual runs |
| [Auth and memory regression](../../.github/workflows/auth-memory-regression.yml) | Auth limits, worker behavior and memory comparison on the testing branch |
| [Isolated scalability checks](../../.github/workflows/scalability-test.yml) | Bounded HTTP benchmark against disposable data |
| [Railway capacity](capacity.md) | Opt-in live workload and explicit target, thresholds and cleanup |

[Capacity results](capacity-results.md) records measurements. [University upgrade verification](university-runtime.md) records a migration recovery case.

## Query scaling checks

`backend/tests/test_query_scaling.py` uses small disposable databases to check room-list counts and shared-item query growth. A history page containing 50 distinct shared folders must resolve them with one source query, and chat search must also batch its source lookups. Foreign-room, pending and missing sources remain hidden.

Room-list member counts are restricted to the signed-in user's rooms before aggregation. Workspace member lists fetch display and permission fields rather than complete account records. Shared resource previews omit resource bodies. Existing unique email indexes, cursor-paged message history and bounded connection pooling remain in place.

These regressions check query behavior and correctness, not latency with 100,000 accounts or sustained production capacity. No large synthetic dataset is needed to run them.

## Manual release checklist

- Two users in separate rooms cannot read each other's private content.
- A removed member loses socket and HTTP access.
- Login/logout, password changes, account deletion and session expiration behave correctly.
- A permitted upload downloads with identical bytes after a fresh application process.
- Documents converge and persist, and reconnects do not duplicate work.
- Reminder times, opt-out and cancellation are tested on actual devices.
- University syncing handles revoked credentials and duplicate personal/shared courses.
- Mobile layouts, keyboard focus, contrast and reduced motion are checked in browsers.
- Backup restoration is exercised against an isolated database.

See [dated capacity results](capacity-results.md) for measurements and their limits. Raw JSON belongs in the harness results folder or workflow artifacts, not among user guides.

## Collaboration stability

The Launch checks workflow now also runs the Yjs/schema regression suite and builds the production collaboration bundle before building the frontend with it. The offline-merge regression simulates a disconnected peer returning after another peer's saved edit, including repeated updates. It does not replace browser-level reconnect and server-restart tests.

The initial collaboration ticket request retries transient transport failures and retryable HTTP responses with capped backoff. It stops on permission errors or navigation away; it does not retry document writes. A failed initial module download may still require a browser reload. The GitHub webhook regression uses mocked commit verification and tests replay and identity isolation. Live GitHub delivery, the ten-user warm-service live update target, database/file restoration, and student acceptance are still outstanding.

## Mobile and accessibility

The narrow room document layout keeps a compact room header and document breadcrumb, hides the room tab bar during live editing, and provides horizontally scrollable editing commands and action controls. The document breadcrumb returns to the document list; the normal room tabs return there. No editor command is removed. Mobile dialog sizing, input text sizes, touch targets, safe-area padding, dashboard skip navigation, and reduced-motion handling were improved. These are source-level changes, not a certification of WCAG conformance or browser compatibility.

Manual verification: use 320, 360, 390, 768 and 1024 CSS-pixel widths; test Android Chrome and iOS Safari, portrait/landscape and keyboard open. Verify text selection and format controls, ribbon scrolling, share/export, comments, review sidebar, document back navigation, video timeline seeking and note creation, focus restoration, and 200% zoom. Do not infer actual device results from source regression checks.

## Meetings

Run the [meeting regression tests](../../backend/tests/test_room_meetings.py) for admission, start/end permissions, repeated starts, alerts, reconnect and shared whiteboard state.

On staging, try a project room and a university room with two accounts and separate browser sessions. Verify the lobby with device permissions granted and denied, microphone/camera switching on a phone, screen sharing, reconnect, membership revocation and Leave versus End meeting. Draw on the meeting board from both sessions and confirm that room board edits persist while meeting board edits disappear when the call ends. Check that a room without whiteboard access hides the room board, and verify live device push separately. Use separate networks to check TURN if the deployment provides it.

## Global search

The dashboard shell exposes Search Compose via Ctrl+K or Cmd+K, with a compact header button on desktop and mobile. The /api/room/search endpoint searches current room memberships with published-content visibility rules, rate limits, and a bounded number of category queries. The first all-content search returns up to six items per category; selecting a category returns up to 25. It does not search personal university content or index attachment bytes.

Run the frontend Node regression suite and backend unittest suite. Manually verify keyboard navigation (arrows, Enter, Escape, focus restoration), phone search at 320/390/430px and with the on-screen keyboard, light/dark palettes, cancellation while typing, all result links, account isolation/revocation, and no changes to room-specific search shortcuts. Browser testing and large-data query latency are separate from source/unit checks.
