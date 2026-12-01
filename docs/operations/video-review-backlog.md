# Video review backlog

Reviewed 1 December 2026. This is the persistent task list for the two uploaded launch/security videos. It records analysis and future work, not completed fixes or a security/compliance certification.

Sources: `VID_20261130_130728_457.mp4` (security checklist) and `VID_20261130_130516_072.mp4` (legal/accessibility checklist). Recommendations below were extracted from the visible on-screen lists throughout both videos and compared with the available Compose source. Spoken-only qualifications were not transcribed. This was a targeted source review, not a complete live audit.

## Implementation update — 1 December 2026

Shipped in the follow-up implementation:

- Public `/privacy`, `/terms`, `/cookies`, `/accessibility` and `/feedback` routes, original animated owl/otter SVGs, mobile layouts and section navigation.
- Footer, account navigation and registration links. Public sitemap includes the new pages.
- Feedback uses the existing private support ticket store and management command, with privacy, security and accessibility categories. No new database migration is needed. Per-account submission throttling and request-body limits are added; existing CSRF, account isolation and retry deduplication remain.
- Google Tag Manager is removed from static HTML and loads only after explicit optional-analytics permission. Essential-only, preference withdrawal/reload, invalid-storage defaults and cross-tab withdrawal handling are implemented. This does not audit or certify the remote container: confirm it contains analytics only before enabling non-analytics tags.
- YouTube player click-to-load for each recording, with privacy explanation and an external-link alternative.
- Restrictive camera/microphone/geolocation/payment permissions and disabled legacy browser XSS filtering; existing CSP is retained rather than guessing a script allowlist.
- Dependabot configuration for npm, pip and Actions, plus a weekly/on-push dependency audit workflow with frontend build/tests. Remote checks must complete before dependency status is called clean.

Operator/contact details supplied by the owner: Compose Team, `trilogicode@gmail.com`. Published on the trust/feedback pages and landing footer; email is an alternative for users unable to sign in. Email delivery and response handling have not been tested.

Still unresolved: inspect GTM events/vendors; confirm actual provider retention/backup schedules and jurisdiction-specific obligations. Feedback presently requires sign-in. No legal certification, complete accessibility conformance, distributed limiter, malware scanner, or complete penetration test is claimed. The priority checklist below remains open where broader verification is needed.

## Priority work

- [ ] **Public privacy and terms pages:** publish accurate, accessible pages linked from registration and the footer. Describe account data, room content/files, university credentials/session storage, Google authentication, push notifications, providers, retention, deletion and a real operator contact. Establish the actual facts before drafting policy promises.
- [ ] **Tracking inventory and preferences:** inspect the live GTM container and browser network/storage to identify what actually runs. The GTM script currently loads directly in `frontend/index.html`; no consent UI was found in the inspected frontend. Document necessary cookies separately from optional analytics/embeds. Implement appropriate optional-tracking controls, including withdrawal, according to actual providers and applicable requirements. A loaded GTM script alone does not prove GA4 collection.
- [ ] **Access-control audit:** extend two-account negative checks across private rooms, messages, files, library entries, whiteboards, documents, deadlines, university connections, admin routes and Socket.IO subscriptions. Test removed members, changed roles, guessed IDs, direct download URLs and stale sessions.
- [ ] **Dependency/security automation:** inspect current GitHub repository security settings, run dependency and secret checks, triage results and add repeatable CI checks. The local workflow inventory contains load-test workflows; it does not establish remote Dependabot/security settings.
- [ ] **Accessibility pass:** check keyboard navigation/focus, dialogs and forms, error announcements, icon-button names, meaningful image alternatives, decorative SVG handling, contrast in every theme/palette, zoom/reflow and touch targets. Test manually as well as with automation.
- [ ] **Abuse controls:** review registration, login, verification resend, support submissions and invitation/join endpoints. Existing limits are per-process. Design shared limits if using multiple processes/replicas; evaluate an accessible challenge only where needed rather than automatically adding CAPTCHA everywhere.
- [ ] **Audit coverage and production hardening:** verify sensitive admin actions are recorded without secrets; check production debug/error responses, session cookie flags, origin restrictions and effective response headers. Extend CSP cautiously after mapping legitimate scripts, frames and connections.
- [ ] **Data lifecycle and content review:** define retention/deletion behavior, minimize collected data, verify backup restoration separately, review third-party embed privacy and asset licenses, remove unsupported claims/testimonials if found, and verify operator/support details.

## Security video: all 19 points

| Video point | Current evidence and remaining action |
| --- | --- |
| Row-level security | Compose uses SQLAlchemy/TiDB and application-level permission checks. Audit row ownership/membership isolation; do not assume a PostgreSQL/Supabase RLS feature must be added. |
| Authenticate every API route | Authentication exists. Inventory routes and distinguish intentionally public endpoints from protected ones; check Socket.IO too. |
| Never trust the frontend | Server-side permissions/validation exist; verify every sensitive write and direct resource read. |
| Rate limiting | Authentication/performance limits exist per process. Check coverage and multi-process behavior. |
| Sanitize user input | Review validation, rich text, links, filenames and output rendering by context. Do not blindly strip all text. |
| Parameterized queries | SQLAlchemy is used. Audit any raw SQL and dynamic filters/sort identifiers; ORM use alone is not proof of every query's safety. |
| Lock down CORS | Verify effective HTTP and Socket.IO allowed origins; avoid credentialed wildcard access. |
| HTTPS everywhere | Canonical HTTPS redirects/HSTS are implemented. Verify effective production headers and proxy handling. |
| Stop IDOR bugs | Verify cross-account/object access and revoked membership in the access-control audit above. |
| Debug mode off in production | Verify runtime configuration and safe exception responses. |
| CAPTCHA on public forms | No Compose CAPTCHA integration found in targeted inspection. Assess abuse and accessibility before choosing one. |
| Log admin actions | Room administration audit log exists. Review event completeness, access and retention. |
| Private storage buckets | New attachments use database chunks rather than public buckets. Test authorization on downloads/previews and legacy paths; assess bucket privacy only if object storage is introduced. |
| Hide admin pages properly | Hiding UI/robots rules is not authorization. Test direct requests as ordinary users and nonmembers. |
| Update vulnerable packages | Run/triage current package checks and inspect remote dependency automation. |
| Check file upload types | Signature/format/size checks exist for chat/library; verify both paths and downloads. These checks are not malware scanning. |
| AI security review | Use a structured review and regression tests; an AI review alone is not evidence that the app is secure. |
| Security headers | Basic CSP, nosniff, referrer policy, frame policy and HTTPS HSTS are implemented in `backend/app/public_site.py`. Current CSP does not restrict general script sources; review safe expansion. |
| Verify webhook signatures | GitHub HMAC signature checks exist in `backend/app/github_hooks.py`. Verify invalid/missing signatures, replay/duplicate delivery handling and secret rotation. |

## Legal/accessibility video: all 19 points

These are applicability checks, not a finding that every item is legally required for Compose. Requirements depend on the operator, users, actual processing and services offered.

| Video point | Compose follow-up |
| --- | --- |
| Privacy policy | No dedicated public page found in the inspected frontend. Create one from an accurate data inventory. |
| Terms and conditions | No dedicated public page found. Define acceptable use, responsibilities, account/content handling and service limitations. |
| Cookie policy | Inventory real cookies/storage and disclose them; this can be a clear section of the privacy information rather than an unnecessary duplicate page. |
| Cookie consent | Check applicable requirements and actual optional tracking. Provide meaningful choices where needed and enforce them technically. |
| Refund policy and consent | Conditional: review if Compose introduces paid services. Do not add a fictitious refund process to a free project. |
| Only necessary data | Review required registration fields, university integration storage, diagnostic logs and retention. |
| Analytics tracking | Inspect GTM contents and actual requests; align configuration, disclosures and user choices. |
| Third-party embeds | Review video workbench/YouTube and external content for third-party requests; consider click-to-load where appropriate. |
| Site accessibility | Conduct the manual/automated accessibility pass above. |
| Image alt text | Audit meaningful alternatives; decorative images should not create screen-reader noise. |
| Color contrast | Check light/dark and violet/cobalt/green palettes, focus rings, badges and disabled states. |
| Keyboard-friendly forms | Check logical tab order, visible focus, labels, errors, submission and dialog focus. |
| Clear button labels | Check icon-only actions and accessible names across rooms, dashboard and mobile navigation. |
| Remove fake reviews | Audit marketing copy; remove invented testimonials if any are found. None established by this review. |
| Remove unproven claims | Avoid unsupported security, uptime, scale, delivery and customer-count claims. |
| Business details | Display a real operator/project identity and working contact; do not invent a company or address. |
| Image copyright | Keep a record of asset sources/licenses, including fonts and external logos; resolve unclear permissions. |
| Applicable local laws | Determine actual operator/audience and processing before assessing jurisdiction-specific obligations. Not resolved by this source review. |
| Other risks | University-provider rules, credential handling, user-content reporting, retention/deletion and incident response need explicit review. |

## Reference guidance

- OWASP authorization: https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html
- W3C accessibility first review: https://www.w3.org/WAI/test-evaluate/preliminary/
- Google consent policy guidance (scope depends on products and user region): https://www.google.com/about/company/user-consent-policy-help/

Track implementation here with dated evidence. Do not mark a task complete merely because a video recommends it or a related helper exists.
