# Moellim integration

Compose connects to https://moellim.riphah.edu.pk using Moodle REST web services. Users can supply a Moodle mobile-service token or exchange their university credentials for a token. If token issuance is disabled, University Credentials can establish a web session for courses and pending work instead. Passwords are used only during HTTPS sign-in and are never saved. Tokens and session secrets are encrypted with Fernet before database storage and are excluded from API responses, logs and activity URLs.

## Server configuration

Set `MOODLE_URL` to the trusted university HTTPS origin. The default is Riphah Moellim. The browser cannot choose a different API host. Set `MOODLE_TOKEN_KEY` to a Fernet key generated with `python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"`. Keep this value in your secret manager across deployments and back it up securely. Replacing it requires connected users to reconnect. `MOODLE_SERVICE` defaults to `moodle_mobile_app` for credential exchanges.

Apply migrations with `flask --app wsgi db upgrade`. The Docker entrypoint starts `flask --app wsgi moellim-worker` as a supervised background process alongside the web server. The worker claims due accounts through database leases, checks every five minutes and recovers abandoned leases after 30 minutes. It can also run as a dedicated worker using the same image, database and secrets. Multiple workers use conditional database claims to avoid simultaneous syncs. The Sync now button queues work for the independent worker. Opening or returning to Moellim also sends a CSRF-protected POST to `/api/moellim/sync`, which checks only the signed-in user and performs a due sync using the same database lease. It does not force a fresh fetch within five minutes or bypass paused synchronization. The page renders existing imports while this request runs.

Render Free web services sleep on inactivity, stopping child processes. Reliable unattended five-minute checks require an always-on service or a separately hosted always-on worker. The integration does not circumvent the hosting plan's sleep policy.

## Moodle administrator requirements

Enable REST web services and authorize the user's service/token for these functions. Token availability depends on university policy.

- `core_webservice_get_site_info`
- `core_enrol_get_users_courses`
- `core_course_get_contents`
- `mod_assign_get_assignments`
- `mod_quiz_get_quizzes_by_courses`
- `mod_forum_get_course_forums`
- `mod_forum_get_forum_discussions`
- `core_calendar_get_calendar_events`

The sync imports accessible assignments, quizzes, news-forum announcements, course modules and calendar events from yesterday through the next year. Hidden or inaccessible activities follow Moodle permissions. Existing records are updated using stable source IDs. The first successful sync establishes a silent baseline. Later new records produce inbox notifications, with optional browser push. Disconnection removes credentials, imported activities and pending delivery jobs. Reconnecting a different Moodle user requires disconnection first.

## Notifications

Use Compose's existing device-notification setup to subscribe the browser. Configure `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, and `VAPID_SUBJECT` on the worker and web service. The worker stores individual delivery jobs, claims them before sending, retries transient failures up to five attempts, and uses stable notification tags to collapse retries. Push delivery requires supported browser/OS permission and an active push subscription. It continues with the site closed while the server worker is running. The browser's service worker opens the corresponding Compose activity.

## Verification

Automated tests mock Moodle responses to verify encrypted persistence, private APIs, baseline imports, duplicate prevention, updates, notification read state, push retries, account disconnection, paused syncs and worker leases. A real Moellim account is still required to verify the university's enabled API functions and permissions end to end.

## Connection troubleshooting

A site's public configuration can report `enablewebservices=1` and `enablemobilewebservice=0`. General web-service support alone does not enable the `moodle_mobile_app` service used by university-credential connections. Compose checks this setting before submitting credentials and reports the restriction directly. The university LMS administrator must enable the mobile service or authorize a separate service/token. A server-configured `MOODLE_SERVICE` can select an enabled custom service. Invalid credentials, expired tokens, disabled services and access restrictions have separate safe error messages.

## University web-session fallback

When token issuance is explicitly disabled or refused by Moodle service configuration, University Credentials uses the normal login form (including its logintoken) and the dashboard’s `core_course_get_enrolled_courses_by_timeline_classification` AJAX method. Invalid credentials and network failures do not trigger a second login attempt.

This fallback imports courses immediately on connection and synchronizes courses plus the dashboard pending-work timeline every five minutes through the existing worker. Pending assignment, quiz and other action-event due dates appear privately in the global Deadlines page and dashboard, with links back to Moellim. It reads `core_calendar_get_action_events_by_timesort` through authenticated AJAX, paginates with `lastid` (50 events per page), includes overdue work (`timesortfrom=0`) and looks up to one year ahead. Opening events are not treated as deadlines. Only after a complete successful fetch are previously imported pending events that disappeared removed; this does not assume submission or completion. Fetch errors preserve prior imports. Announcements and full course-content feeds still require authorized REST access. Course links are constructed on the trusted Moodle host.

Session cookies, sesskey and the account identifier are encrypted with `MOODLE_TOKEN_KEY` in the existing credential column. Passwords are never retained. Only same-origin HTTPS redirects are followed. Sessions can expire or be revoked by Moellim: the worker keeps imported courses, reports the failure, and the user must reconnect. No attempt is made to bypass CAPTCHA, MFA or university API permissions. Disconnecting removes the encrypted session and imports from Compose; it does not log the user out of their separate university browser session.
