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
