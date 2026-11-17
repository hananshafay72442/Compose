# Room groups and live messaging

Opening a room now shows its groups on the left and the selected conversation on the right. Each new room starts with General. The migration adds General to every existing room without deleting rooms, memberships, or users.

## Features

- Create groups, switch conversations, and rename groups as an admin.
- Persistent text messages with sender names, UTC timestamps, pagination, failed-send retries, and duplicate protection.
- Socket.IO subscriptions for live message, deletion, and permission updates; rejoin and refresh history after reconnecting.
- File uploads and private downloads using the ZIP's allowlist and 10 MB limit. PDF signatures, safe names, and cleanup on failed saves are retained.
- Members may delete their own messages. Owners/admins may delete any message. Deletion hides the message and prevents downloading its attachment; stored bytes are retained.
- Copy the existing room token/invite link.
- Responsive room layout and an initially collapsed main dashboard sidebar on narrow screens.

## Permissions

| Setting | Behaviour |
| --- | --- |
| Room messaging | All members, admins only, or paused for everyone including admins. |
| Group messaging | Inherit room permissions, all members, admins only, or paused. A group can only restrict the room's permissions further. |
| File sharing | Enable/disable uploads for everyone. Downloads of existing files remain available to room members. |
| Group creation | Admins can always create groups; optionally allow other room members. |
| Joining | Pause new memberships while retaining existing members' access. |
| Member role | Only the owner can appoint/demote admins. The owner's role cannot be changed. |
| Member messaging | Only the owner can allow/restrict an individual member from sending messages or uploading files. Reading remains available. |

All room members can see all groups in that room. Private group membership is not part of this increment.

## Every major change to existing repository files

| Existing file | Change |
| --- | --- |
| `backend/.env.example` | Added an optional private persistent upload-directory setting; no existing environment values changed. |
| `backend/app/extensions.py` | Added the shared Flask-SocketIO extension with standard threads and existing Flask session integration. |
| `backend/app/__init__.py` | Initializes Socket.IO, registers the messaging blueprint, and registers socket events. |
| `backend/app/models/__init__.py` | Registers the new group, message, and attachment models for SQLAlchemy/Alembic discovery. |
| `backend/app/models/rooms.py` | Added room messaging/upload/group-creation/join settings; member role and messaging permission; the `RoomGroup` mapped model. Existing columns retained. |
| `backend/app/rooms/__init__.py` | Loads the new room workspace/settings/group/member routes. |
| `backend/app/rooms/routes.py` | Adds the joining-enabled check to the existing join endpoint. Existing members can still use their room when joining is paused. |
| `backend/app/rooms/services.py` | Creates General in the same transaction as a new room. Adds optional workspace metadata (IDs, role, permissions). Existing room-list/create/join response shapes remain compatible. |
| `backend/requirements.txt` | Adds `Flask-SocketIO==5.7.2` and saves the requirements file as UTF-8. Existing package requirements are retained. |
| `backend/wsgi.py` | Starts local development with `socketio.run(app)` rather than `app.run()`. The existing WSGI `app` remains available. |
| `frontend/package.json` | Adds `socket.io-client`. |
| `frontend/package-lock.json` | Locks Socket.IO's dependencies; existing dependency versions are retained. `debug` and `ms` become shared runtime dependencies. |
| `frontend/vite.config.js` | Adds the `/socket.io` HTTP/WebSocket proxy to Flask; keeps the existing `/api` proxy. |
| `frontend/src/features/rooms/RoomDetail.jsx` | Replaces the invite-only room detail with the group sidebar, active conversation, group creation, room settings, and invite controls. Keeps the existing room route and loader. |
| `frontend/src/layouts/dashboard/DashboardLayout.jsx` | Starts the main sidebar collapsed at widths below 761 px so the room workspace has space on phones. Desktop behaviour remains the same. |
| `frontend/src/layouts/dashboard/DashboardLayout.module.css` | Adds smaller main-content padding below 761 px. |

Authentication forms, user model, room list, new/join forms, router, branding, and unrelated pages were not changed.

## New files and structure

- `backend/app/models/messaging.py`: SQLAlchemy `Mapped`/`mapped_column` message and attachment models with foreign keys, indexes, and retry uniqueness.
- `backend/app/rooms/permissions.py`: shared membership, admin, group, and send-permission checks.
- `backend/app/rooms/workspace_routes.py`: workspace data, group creation/settings, room settings, and owner-managed member controls.
- `backend/app/messaging/__init__.py`: messaging blueprint.
- `backend/app/messaging/services.py`: message validation, queries, and duplicate-safe persistence.
- `backend/app/messaging/routes.py`: history, sending, deletion, uploads, and private downloads.
- `backend/app/messaging/events.py`: authenticated Socket.IO connect/join/leave and live change notifications.
- `backend/app/messaging/file_rules.py`: the ZIP's upload rules, adapted to the app's paths and group IDs.
- `backend/migrations/versions/c73a9218f214_add_room_groups_and_messaging.py`: additive schema migration, existing-room General backfill, and downgrade.
- `backend/tests/test_messaging.py`: 13 messaging/permission/migration/Socket.IO tests.
- `frontend/src/features/rooms/RoomSettings.jsx`: room/group permissions and member controls.
- `frontend/src/features/rooms/RoomWorkspace.module.css`: room workspace and settings styles.
- `frontend/src/features/rooms/workspaceApi.js`: HTTP requests using the existing session/CSRF mechanism.
- `frontend/src/features/messaging/RoomMessaging.jsx`: selected-group chat container.
- `frontend/src/features/messaging/hooks/useRoomMessages.js`: live subscription, history, retries, pagination, reconnection, and fallback refresh.
- `frontend/src/features/messaging/services/messagingApi.js`: message/file HTTP requests.
- `frontend/src/features/messaging/components/MessageInput.jsx`, `MessageList.jsx`, `MessageItem.jsx`, `FileUploadButton.jsx`: adapted ZIP components.
- `frontend/src/features/messaging/index.js`, `messaging.css`: messaging export and violet styles matching Compose.
- This document.

## Changes from the ZIP

The ZIP was a standalone integration component, so its paths and interfaces needed adaptation:

1. Used the repo's `app/messaging`, `app/models`, and `src/features/messaging` structure instead of `server/app/modules` and `client/src`.
2. Converted legacy `db.Column` models to the repository's typed `Mapped`/`mapped_column` style and added real user/room/group foreign keys.
3. Added groups and room/member/group permissions; the ZIP only addressed a single conversation per room.
4. Connected authentication to the existing Flask session and fetched CSRF tokens through the existing auth endpoint. Neither CSRF nor same-origin checks are disabled.
5. Installed/configured both Socket.IO ends. Live sockets carry `msg:changed` with room/group IDs; the client immediately retrieves the updated content using its authenticated HTTP session. Text sends, uploads, deletions, and downloads use CSRF-protected HTTP. This keeps current session/membership checks on every content operation, including after logout or revoked membership. It is a change from the ZIP's `msg:send`/`msg:delete` transport.
6. Socket.IO clients subscribe separately to each room/group. Switching groups closes the previous chat subscription. Reconnecting rejoins and refreshes the timeline. Background reconciliation runs every 15 seconds; failed live connections fall back to 3-second refreshes.
7. Added earlier-history pagination, sender names, retry reconciliation, and scroll-position handling.
8. Adapted the original chat styles to Compose's light violet palette and integrated room settings.

## Run locally

From `backend`, with your existing virtual environment and `.env`:

```sh
python -m pip install -r requirements.txt
python -m flask --app wsgi db upgrade
python wsgi.py
```

The database upgrade is required before starting the updated app. It was tested on temporary databases; the production database was not accessed or changed.

From `frontend` in a second terminal:

```sh
npm ci
npm run dev
```

Use the Vite URL so `/api` and `/socket.io` share the browser's origin. Your existing local HTTP session-cookie override still applies.

## Deployment notes

Serve `/api` and `/socket.io` through the same public origin and allow WebSocket upgrades. A Linux Gunicorn example is `gunicorn --workers 1 --threads 100 --bind 0.0.0.0:10000 wsgi:app` after installing Gunicorn in the deployment environment. This implementation targets a single application worker; horizontal scaling needs a shared Socket.IO message queue and shared attachment storage.

Messages and attachment metadata are stored in your database. File bytes default to `backend/instance/uploads`, which is private and already ignored by Git. For durable deployed attachments, set `FLASK_MESSAGING_UPLOAD_DIR` to a mounted persistent directory. An ephemeral host filesystem loses uploaded files on restarts/redeployments. Use persistent storage before relying on deployed file sharing.

## Validation

- All 19 backend tests pass, including the 6 existing room tests unchanged.
- The new tests cover persistence, retry IDs, sender names, CSRF, session/membership checks, owner/admin/member rules, room/group restrictions, group/room isolation, joining controls, private files, file validation/limits, deletion, pagination, Socket.IO authorization/subscriptions, and existing-room migration backfill.
- Existing migration/model comparison and downgrade/upgrade tests pass.
- Frontend production build and scoped ESLint checks pass.
- Two real authenticated Socket.IO clients connected using WebSocket transport through the Vite proxy and received a saved message update in 41 ms in the local integration check.
- Visual browser testing could not be completed: this execution environment blocked Chromium startup. No production deployment or live database migration was performed.
