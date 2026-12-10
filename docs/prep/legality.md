# Legality and privacy

## Public policies and feedback

| Page | What users can find there |
| --- | --- |
| [Privacy Policy](https://createcompose.com/privacy-policy) | What Compose stores, why it uses the data, who can see it and how users can request help or deletion |
| [Terms of Service](https://createcompose.com/terms-of-service) | Account responsibilities, acceptable use, content rights, moderation and limits of university integrations |
| [Cookies & choices](https://createcompose.com/cookies) | Essential session and browser storage, optional analytics and how to change the choice |
| [Accessibility](https://createcompose.com/accessibility) | Accessibility approach, known gaps and how to report a barrier |
| [Feedback](https://createcompose.com/feedback) | Privacy, security, accessibility and support requests. Ticket submission requires sign-in. The Privacy Policy includes an email contact for people who cannot sign in. |

These pages explain Compose's policies and controls. A jurisdiction-specific compliance determination would require a separate review of actual processing and published disclosures.

## Signup consent and optional choices

- New users explicitly accept the Terms and acknowledge the Privacy Policy. This applies to email signup and first-time Google signup. The server records those timestamps and policy version `2026-12-01`. Older accounts can have empty consent fields.
- Optional analytics defaults to off and is stored per browser. Users can withdraw their choice on the cookies page. Withdrawal stops future loading, reloads a page that already loaded the script and attempts to clear accessible analytics cookies. Information already sent remains with the receiving service.
- Room and deadline notifications are a separate signup choice, off by default for new accounts. Device push also requires browser permission. Camera, microphone and screen sharing use browser permission when requested. YouTube player loading is a separate action.
- University and GitHub connections are optional. Sharing course material or files into a room makes it visible according to that room's access rules. Course imports depend on the student's account permissions. Students still use the university's official system for submissions.

[Signup checks](../../backend/app/auth/onboarding.py) · [Privacy preferences](../../frontend/src/features/privacy/preferences.js) · [University connections](../university/connections.md)

## Deletion and retention

Account deletion removes personal settings, subscriptions and personal connections from Compose. Shared work may stay in the room under a neutral or blank author. Room ownership can pass to another member. Downloaded copies, previously delivered support mail and backups have separate lifecycles. Public policy gives no universal retention period or backup deletion deadline.

[Account deletion source](../../backend/app/account/deletion.py) · [Public Privacy Policy](https://createcompose.com/privacy-policy)

## Provider disclosures

The checked-in Privacy Policy lists Railway, TiDB, Google, GitHub, browser push services and click-to-load YouTube. The current account email code uses Resend, and the auth forms integrate Cloudflare Turnstile when configured. The policy text still refers to Google for verification email and does not name Resend or Turnstile. Align those disclosures with the services actually enabled before relying on them for a privacy review.

[Policy source](../../frontend/src/pages/trust/policies.js) · [Account email setup](../operations/security-and-recovery.md#account-email-via-resend) · [Turnstile setup](../operations/security-and-recovery.md#cloudflare-turnstile)
