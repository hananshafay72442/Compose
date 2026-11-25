# Moellim integration

Compose connects to https://moellim.riphah.edu.pk using Moodle REST web services. Users can supply a Moodle mobile-service token or exchange their university credentials for a token. Passwords are used only for the HTTPS token exchange. Responses, logs and activity URLs exclude tokens. Tokens are encrypted with Fernet before database storage.

## Server configuration

Set `MOODLE_URL` to the trusted university HTTPS origin. The default is Riphah Moellim. The browser cannot choose a different API host. Set `MOODLE_TOKEN_KEY` to a Fernet key generated with `python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"`. Keep this value in your secret manager across deployments and back it up securely. Replacing it requires connected users to reconnect. `MOODLE_SERVICE` defaults to `moodle_mobile_app` for credential exchanges.

Apply migrations with `flask --app wsgi db upgrade`. The Docker entrypoint starts `flask --app wsgi moellim-worker` as a supervised background process alongside the web server. The worker claims due accounts through database leases, checks every five minutes and recovers abandoned leases after 30 minutes. It can also run as a dedicated worker using the same image, database and secrets. Multiple workers use conditional database claims to avoid simultaneous syncs. Sync-now queues work instead of running Moodle requests inside the page request.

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
