# Architecture

Compose uses React and Vite in the browser, Flask and SQLAlchemy for the API, and a MySQL-compatible database with Alembic migrations. Production uses TiDB. A Node gateway routes traffic to Flask and the document collaboration service.

| Location | Responsibility |
| --- | --- |
| [Frontend](../frontend/src) | Routes, application shell, pages and feature UI |
| [Flask application](../backend/app) | Accounts, rooms, permissions, API routes, integrations and workers |
| [Models](../backend/app/models) and [migrations](../backend/migrations) | Database schema and versioned upgrades |
| [Collaboration service](../collaboration) | Gateway, Yjs/Hocuspocus server and browser bundle |
| [Backend tests](../backend/tests) and [frontend tests](../frontend/tests) | Automated regression checks |

## Live updates

Socket.IO handles room update signals and meeting signaling. After many room events, the browser fetches fresh data through authorized HTTP APIs. Meetings use WebRTC for media. Shared documents use Yjs updates, short-lived authorization tickets and a persistence bridge back to Flask.

The [container entrypoint](../collaboration/start.sh) runs migrations, then starts one Gunicorn worker with 48 threads by default, the collaboration services and background jobs. The current live connection and meeting state depends on a single web worker. Scaling to multiple workers or replicas requires coordination and a new round of testing.

## Data and access

Room roles, membership and capabilities are checked on the server. Archived rooms are read-only for normal edits. Timestamps are generally stored in UTC. User or room timezones control display and relevant activity or reminder calculations.

Resource Library files and new chat attachments use bounded database chunks. Large downloads can spool to temporary disk during delivery. Include file-content tables when backing up the database. Meeting-only chat and whiteboards stay in memory.

[Deployment](operations/deployment.md) · [Testing](testing/README.md)
