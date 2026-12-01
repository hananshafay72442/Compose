# Launch and testing changes

This summary covers the launch-video checklist, testing work and subsequent fixes through 1 December 2026. It distinguishes completed work from checks that remain open.

## Public launch preparation

| Change | Purpose |
| --- | --- |
| `robots.txt` | Gives automated crawlers rules about which paths to visit and points to the sitemap. It does not protect private data; authentication does that. |
| XML sitemap | Lists the public homepage for search engines. Private rooms and account pages are excluded. |
| Canonical URL and permanent redirects | Identify `https://createcompose.com` as the preferred address and redirect recognized hosting aliases and HTTP requests. Not every historical domain's DNS/TLS behavior has been verified. |
| Page metadata and structured data | Added a description, canonical homepage and machine-readable website/application information. The browser title was subsequently shortened to **Compose**. |
| Private-page indexing controls | Account, dashboard, API and error responses use indexing restrictions; homepage metadata is not reused on private/error pages. |
| Social previews and icons | Added branded link-preview artwork, Open Graph metadata, favicon and home-screen icons. |
| Google tag snippet | Installed the supplied Google tag snippet. This alone does not establish working GA4 reports, conversion events or consent controls. |
| Error pages and response protection | Added branded error/retry states, safe unexpected API errors, CSRF error responses and browser security headers. |
| Readiness checks | The health endpoint checks database readiness, and Railway uses it before routing traffic to a release. A readiness probe is not a backup or a full monitoring system. |
| Public-page loading and CI | Separated dashboard loading from public routes. GitHub Actions runs backend regressions and a production frontend build after relevant changes. CI means automated checks on code changes. |

## Testing and fixes

| Change | Purpose |
| --- | --- |
| Capacity-test scripts | Added paced HTTP, authenticated WebSocket chat and collaborative-document workloads, latency/error reports, time/request limits and automatic stops. These are synthetic workload tests, not full browser tests. |
| Safer fixtures and cleanup | Test runs create identifiable private fixtures, check their identity before deleting them and record recovery state. Timeout handling and persistence checks were improved. The later 50-user run was cancelled before its 100-user load; its cleanup was interrupted and is not confirmed complete. |
| More accurate collaboration measurements | Added convergence and persistence checks; single-client local echo is not reported as remote synchronization latency. |
| Test-only authentication switch | Added an explicit, reversible mode restricted to synthetic example.com accounts. It suppresses Google/email verification only when enabled. It must stay disabled for normal public registration. |
| Authorization regression | Corrected the collaboration authorization query and tested revoked membership and archived-room restrictions. |
| Authentication resource limits | Bounded request bodies, rate-limited expensive authentication work and allowed one Argon2 operation at a time to control memory spikes. Password hashing strength was retained. |
| Background jobs | Consolidated independent background workers to reduce duplicated process overhead while retaining scheduled jobs. |
| Secure session cookies | Corrected HTTPS cookie defaults for Railway as well as Render. |
| Durable chat uploads | Stored new chat attachments in database chunks so downloads survive loss of temporary local storage. Added format/size validation and cleanup tests. Library files already use database storage. These checks are not malware scanning. |
| Query efficiency | Existing email indexes, paged message history and bounded connection pooling were reviewed. Room counts now aggregate only relevant rooms; member lists fetch display/permission fields; chat history/search batch shared-item lookups; resource previews omit large bodies. |
| Regression coverage | Added checks for upload persistence, invalid formats, cookie defaults, authorization and query growth. The query-efficiency update passed all 268 backend tests. |
| Documentation | Organized setup, architecture, features, operations and testing guides. Recorded benchmark methods and limitations rather than presenting one user limit as universal capacity. |
| Hosting location | Moved Railway from Virginia to Singapore to align with TiDB's Singapore region. Subsequent short API tests were faster; this is not a guarantee for every workload or visitor location. |

The latest completed 50-user HTTP stage measured **414 successful requests, zero failures, 261 ms median and 366 ms p95** after warmup. P95 means 95% of measured responses were at or below that duration. This stage does not establish sustained capacity, simultaneous login performance, live-chat capacity or behavior with 100,000 stored accounts. Earlier Virginia results remain historical evidence, not the current operating limit.

## Registration follow-up

The registration and verification-completion pages now share the redesigned login card, curved mobile separator, responsive spacing and larger mobile form controls. Existing verification, password confirmation, loading/error states, navigation and robot interactions are retained. Google sign-in and Gmail registration verification are separate integrations; both require their corresponding production settings.

The existing Gmail and Google OAuth credentials were copied from Render to Railway, the callback was set to `https://createcompose.com/api/auth/google/callback`, and test-only authentication was explicitly disabled. Live status endpoints report email verification required and Google sign-in enabled; the registration page displays both options. Actual verification-email delivery has not been tested. Google currently rejects sign-in with `redirect_uri_mismatch`: add that exact callback to the existing OAuth client's authorized redirect URIs in Google Cloud Console. Console access was unavailable in this environment, so that external configuration step remains unfinished.

## Still unverified or on hold

Real-device push/email delivery, complete mobile acceptance, scored Lighthouse/PageSpeed reports, large-dataset and sustained workload tests, distributed rate limits, comprehensive security review, database restoration, operational alert delivery and rollback drills remain separate work. Search Console ownership/indexing is external account state; adding discovery files alone does not prove indexing. The Google tag is not proof of completed analytics/privacy setup.

See [capacity methods](../testing/capacity.md), [historical capacity results](../testing/capacity-results.md) and [security/recovery](security-and-recovery.md).

Password recovery is now implemented with queued Gmail delivery, hashed single-use tokens, 30-minute expiry, session revocation, cooldowns and matching frontend pages. See [security and recovery](security-and-recovery.md#forgotten-passwords) for operational limits. Live mailbox delivery remains unverified.

## Mobile appearance performance

Touch devices, devices reporting four or fewer logical CPUs or 4 GiB or less device memory, and data-saving connections use a lightweight theme/palette switch. This path avoids document view-transition captures, the full-screen clipping animation and animated radial-gradient wave. It applies destination colors immediately, suppresses page-wide CSS transitions for the first painted destination frame, and retains a 200 ms transform/opacity ripple inside the control. Reduced-motion users receive no ripple. Rapid selections cancel prior cleanup callbacks and retain the final choice; blocked local storage does not prevent switching. Desktop devices outside those capability hints retain the existing full-screen reveal. No device-model detection or permanent layer promotion is used.

Frontend tests cover capability selection, no document capture on touch, rapid choices, reduced motion, blocked storage and failed desktop capture. A production build and the full frontend suite pass. Actual Galaxy A14 frame timing has not been measured: verify on that phone on both the landing page and dashboard, while scrolling and after opening the palette. Check rapid selections, final palette persistence after reload and system reduced-motion settings. Device hints are conservative routing choices, not performance measurements or a guarantee of 60 fps.
