# Architecture

Compose combines a React/Vite frontend, Flask API, SQLAlchemy models and Alembic migrations, a MySQL-compatible database, Flask-Socket.IO, and a Node/Hocuspocus document service.

| Location | Responsibility |
| --- | --- |
| `frontend/src/app`, `layouts`, `pages` | Routing, application shell and pages |
| `frontend/src/features` | Feature UI, API calls and local interaction state |
| `backend/app/auth`, `account` | Authentication, profile and preferences |
| `backend/app/rooms`, `messaging` | Membership, permissions, moderation, resources and conversations |
| `backend/app/models` | Shared database models |
| `backend/migrations` | Versioned schema changes |
| `collaboration` | Gateway, Yjs/Hocuspocus server and browser bundle |
| `backend/tests`, `frontend/tests` | Automated regression checks |

The Docker entry point runs migrations, one Gunicorn worker with eight threads, the collaboration processes, and background jobs unless configured otherwise. Socket events mostly invalidate client data; HTTP APIs still authorize reads and writes.

Documents use Yjs character-level collaboration and short-lived authenticated tickets. Do not horizontally replicate Socket.IO or Hocuspocus without shared coordination and testing.

Room permissions are enforced server-side. Archived rooms are read-only for normal edits; administrators and owners have distinct controls. Database dates generally use UTC; user and room timezones control presentation and relevant activity/reminder calculations.

Resource Library files and new chat attachments use bounded database chunks. Downloads spool larger content to temporary disk for delivery; temporary spools are not the durable source. Database backups therefore need to include file-content tables.
