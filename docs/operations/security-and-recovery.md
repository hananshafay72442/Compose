# Security and recovery

## Existing protections

Session authentication, CSRF on writes, server-side room/group authorization, session-version checks, private API cache controls and basic browser security headers protect the application. Authentication and expensive endpoints have bounded per-process budgets. These budgets do not provide distributed rate limiting or complete denial-of-service protection.

HTTPS deployments need secure cookies; the production default recognizes Railway, Render and HTTPS PUBLIC_APP_URL, with explicit Flask environment configuration available. Keep production debugging disabled. Never log passwords, tokens, session cookies or complete private payloads.

Chat and library uploads check supported formats and sizes and download as attachments. Content validation is not malware scanning, and legacy OLE Office files can contain active content. Do not promise that every accepted document is safe to open.

## Durable data and backups

New chat attachments and library files live in database chunk tables. Documents, rooms, messages and integrations also depend on the database. Keep regular provider-supported backups and validate restoration into an isolated database. This repository cannot establish whether the current TiDB account has a working restore policy.

Preserve encryption/session secrets separately in approved secret storage. Restoring database rows without the appropriate encryption key can leave university credentials unreadable. Never restore a backup over production as a test.

## Incident checklist

- Check deployment state and `/api/health`, then bounded error logs.
- Identify whether the fault affects database access, authorization, storage, workers or external providers.
- Preserve relevant timestamps and sanitized diagnostics.
- Restore only from a verified backup or roll back compatible code.
- Recheck login, private-room isolation, file downloads and notification preferences.
- Verify backup restoration, real push/email delivery and mobile/browser behavior separately; passing mocked tests is not sufficient.

## Public information and feedback

Privacy, terms, cookie choices, accessibility and feedback pages are available without sign-in. Feedback submission requires an account and uses private support tickets; operators review them with `flask support-tickets`. New categories include privacy, security and accessibility. Do not promise automatic email replies. Submission budgets are per process, not distributed.

Optional Google Tag Manager loading is gated by a versioned browser preference. Audit the actual container before changing tags; the analytics choice does not authorize advertising. Videos require a click before the YouTube player loads. See [video review backlog](video-review-backlog.md) for remaining checks and policy-owner details still needed.

## Forgotten passwords

Login links to `/forgot-password`; reset email opens `/reset-password#token=...`. Both POST endpoints require CSRF and enforce body/rate limits. The request route queues the same short-lived record for all valid addresses without looking up accounts or contacting Gmail. The combined `background-workers` command now runs an independent recovery loop every ten seconds. It resolves accounts and emails only existing password accounts through the existing Gmail sender. Google/GitHub-only users continue with their provider.

Reset tokens contain 256 bits of randomness, are stored only as SHA-256 digests and expire 30 minutes after the request. A new request after the one-minute cooldown invalidates the previous token. Consumption and password/version updates are conditional and transactional. A password change or successful reset invalidates prior reset links. Successful resets clear the current session, increment the account session version and disconnect existing sockets; users sign in again normally. Tokens are kept in the URL fragment, removed from visible history on page load, and analytics is blocked on recovery routes.

Recovery records expire and are cleaned by the recovery loop; account deletion removes them. Delivery is claimed before sending to avoid duplicate sends across workers. A crash after claiming or a mail failure requires requesting another link after the cooldown; the system does not guarantee exactly-once email delivery. Do not log tokens or reset URLs. Tests mock Gmail, so a live mailbox receipt remains a separate release check.

Recovery pages use `Referrer-Policy: same-origin`: same-origin HTTPS POSTs retain the Referer required by Flask-WTF, while external destinations receive no referrer. Do not use `no-referrer` for these pages unless the framework's strict HTTPS CSRF design is deliberately replaced. Authentication submissions retry exactly once after an explicit `csrf_error` with a fresh token; ordinary validation failures and uncertain network outcomes are not automatically resubmitted.

## Verified identity and account setup

Email links open `/verify-email`. The first Google sign-in from either Login or Register stores a signed, 30-minute identity proof in the session and opens `/complete-account`. `/api/auth/registration/context` displays the verified address without consuming its proof. Account creation requires a name, explicit Terms acceptance and Privacy acknowledgement. Email registration also requires a 15–128-character password and matching confirmation. The server uses the email and Google subject from the verified proof. A new Google account starts a Compose session once the form is complete. Email signup continues to the login page.

New accounts record the actual consent timestamps and policy version `2026-12-01`. The migration adds nullable columns so existing users are not assigned invented consent history. Room/deadline notifications are an optional signup choice and default off for new accounts. Browser push and analytics remain separate opt-ins. Public signup requires verification even if all Gmail settings are missing; only isolated testing fixtures and the explicit synthetic load-test mode retain their test paths.

Returning Google users sign in directly. They can optionally add a password in Settings to also sign in with email and password. Adding it requires a sign-in within ten minutes. Older sessions can reauthenticate with the same linked Google identity through `/api/auth/google/reauth` and return to Settings. The operation validates the password and confirmation, sets the first password, increments the session version and disconnects old sockets.

## Gmail sender authorization failures

The production logs on 1 December 2026 showed Google's token endpoint rejecting the sender refresh with HTTP 400. The historical log did not include a provider error code, so it does not establish whether the grant expired, was revoked, or used mismatched client credentials. The sender now logs only allowlisted OAuth error codes such as `invalid_grant` and `invalid_client`; it never logs provider descriptions, tokens or full payloads. Failed delivery removes the unusable verification token and returns an actionable error without creating an account. New users can complete signup through Google while the operator reconnects email delivery.

The sending account owner must renew authorization when the grant is no longer usable. Use [Google OAuth Playground](https://developers.google.com/oauthplayground/) with **Use your own OAuth credentials**, the same client ID/secret as Railway's `GMAIL_CLIENT_ID` and `GMAIL_CLIENT_SECRET`, offline access and only `https://www.googleapis.com/auth/gmail.send`. The sender OAuth client must allow `https://developers.google.com/oauthplayground` as a redirect URI. Authorize the configured sending Gmail account, exchange the code and replace `GMAIL_REFRESH_TOKEN` in Railway. Do not share the token, authorization code or client secret in chat, screenshots or commits. Changing provider credentials is an owner operation; application code cannot renew a revoked grant by itself.

[Google documents](https://developers.google.com/identity/protocols/oauth2#expiration) several reasons refresh tokens stop working, including password changes affecting Gmail scopes and revoked grants. External apps in Testing can receive seven-day refresh tokens when requesting Gmail scopes. Check the sender app's audience/publishing configuration before issuing a replacement; do not assume this was the actual cause without the provider error. A successful build or mocked mail test does not establish live email receipt. Confirm with an owner-requested verification email after updating the sender credentials.

## Phase 3 — isolated restore verification

After restoring a provider backup into a separate database, use a read-only account and set `COMPOSE_RESTORE_DATABASE_URL` securely in the local environment. From the backend directory, run:

```sh
python tools/verify_restored_database.py --isolated-copy
```

The verifier uses SELECT queries only and reports counts, missing schema tables, missing or invalid file chunks, cross-room file references, orphaned documents/checkpoints, and invalid Yjs state sizes. Missing legacy attachment chunks must be investigated against the legacy file store; a report is not evidence that those historical files can be recovered. Exit 0 means these consistency checks passed, not that the backup is complete or all documents render. Compare counts with a pre-backup inventory and open sampled files and documents using an isolated app instance. Never expose recovered credentials or run jobs that could deliver real notifications from a restored copy.

The regression suite makes an isolated SQLite backup of actual test-room data, verifies document and uploaded file persistence, and detects deliberately removed chunks. It does not establish TiDB backup availability or production restore success. GitHub delivery now captures its authenticated configuration before provider calls and rechecks it, room state, membership and linked identity in a fresh transaction before recording credit. Collaboration authorization rejects malformed or out-of-range identity claims. Production backup configuration remains an operator responsibility.

## Resend account email migration (7 December 2026)

This supersedes the Gmail-specific account verification and recovery instructions above. Verification and password reset now use the existing Resend API key exclusively, with `RESEND_AUTH_FROM_EMAIL=accounts@createcompose.com` (production default). Support retains `RESEND_FROM_EMAIL=support@createcompose.com`; Google sign-in is independent. The verified root domain allows both senders without provisioning mailboxes. Keep domain click and open tracking disabled for sensitive authentication links, which must retain their URL fragments. Verify in Resend Domains → createcompose.com → Configuration before sending production authentication emails. This code does not change DNS or provider settings. The Resend dashboard can show acceptance, delivery, bounces and failures; use the provider ID in logs when available, and never log email content or tokens. Provider acceptance does not establish inbox receipt. Free-tier quotas are shared across both senders. Missing Resend configuration fails closed for public verification and recovery; Gmail is not an account-email fallback. Existing token lifetimes, CSRF, cooldowns, hashing and single-use rules are unchanged. Test signup and reset with owner-controlled mailboxes after deployment.

## Cloudflare Turnstile

Create a Managed widget in the Cloudflare Turnstile dashboard, restrict its hostname to `createcompose.com` (the hostname of PUBLIC_APP_URL), and set Railway variables TURNSTILE_SITE_KEY and TURNSTILE_SECRET_KEY together with TURNSTILE_ENABLED=true. No DNS/proxy migration is required. The browser gets only the site key from a no-store endpoint. The server calls Siteverify before password authentication, verification email dispatch, password-reset queueing, or final account creation (including Google signup), verifying success, action and configured hostname. Existing Google sign-in and reset-link consumption do not require a challenge. Existing CSRF, rate limits and proof-of-email controls remain. The widget uses Managed interaction-only appearance and resets after submissions or expiry. Both keys absent and flag off leaves protection disabled for initial deployment; any partial configuration or provider outage fails closed for protected actions. No credentials or challenge tokens are logged. Explicit synthetic load-test mode remains separate. Use separate non-production keys and do not deploy Cloudflare test keys to production. Test on iOS/Android/desktop and check Turnstile analytics before declaring rollout complete. Update public privacy disclosure to describe Cloudflare's security processing if needed.
