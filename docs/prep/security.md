# Security

## Rate limiting

Compose gives sensitive auth routes a request budget for the whole Flask process. Where applicable it adds a budget per normalized email or signed-in account. Password hashing also has a concurrency cap, so a burst cannot start many Argon2 operations at once. Search, some file transfers and integration work have their own limits. Requests over a budget receive HTTP 429 with `Retry-After`. Work that cannot obtain a concurrency slot can receive HTTP 503.

The counters live in memory and reset on restart. They protect application work on each process. A distributed flood can still exhaust network or hosting capacity before the app can help.

[Authentication limits](../../backend/app/auth_limits.py) · [Expensive request limits](../../backend/app/performance_limits.py)

## Cloudflare Turnstile

When configured, Turnstile checks email/password login, verification email requests, password-reset email requests and final signup, including signup through Google. Flask submits the challenge token to Cloudflare Siteverify and verifies the expected action and hostname. A partially configured integration or an unavailable verification service blocks the protected action. Returning Google login and opening a valid reset flow use their existing verification controls.

Turnstile protects those forms against automated abuse and can run independently of Cloudflare's proxy. Site-wide DDoS protection depends on the deployment's edge and origin configuration. The repo confirms the integration. Live Turnstile keys, proxying, WAF rules and restrictions on direct origin traffic require deployment evidence.

[Turnstile source](../../backend/app/auth/turnstile.py) · [Setup guide](../operations/security-and-recovery.md#cloudflare-turnstile) · [Cloudflare Turnstile](https://developers.cloudflare.com/turnstile/) · [Cloudflare proxy behavior](https://developers.cloudflare.com/dns/proxy-status/use-cases/)

## Sessions and room access

Passwords use Argon2 hashes. HTTPS deployments use secure session cookies, with HttpOnly and SameSite=Lax. Flask checks CSRF tokens on ordinary state-changing browser requests. Password changes or resets invalidate older session versions. Recovery tokens are short-lived, single-use and kept as hashes in the database.

Room and group requests check current membership, the target resource and the required capability on the server. An invite or meeting URL alone gives no access to room data. Membership removal and relevant moderation actions revoke live access. Global search applies room membership and visibility rules. Room owners, room admins and platform support admins have different privileges.

[Session handling](../../backend/app/auth/services.py) · [Room authorization](../../backend/app/rooms/permissions.py) · [Room permission rules](../features/room-permissions.md)

## Files and external integrations

Uploads have size, quota and file-format checks. The app rejects recognized macro-enabled Office ZIP content and serves downloads as attachments. These checks leave the risk of malicious content in accepted files. University connection secrets are encrypted before storage. GitHub webhooks verify signatures and scope processing to the connected repository. Contribution tracking deduplicates repeated deliveries for the same room, repository and commit.

[Upload validation](../../backend/app/upload_validation.py) · [University security](../university/security.md) · [GitHub App setup](../operations/github-app.md)

## Availability and recovery

If traffic spikes, check edge traffic and host metrics, then compare application 429/503 responses, readiness, database connections and errors. Apply edge mitigation if configured. Keep database backups with the file chunks and preserve the separate encryption keys needed for restoration. Verify the restored copy in isolation before relying on it. Existing backup tests use fixtures. A current production restore and live mitigation rules need separate evidence.

[Incident checks and restore procedure](../operations/security-and-recovery.md#incident-checklist) · [Restore verification](../operations/security-and-recovery.md#isolated-restore-verification)
