# Rooms integration

The Rooms page is at /dashboard/rooms. New and Join sit at the top; the cards below come from the signed-in user's database memberships. Dashboard New/Join buttons open the same forms.

## What came from the archive

- The create-room form: name (60 characters), optional description (200 characters), University/Project purpose, validation, and submitting/error states.
- The room detail content: name, purpose, description, six-digit token, invite link, copy action, and member count.
- The /api/room create and detail response fields.

The archive's separate Flask app used an in-memory dictionary. Its member count was always 1; it had no join operation or membership list. Although its README and components referenced Room.css, that file was absent from the supplied RAR.

## Everything added beyond the archive

| Addition | Purpose |
| --- | --- |
| Persistent rooms table | Stores name, description, purpose, unique token, creator, and creation time. |
| Persistent room_members table | Links users to rooms, records join time, and prevents duplicate membership through a composite primary key. |
| Database migration | Adds both tables after the existing users migration, with foreign keys and indexes. |
| Authenticated room APIs | Uses the existing session user, rejects signed-out users, protects mutations with the existing CSRF setup, and disables response caching. |
| User-specific room list | GET /api/room returns only rooms the user created or joined, with real counts and an owner/member flag. |
| Join operation and form | POST /api/room/join accepts a six-digit token; repeated joins do not add another membership. The creator automatically joins their new room. |
| Member-only details | GET /api/room/:token requires membership. Opening a detail URL does not silently join a room. |
| Invite flow | Shared links open /dashboard/rooms/join?token=123456 with the token filled in; the user explicitly presses Join. |
| Login/register return path | An invite survives signing in, or registering and then signing in, and returns to the join page. |
| Rooms listing UI | New/Join actions, room cards, empty state, owner/member label, and counts. Reuses the existing room icon and empty-state illustration. |
| Scoped styling | CSS Modules for the missing archive stylesheet, forms, details, and list; light violet styling, focus states, responsive room layouts, and reduced-motion support. |
| Loading and error handling | Router loaders fetch the list/details, cancel abandoned requests, and show a room error/retry view. Forms show server/network errors and disable submission while busy. |
| Token collision handling | Uses secure random generation, a database uniqueness constraint, and bounded retries. |
| Copy fallback | Invite link is selectable if automatic clipboard copying is unavailable. |
| Regression tests | Checks persistence, list isolation, joining, counts, authentication, CSRF, validation, token collisions, and migration upgrade/downgrade/schema agreement. |
| This document | Records setup, API routes, scope, files, and validation. |

The only added response field is isOwner. The archive's existing token, roomName, description, preset, and memberCount fields remain.

## Structure and exact file changes

New files:

- backend/app/models/rooms.py — typed SQLAlchemy Room and RoomMember models.
- backend/app/rooms/__init__.py — feature blueprint.
- backend/app/rooms/forms.py — request validation.
- backend/app/rooms/routes.py — authenticated HTTP endpoints.
- backend/app/rooms/services.py — database operations and response data.
- backend/migrations/versions/b42d8910a731_create_rooms_and_members.py — migration.
- backend/tests/test_rooms.py — six backend integration tests.
- frontend/src/features/rooms/RoomCreate.jsx — adapted archive create form.
- frontend/src/features/rooms/RoomDetail.jsx — adapted archive detail view, loaded by the router.
- frontend/src/features/rooms/RoomJoin.jsx — join form.
- frontend/src/features/rooms/RoomError.jsx — load failure/retry view.
- frontend/src/features/rooms/roomApi.js — adapted archive API helpers plus list/join and CSRF.
- frontend/src/features/rooms/Room.module.css — shared form/detail styles.
- docs/rooms-integration.md — this document.

Existing files changed:

- backend/app/__init__.py — imports models and registers the rooms blueprint.
- backend/app/models/__init__.py — exports the two room models.
- frontend/src/app/router.jsx — adds room routes/loaders, imports the previously missing redirect helper, removes the duplicate children property, and preserves login return URLs.
- frontend/src/pages/rooms/RoomPage.jsx — replaces the placeholder with the room list.
- frontend/src/pages/rooms/RoomPage.module.css — styles that list.
- frontend/src/pages/dashboard/DashboardPage.jsx — turns the existing New/Join buttons into links.
- frontend/src/pages/dashboard/DashboardPage.module.css — applies the existing action styles/focus treatment to links.
- frontend/src/pages/login/LoginPage.jsx — returns to the internal dashboard URL after login and forwards it to registration.
- frontend/src/pages/register/RegisterPage.jsx — carries that return URL back to login after registration.

No package, lockfile, database configuration, existing user model, or global style changes are required. The standalone archive backend is replaced by the existing app's blueprint/model/form/service structure.

## Apply the tables

The live database migration was not run here: this workspace has no Compose .env or live database credentials. On your configured backend environment, pull the commit and run:

    cd backend
    python -m flask --app wsgi:app db upgrade

Do not generate another migration or call db.create_all(); the migration is included.

Run the existing Flask and Vite development servers normally. The existing Vite /api proxy already points to the backend.

## API routes

| Method | Path | Result |
| --- | --- | --- |
| GET | /api/room | { rooms: [...] } for the current user |
| POST | /api/room | Creates a room and its creator membership; returns 201 |
| POST | /api/room/join | Joins using { token: "123456" }; returns the room |
| GET | /api/room/:token | Returns details for a member |

POST requests require the existing X-CSRFToken header. The frontend fetches it from /api/auth/csrf before each submission.

The token is a shared invitation: any signed-in user with it can join. This increment has no edit/delete/leave, approval flow, token rotation, realtime updates, or collaboration tools inside a room. Purpose is stored as metadata; it does not yet enable different modules.

## Validation

- Six backend integration tests pass against a temporary SQLite database with the actual Alembic migrations and CSRF enabled.
- Migration-generated schema matches SQLAlchemy metadata; downgrade retains users and upgrade recreates the room tables.
- Frontend production build passes.
- ESLint passes for every changed JavaScript/JSX file.
- Full-repo ESLint still reports the three existing unused imports in Topbar.jsx, Footer.jsx, and SettingsPage.jsx.
- Live MySQL/TiDB execution and interactive browser checks were not verified here. The local browser could not start because the execution environment denies its socket operations.

To rerun backend tests:

    cd backend
    python -m unittest discover -s tests -v

To build the frontend:

    cd frontend
    npm run build
