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

Email verification and a first Google sign-in do not create an account on their own. Email links open `/verify-email`; Google stores a signed, 30-minute pending identity proof in the session and opens `/complete-account`. Neither proof grants access to rooms or other signed-in APIs. `/api/auth/registration/context` displays the verified address without consuming its proof. Registration requires a name, a 15–128-character password, matching confirmation, explicit Terms acceptance and Privacy acknowledgement. The server takes the email/Google subject from the verified proof, not submitted identity fields. A new Google signup starts a normal Compose session only after successful completion; email signup retains the normal login step.

New accounts record the actual consent timestamps and policy version `2026-12-01`. The migration adds nullable columns so existing users are not assigned invented consent history. Room/deadline notifications are an optional signup choice and default off for new accounts. Browser push and analytics remain separate opt-ins. Public signup requires verification even if all Gmail settings are missing; only isolated testing fixtures and the explicit synthetic load-test mode retain their test paths.

Existing Google accounts without a password keep their accounts and memberships. A persistent account-security notification and a dismissible popup on the homepage/dashboard point to account setup; the popup is shown once per tab until dismissed, and the inbox reminder clears only after a password exists. Adding the first password requires a sign-in within ten minutes. Older sessions must reauthenticate with the same linked Google subject through `/api/auth/google/reauth`. Setup validates the name, confirmation and acknowledgements, conditionally adds the first password, increments the session version and disconnects old sockets. It cannot replace an existing password. Existing users' notification preferences are displayed for review during setup.

## Gmail sender authorization failures

The production logs on 1 December 2026 showed Google's token endpoint rejecting the sender refresh with HTTP 400. The historical log did not include a provider error code, so it does not establish whether the grant expired, was revoked, or used mismatched client credentials. The sender now logs only allowlisted OAuth error codes such as `invalid_grant` and `invalid_client`; it never logs provider descriptions, tokens or full payloads. Failed delivery removes the unusable verification token and returns an actionable error without creating an account. New users can complete signup through Google while the operator reconnects email delivery.

The sending account owner must renew authorization when the grant is no longer usable. Use [Google OAuth Playground](https://developers.google.com/oauthplayground/) with **Use your own OAuth credentials**, the same client ID/secret as Railway's `GMAIL_CLIENT_ID` and `GMAIL_CLIENT_SECRET`, offline access and only `https://www.googleapis.com/auth/gmail.send`. The sender OAuth client must allow `https://developers.google.com/oauthplayground` as a redirect URI. Authorize the configured sending Gmail account, exchange the code and replace `GMAIL_REFRESH_TOKEN` in Railway. Do not share the token, authorization code or client secret in chat, screenshots or commits. Changing provider credentials is an owner operation; application code cannot renew a revoked grant by itself.

[Google documents](https://developers.google.com/identity/protocols/oauth2#expiration) several reasons refresh tokens stop working, including password changes affecting Gmail scopes and revoked grants. External apps in Testing can receive seven-day refresh tokens when requesting Gmail scopes. Check the sender app's audience/publishing configuration before issuing a replacement; do not assume this was the actual cause without the provider error. A successful build or mocked mail test does not establish live email receipt. Confirm with an owner-requested verification email after updating the sender credentials.
