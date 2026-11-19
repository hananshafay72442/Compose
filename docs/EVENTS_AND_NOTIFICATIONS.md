# Events, accounts, and reminders

## Setup after pulling

In `backend`, activate the project's virtual environment, then run:

```sh
pip install -r requirements.txt
flask --app wsgi db upgrade
```

Migration `e95c2130d426` adds room events, personal reminder preferences, user settings, inbox notifications, browser subscriptions, and queued push deliveries. It also adds a user bio and a room event-creation permission. Existing rooms allow all members to create events; admins can change this in Room settings. Existing users and room memberships are preserved. No frontend dependencies were added.

Start the existing Flask and Vite servers normally. Events, Profile, and Settings are available from the dashboard sidebar; events are also a room tool. The dashboard's upcoming events use actual room data.

## Background reminders and browser alerts

Run a separate process using the same backend code, database, and environment configuration:

```sh
flask --app wsgi reminders-worker
```

It checks due reminders every 30 seconds. Alternatively, schedule `flask --app wsgi dispatch-reminders` once per minute using a scheduler. Do not run it only on page load: a background process is needed to create notices while everyone is offline. The web service's inbox request also catches up notices for the signed-in user while the event is still upcoming.

For browser push, generate a VAPID key pair once:

```sh
flask --app wsgi generate-push-keys
```

Store the returned `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` in your environment secrets, together with `VAPID_SUBJECT=mailto:<your real contact email>`. Use the same values on the web service and worker. Keep the private key out of Git. Keep this pair stable; rotating it requires browsers to subscribe again.

Serve the frontend and API on the existing common HTTPS origin; localhost works for development. The root-level `/notifications-sw.js` and `/notification-icon.svg` are included in the Vite build. Each user must choose **Enable in this browser** in Settings and grant browser permission. Compose never prompts just for visiting a page. Browser alerts are shown as unavailable if the VAPID settings are missing, while the in-app inbox still works.

The worker runs independently of the web Socket.IO process. Without a shared Socket.IO message queue, worker-originated invalidations do not cross processes; the frontend's 30-second visible-tab polling reconciles inbox data. Web Push goes directly through the browser's push provider and does not depend on Socket.IO. For multiple Socket.IO web workers, retain the existing requirement for a shared message queue.

These changes include worker commands and configuration documentation. They do not create a hosting worker, change production secrets, or run a production database migration.

## Behavior

- Every event belongs to a room. Members see their room's upcoming and past events. Event fields include title, details, date/time, duration, and location or meeting link.
- Creation follows the room's everyone/admins setting. Only an event's creator or a room owner/admin can edit or cancel it. Every request checks current room membership.
- All current room members get a one-hour Compose inbox notice, even if personal notifications are off. An event created within its last hour gets this notice at the next dispatch.
- Members with event notifications enabled also get their chosen personal reminder: 15 minutes, 30 minutes, one hour, two hours, one day, or one week. Settings provide the default, with a per-event override or no-extra-reminder choice. A one-hour personal choice uses the room notice to avoid a duplicate.
- Browser push requires both event notifications and browser alerts to be enabled. The title, room, and event time appear in the alert, using the user's display time zone. Clicking it opens Events. Notification settings do not grant browser permission automatically.
- Past reminder times from before an event was created or before a member joined do not create extra personal reminders. The room's hour notice catches up while an event is upcoming. Nothing is newly dispatched after the start time.
- Rescheduling increments the event version. Obsolete notices are hidden and old queued pushes are suppressed. Cancellation and leaving a room also remove access to its notices. Already-delivered operating-system alerts cannot be recalled.
- Browser delivery uses durable jobs, atomic claims, stable notification tags, bounded retries, and expired-subscription cleanup. Timing depends on the worker, push provider, device, and browser; it is not an exact-time delivery guarantee.
- The inbox tracks unread state and paginates older notices. Notification links resolve and highlight the selected event even if it is past or outside the current list page. Cancelled or inaccessible events show an unavailable message.
- Profile saves a display name and optional bio. Sign-in email is read-only. Signing out removes the current browser's subscription from the account; turning off browser alerts suppresses deliveries on all of the account's devices.

## Responsiveness and structure

Events, Profile, and Settings load in separate JavaScript chunks, with skeleton placeholders. Per-user in-memory event caches keep previous data visible while refreshing. Create/edit/cancel and per-event reminders update immediately, with rollback/error feedback on failure. Failed event saves restore the entered fields. Polling and socket invalidations reconcile lists; refreshes cannot overwrite an in-flight mutation. Profile updates immediately flow to the sidebar name. This cache and in-flight state do not survive a full reload.

API and CSRF handling is shared in `frontend/src/api.js`; the existing room API export remains compatible. New features stay grouped under `features/events`, `features/account`, `features/notifications`, and matching backend modules. Reminder scheduling is separate from request handling; authenticated pages are never cached by the notification service worker.

## Validation

- Backend: `python -m unittest discover -s tests -v` — 38 tests, including 12 event/account/reminder tests. Covers membership and creation permissions, CSRF, timezone validation/conversion, pagination and notification links to past events, profile/settings persistence, exact reminder boundaries, opt-out and one-hour deduplication, rescheduling/cancellation, migration backfill/reversal, private socket invalidations, usable key generation, subscription ownership, logout cleanup, push retries, and suppression after cancellation.
- Frontend: `node --test tests/*.test.js` — CSRF reuse/retry, timezone round trips, push destination validation, stable tags, client refresh, and notification click handling.
- Seven React DOM interaction checks with mocked HTTP/socket delivery: immediate skeleton, optimistic event save, failed draft restoration and retry/edit routes, optimistic read badge, shared profile updates, per-event pending reminders, and settings save without permission prompting. These checks used a temporary jsdom harness outside the repository.
- Production build and lint of changed frontend modules.

The migration was tested against temporary SQLite databases, not production TiDB. Browser layout and real operating-system push delivery were not verified in a live browser; the available preview was unreachable. Push transport tests use a mocked sender, so complete a real permission/subscription/delivery check after configuring the worker and VAPID environment.
