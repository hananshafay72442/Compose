# Room whiteboards, video workbench, and responsiveness

## Setup after pulling

In `frontend`, run `npm ci`. The supplied video player adds `react-youtube`; Socket.IO was already installed. There are no new backend dependencies.

In `backend`, activate your virtual environment and run `flask --app wsgi db upgrade`. This applies `d84b1029c315` after the existing messaging migration. Then start the existing backend and Vite development servers normally. Keep `/socket.io` WebSocket forwarding when deploying. Use the existing single threaded Socket.IO worker setup; multiple workers would need a shared message queue and cross-process board serialization.

The migration adds `board_elements`, `vw_recordings`, `vw_notes`, and `vw_tasks`, with foreign keys to Compose rooms and users. Existing room names, memberships, groups, and messages are preserved. Existing project rooms get their board enabled; university rooms get it disabled. Video sharing defaults to admins only.

## Room behavior

- Project rooms open on Insight Board. University rooms open on their first conversation. Admins can enable the board in either preset; an enabled board becomes the initial room view.
- Room settings control whether the board is enabled, who can draw (everyone/admins/view only), and who can share videos (everyone/admins/paused).
- Video sharing is in the room's Video workbench tab. Paste a YouTube link, optionally give it a title, and choose a version. Everyone in the room sees the shared recording list. Sharing a new recording does not replace another member's selected recording.
- Each member controls their own playback. Timestamped notes/questions, timeline markers, active-note highlighting, replies, author/status/search filters, resolutions, document references, and small follow-up tasks come from the supplied workbench.
- Discussion writes follow the room's messaging permission and the member's messaging access. Only a note's author or an admin can edit, delete, resolve, or change its document reference. Members with discussion access can reply and create/update follow-up tasks.
- Document references are labels or URLs, not an integration with a document editor. Mentions are highlighted; they do not send notifications. Tasks are the supplied lightweight note tasks, not a new standalone task-management module.
- The board retains the supplied pen, shapes, partial/whole-stroke erasing, zoom, pan, keyboard shortcuts, and undo/redo for your current editing session. Saved actions are shared live and restored when reopening. Only an action's author can undo or redo it. Camera position is optional local browser state.
- Whiteboard drawing is available to everyone by default independently of messaging. Its separate setting can restrict it to admins or make the board view only.

## Responsiveness and synchronization

Room-list navigation no longer waits for a route loader. The heading and New/Join links render immediately, with grey skeleton cards while the list loads. Opening a room renders its shell immediately and fetches its workspace directly, removing the previous serial room-detail request followed by the workspace request. Failed requests show an error and retry/sign-in action.

Messages already had optimistic text sends. They now show an explicit Sent label only after acknowledgement/reconciliation, with Sending and failed/retry states retained. A per-user in-memory outbox preserves in-flight and failed text sends while switching groups or room tools. It does not persist drafts across a full page reload. Existing client IDs keep retries idempotent. File uploads retain the existing uploading feedback.

The board draws locally before acknowledgement. Queued drawing actions survive switching room tools within the same page and retry with the same action key on reconnection. This queue is also in memory and does not survive a full reload. Strokes are committed individually, avoiding whole-board overwrites when members draw together. Remote in-progress previews are temporary, not saved drawings.

Room settings and video updates use Socket.IO invalidation signals followed by authenticated fetches. HTTP polling every 15 seconds provides reconciliation if an event is missed, and video polling slows in hidden tabs. Message polling keeps the existing socket/fallback behavior. Normal messages no longer refetch the entire workspace. Recording counts use a grouped query, and note lists preload replies/tasks to reduce repeated database queries.

Room writes reuse a CSRF token in memory for five minutes. An explicit server `csrf_error` refreshes the token and retries once; ordinary errors never trigger an automatic resubmission. This reduces extra round trips while retaining CSRF validation.

Both tools are loaded in separate JavaScript chunks when opened. The focused room layout hides the dashboard top bar and main sidebar, keeps a compact room-tools rail, and moves invites/group creation into Room details. A Rooms link returns to the normal dashboard layout. Mobile uses compact horizontal room navigation, with independently scrollable content. Skeleton animation and automatic note scrolling respect reduced-motion preferences.

## Changes to existing files

| File | Change |
| --- | --- |
| `backend/app/__init__.py` | Register the room-scoped video blueprint, board socket events, and workbench limits. |
| `backend/app/models/__init__.py` | Import the new mapped models so migrations discover them. |
| `backend/app/models/rooms.py` | Add the three board/video permission columns. |
| `backend/app/rooms/services.py` | Set preset defaults and include the new settings in workspace responses. |
| `backend/app/rooms/workspace_routes.py` | Validate and save the new admin settings. |
| `backend/app/messaging/events.py` | Add authenticated workspace subscriptions and room-settings invalidation. |
| `frontend/package.json`, `frontend/package-lock.json` | Add the supplied player's `react-youtube` dependency and its dependencies. |
| `frontend/src/app/router.jsx` | Remove blocking room loaders; keep dashboard authentication on entry without repeating it on every child navigation. |
| `frontend/src/pages/rooms/RoomPage.jsx` | Fetch after rendering, with skeleton and error/retry states. |
| `frontend/src/features/rooms/RoomDetail.jsx` | Use one initial workspace fetch and focused board/video/group navigation; refresh room settings through sockets and fallback polling. |
| `frontend/src/features/rooms/RoomSettings.jsx` | Add video-sharing and board controls. |
| `frontend/src/features/rooms/RoomWorkspace.module.css` | Fit the room to its available height and add compact desktop/mobile navigation. |
| `frontend/src/features/rooms/workspaceApi.js` | Reuse CSRF tokens and safely recover from a rejected token. |
| `frontend/src/layouts/dashboard/DashboardLayout.jsx`, `.module.css` | Focus actual room routes, preserving normal dashboard chrome on the list and New/Join pages. |
| `frontend/src/features/messaging/RoomMessaging.jsx` | Key the outbox by the authenticated user. |
| `frontend/src/features/messaging/hooks/useRoomMessages.js` | Keep sends across tool/group switches and remove redundant workspace refreshes. |
| `frontend/src/features/messaging/components/MessageItem.jsx` | Show Sent for confirmed outgoing messages. |
| `frontend/src/features/messaging/components/MessageList.jsx` | Replace initial loading text with message skeletons. |

New code is grouped under `features/whiteboard`, `features/video-workbench`, `app/whiteboard`, `app/video_workbench`, and their mapped models. Reusable skeletons and room error/socket helpers sit beside the existing components. Separate servers, archive `.env` files, node_modules, builds, and prototype migrations were not copied into Compose.

## Validation

- `python -m unittest discover -s tests -v` from `backend`: 26 tests, including seven new room-tools tests. Coverage includes preset defaults, migration backfill/reversal/model consistency, authentication/CSRF, author identity, cross-room isolation including note search, versions, note/reply/task persistence, live drawing, duplicate commit retries, author-only undo/redo, input validation, and permission changes on connected boards.
- `node --test tests/workspaceApi.test.js` from `frontend`: token reuse/renewal and no retry on ordinary authorization errors.
- `npm run build` and lint of changed frontend modules.
- Six React server-render smoke checks for the board, video library, workbench, note card, settings, and room-list skeleton. CSS and the external YouTube embed were stubbed for these checks; they do not verify layout or video playback.

Live browser layout/playback verification could not be completed because the preview server was not reachable from the available browser. The migration was tested with temporary SQLite databases, not the production TiDB database. The board currently caps a room at 5,000 saved drawing actions, matching the supplied component's limit. The current workbench uses YouTube links; it does not host video uploads or support other video providers.
