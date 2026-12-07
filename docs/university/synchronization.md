# Synchronization and operations

## Deployment

Install `backend/requirements.txt`, then apply migrations with `flask --app wsgi db upgrade` from `backend`. Migration `e18b3c41f902` adds nullable connection metadata, a failure counter with default zero, and nullable date-only activity dates. Legacy connections remain readable and retain their encrypted tokens. The migration supports downgrade. The current combined history ends at merge revision `4d18f1bc7aa9`, which joins the university and room-meetings branches. Upgrades from either deployed revision preserve existing records. Existing `UNIVERSITY_SITES` entries also appear in the directory as administrator-configured campuses.

Keep the existing `MOODLE_TOKEN_KEY` stable and confidential. It is a Fernet key and now protects private calendar links and their cache validators as well as Moodle tokens and sessions. Preserve it in backups alongside the database. Rotating it requires a deliberate re-encryption process or student reconnection. No new service or provider OAuth configuration is required.

Run the existing `background-workers` or `moellim-worker` process. The University page can catch up eligible work after service sleep through the existing `/api/moellim/sync` endpoint. A student opening the page does not synchronize other users.

## Load limits

- University metadata is a versioned JSON file, parsed once per process. Search makes no database queries or university requests per keystroke. The directory endpoint has an ETag and a one-hour private browser cache. Only the University setup component requests it, on first search focus.
- The directory setup code and styles load as a separate lazy chunk. Results are indexed once on the client, filtered locally and rendered eight at a time after search is focused. The disconnected page does not poll account state. The connected page retains visible-only 45-second status checks.
- Existing indexed due-time selection and conditional database leases prevent overlapping sync jobs. A worker claims at most 20 eligible accounts per pass and releases its database transaction before university network reads.
- Moodle checks run about every five minutes. Calendar checks run about every fifteen minutes. Deterministic per-account jitter spreads retries. Manual sync cannot advance earlier than five minutes after the last successful check.
- Failed connections back off through 10, 20, 40 and 60 minutes. Success resets the counter. A failed/partial network fetch preserves the previous imported data.
- Feed conditional requests use encrypted ETag/Last-Modified metadata. A 304 response updates the connection timestamp without rewriting activity rows or emitting data-change notifications.
- New remote HTTPS reads have four process-wide network slots, 4-second connect and 10-second read timeouts, a 25-second streaming deadline and a 2 MB decoded-response cap. Direct Moodle syncs have a 75-second request-start budget, at most 100 courses, 40 submission checks, content for the first 20 courses, and two latest announcement pages for up to ten news forums. Core dates are fetched before the submission/extended-update passes. These optional passes stop starting requests near the budget, so a slow submission check does not discard already-fetched dates. The last in-flight request can finish after the request-start budget.
- The existing HTTP token budget limits connection attempts to a four-request burst with two requests replenished per minute. Page-open sync requests have a four-request burst/refill per minute. These budgets are per process and per authenticated user. There is no extra limiter table.

## Calendar behavior

Imports cover the last 30 days and next 366 days. Explicit timezones are respected. The selected timezone resolves floating times and converts a date-only event to the end of its local day, while retaining `dueDate` for date-only display.

UIDs identify ordinary events across changes to title or due date. Recurring events also retain their occurrence identity. The importer supports daily, weekly, monthly and yearly recurrence, exclusion dates and bounded exceptions through `icalendar` and `recurring-ical-events`. It rejects sub-day recurrence, very old recurring series, oversized feeds and recurrence sets that exceed its conservative 2,000-event expansion budget and 100 calendar-group limit. These failures ask for a shorter export range and retain existing data.

A complete successful calendar snapshot removes cancelled, missing or expired *personal calendar imports*. It does not infer submission. Existing room deadlines retain their current room-sharing behavior and may remain after a source feed entry is removed. Room administrators can remove these shared deadlines separately. Disconnecting removes personal imports and links while preserving existing room deadlines.

## Verification

Run the existing Moodle and university suites plus `test_university_calendar.py` with Python unittest. They cover legacy accounts, room sharing, explicit submission completion/reopening, conditional requests, stale/cancelled feeds, timezone handling, feed identity, URL/DNS restrictions, secret redaction, cached directory reads, and migration round-trips. Tests use provider fixtures, so they do not establish authenticated access at a campus.

The new University component has browser checks at 320, 360, 390, 768, 1024 and 1440 CSS pixels in both themes. Check live student sign-in, actual feed refreshes and Android/iOS behavior during campus acceptance. The implementation bounds work but has not been load-tested against a production-scale population or database.

