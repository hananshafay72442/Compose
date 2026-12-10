# Deployment

The current production origin is https://createcompose.com on Railway. Deploy the root Dockerfile from the repository. The same image can run on other Docker hosts; do not carry Render-only assumptions into Railway settings.

## Configuration

Set a stable `SECRET_KEY`, database credentials, TLS CA configuration as needed, and `PUBLIC_APP_URL=https://createcompose.com`. Keep OAuth redirect URLs aligned with the origin. Set `FLASK_SESSION_COOKIE_SECURE=true` on HTTPS deployments; HttpOnly and SameSite=Lax are retained. Local HTTP development should leave secure-only cookies disabled.

The container runs `flask --app wsgi db upgrade` before serving requests. `/api/health` checks database connectivity, migration revision and required university columns; it returns 503 for an outdated database and does not apply migrations. Configure the platform's health check to this path.

### Local startup after pulling changes

From `backend`, with your virtual environment active and existing database configuration loaded:

```sh
python -m pip install -r requirements.txt
flask --app wsgi db upgrade
flask --app wsgi check-db
flask --app wsgi run
```

Alternatively, `flask --app wsgi start-dev` applies pending migrations, checks readiness, and starts the local Socket.IO server in that order. It stops if migration or readiness fails. This is an explicit development command; production continues to use the container startup flow.

Pulling a branch does not migrate an existing database. MySQL error 1054 for `moodle_activities.due_date` means the university migration `e18b3c41f902` has not been applied. That migration also adds `moodle_connections.details_json` and `sync_failures`. Stop the old server, run `flask --app wsgi db upgrade` against the same configured database, then restart it. The upgrade retains existing accounts, connections, encrypted tokens and imported activities. Do not delete the database or use `db stamp` as a substitute for applying migrations.

New chat attachments and Resource Library file contents are stored in database chunks, so a Railway volume is not required for new uploads. Temporary download files may still use local disk. Migration `aa41c9e7d230` adds chat storage without deleting existing attachment metadata. Legacy filesystem files are read through a fallback if present; files already lost from old containers require restoration from an independent copy. Downgrading exports stored chat bytes to the legacy upload directory before dropping the chunk table and aborts if an export fails. Back up that directory first on an ephemeral host; database-backed durability ends after downgrade.

Background reminder and university jobs start with the combined service by default. Set `RUN_BACKGROUND_WORKERS=false` only when replacement workers are actually deployed. Keep stable encryption, session, VAPID and collaboration secrets.

### Room meetings

Room meetings use Socket.IO for signaling and peer-to-peer WebRTC for media. Calls support up to eight participants. Keep one Flask worker so active participants, chat and the meeting whiteboard share the same process. The Docker entrypoint defaults to 48 web threads to leave capacity for HTTP requests while WebSockets are open. Override this with `COMPOSE_WEB_THREADS` for the deployment's measured capacity.

Meeting media requires HTTPS outside local development. TURN relays media when participants cannot connect directly. Configure at least one of these relay options for production meetings.

- **Metered Open Relay.** In Metered, create a TURN credential and copy its API key. Set `MEETING_METERED_TURN_DOMAIN` to the app hostname, such as `createcompose.metered.live`, and `MEETING_METERED_TURN_API_KEY` to the credential's API key. Compose fetches the relay URLs and browser credentials server-side when a member joins. [Metered TURN credential setup](https://www.metered.ca/docs/turn-server-service/creating-turn-credentials/)
- **Cloudflare Realtime TURN.** Create a TURN key in the Cloudflare dashboard under Realtime → TURN Server. Set `MEETING_CLOUDFLARE_TURN_KEY_ID` and `MEETING_CLOUDFLARE_TURN_KEY_SECRET` on the Compose service. Compose requests temporary relay credentials when a room member joins, including the TURN-over-TLS endpoint on port 443. [Cloudflare TURN key setup](https://developers.cloudflare.com/realtime/turn/generate-credentials/#create-a-turn-key)
- **A TURN server with REST authentication.** Set `MEETING_TURN_URLS` to a space-separated list of TURN endpoints and `MEETING_TURN_SECRET` to the shared authentication secret. Compose signs expiring credentials locally.

Configure one managed provider at a time. When Metered settings are present, Compose selects Metered. `MEETING_STUN_URL` overrides the default STUN endpoint.

An active meeting expires after eight hours. Its chat and meeting whiteboard are kept in memory and cleared when the meeting ends or the Flask process restarts. Edits to the room whiteboard, Visual Board and Tasks use their usual room storage.

### Support email

After verifying the sending domain in Resend, set `RESEND_API_KEY` (a sending-only secret) and `RESEND_FROM_EMAIL=support@createcompose.com` on the Railway application service. Feedback notifications use Resend when the key is configured, retaining the existing support recipient and the signed-in account as Reply-To. Failed sends remain queued for retry; no Gmail fallback is attempted after a Resend failure to avoid duplicate notifications. Removing the Resend key restores the previous Gmail support delivery path. This setup creates no inbound mailbox. Configure `RESEND_AUTH_FROM_EMAIL` separately for [account verification and password reset](security-and-recovery.md#account-email-via-resend).

For bot checks on public account forms, see [Cloudflare Turnstile](security-and-recovery.md#cloudflare-turnstile).

### Support administration

The `/admin` portal uses a server-side `SUPPORT_ADMIN_EMAILS` comma-separated allowlist (default `trilogicode@gmail.com`); each account must have a verified email address. A room administrator is not a platform administrator. Set an empty value to disable admin access or override the list in Railway to grant/revoke access. Protect the allowlisted account with MFA at its identity provider. The support activity migration stores messages and status changes; back up the database before rollout. Administrator replies are queued for Resend email; members can also reply and reopen in Compose. Gmail replies are not synchronized into Compose. Status changes are explicit, not inferred from email delivery.

## Release and rollback

1. Run the [regression checks](../testing/README.md).
2. Confirm a restorable database backup and review pending migrations.
3. Deploy, observe terminal deployment success, then check health, sign-in, room access and a test upload/download.
4. Check a session cookie for Secure, HttpOnly and SameSite=Lax.
5. Monitor errors, database connections and resource use.

Roll back application code only after checking schema compatibility. Do not blindly downgrade data-bearing migrations. No backup restoration or provider delivery is considered verified merely because a build succeeds.
