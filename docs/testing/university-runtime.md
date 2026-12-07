# University database upgrade verification

Verified on 7 December 2026 with Python 3.12, the pinned backend requirements, PyMySQL and an isolated MariaDB 11.8.9 server. MariaDB exercises the MySQL dialect and wire protocol; this is not a claim of testing the user's Windows MySQL instance or every MySQL version.

## Reproduced failure

An existing database at revision `3c71e9b04a62` was populated with a user, encrypted university connection and notified activity. Real authenticated HTTP requests to `/api/moellim` and `/api/moellim/notifications` reproduced error 1054 for the missing `moodle_activities.due_date` column. The readiness endpoint returned 503 and `flask --app wsgi check-db` exited with an actionable migration instruction.

## Verified recovery

`flask --app wsgi start-dev` applied migration `e18b3c41f902` before opening the HTTP server. Health and `check-db` passed. Authenticated requests returned 200 for:

- `/api/moellim`
- `/api/moellim/notifications`
- `/api/moellim/directory`
- `/api/account`
- `/api/notifications`

The existing notification title and unread count remained available. The encrypted connection token remained byte-for-byte identical, `sync_failures` defaulted to zero, and the existing activity's new `due_date` was null. Running `db upgrade` again preserved these records. The migrated app also passed health and authenticated university notification requests under a real Gunicorn worker.

The 122 existing university/calendar checks and five database-readiness regression checks passed. The new checks cover an outdated schema, upgrade recovery with existing records, an incorrectly stamped schema, migration-before-serving order, and refusal to serve after a failed migration.

## Local recovery

Stop the old server. In the activated backend virtual environment, use the same database configuration as the app:

```sh
flask --app wsgi db upgrade
flask --app wsgi check-db
flask --app wsgi run
```

For subsequent local starts, `flask --app wsgi start-dev` combines migration, readiness verification and serving. Database and campus network access were not available on the user's computer, and live university sign-in, remote feed delivery and production load were outside this check.
