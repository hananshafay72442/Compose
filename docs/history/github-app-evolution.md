# GitHub App integration history

These notes record the rollout in order. See [GitHub App setup](../operations/github-app.md) for current instructions.

The automatic connection is feature-gated until all six GitHub App credentials and the callback URL are configured. Existing manual webhooks and Profile identity linking remain unchanged.

Create a public GitHub App at https://github.com/settings/apps/new. Set homepage to https://createcompose.com, user authorization callback URL to https://createcompose.com/api/github-app/callback, webhook URL to https://createcompose.com/api/github-app/webhook, and activate webhooks with a newly generated random secret (at least 32 characters). Select repository Contents: Read-only and Metadata: Read-only. Subscribe to Push. Installation and installation repository lifecycle events are delivered automatically. Leave request user authorization during installation off; Compose initiates user authorization separately with OAuth state and PKCE. Do not reuse the existing identity OAuth client or webhook secrets. Enable installation on any account.

Set Railway service variables privately (never commit secrets):
- GITHUB_APP_ID
- GITHUB_APP_SLUG (the slug from the app URL)
- GITHUB_APP_CLIENT_ID
- GITHUB_APP_CLIENT_SECRET
- GITHUB_APP_PRIVATE_KEY (entire PEM, including header/footer)
- GITHUB_APP_WEBHOOK_SECRET
- GITHUB_APP_REDIRECT_URI=https://createcompose.com/api/github-app/callback

After deployment and migration, room owners/admins open Contribution Pulse, choose Connect GitHub, install/authorize the app, select an eligible repository and confirm room sharing. The user token is encrypted in the signed session only during a ten-minute selection flow; it is never stored as plaintext or used for background work. No refresh token is retained. Each push uses a repository-scoped installation token. Existing same-repository commit keys are preserved. Other members still need to link their GitHub identities in Profile. Disconnect removes the room binding, not the GitHub installation, and preserves history. Removing repository access or suspending/uninstalling the app disconnects affected rooms. Repository renames require reconnection; name-based historical deduplication does not span renames. User/admin discovery is bounded to five installation pages and ten repository pages; only administrator-accessible repos qualify.

Verify a real test installation, a private repository push, repeat delivery, uninstall, and unauthorized selection before declaring production acceptance. Large pushes above 100 commits are rejected; synchronous verification can exceed the webhook delivery deadline on large pushes, and GitHub may require manual redelivery. No historic commit import or guaranteed delivery queue is provided.

## Account-level integration

Personal Settings owns GitHub identity and authorized repository discovery. Profile links to Settings; room Contribution Pulse reuses account authorization and still requires repository administration and explicit consent before binding a repository. Account authorization is encrypted in the users table using a purpose-derived server secret, bound to identity and app ID, and expires at the earlier of provider expiry or eight hours. No refresh token is retained: renew authorization when expired or revoked. Existing linked identities remain valid, but existing users must authorize once to acquire the reusable credential. Account disconnect clears local credential and identity (with recent sign-in), not room bindings or contribution history; revoke the authorization separately on GitHub if desired. No repositories are tracked solely because they appear in the personal repository list. Discovery is paginated per installation; room selection continues to show only eligible administrator-accessible repositories. The earlier session-only selection behavior is superseded.

## Final room-first connection architecture

Personal Settings displays the linked GitHub identity and a paginated overview of repository connections in rooms the signed-in user belongs to, including archived rooms. No personal repository discovery or installation management is exposed in Settings. The overview is based on Compose membership and does not imply GitHub access. Each room offers previously authorized repositories via the existing live, admin-filtered installation API. Search covers loaded repository pages; additional pages can be loaded. The room dialog opens GitHub installation management in a separate tab, preserves the original room and refreshes available repositories on return/focus, with an explicit refresh fallback. If user authorization expires, renew it from the room and the existing OAuth callback returns to that room. Installation access is never inferred from a return event; the repository is revalidated on explicit connection. Connecting or disconnecting one room leaves other room connections and prior history intact. This supersedes the personal repository browser described above. No new GitHub settings or database migration are necessary.

## Cross-device authorization renewal

GitHub identity, room bindings, and encrypted GitHub App authorization belong to the Compose account, not a browser. New authorization requests use offline_access to request expiring tokens and refresh tokens. Compose stores both encrypted in the existing account column; on repository discovery/selection it rotates expired access under an account row lock, preserving provider expiry and rotating refresh tokens. No migration or client-side token storage is required. Existing authorizations that lack refresh tokens need one renewal from Settings or Contribution Pulse. Revoked or expired refresh credentials require a new authorization; the linked identity, room bindings and contribution history remain. GitHub status is refreshed when the app returns to the foreground. The previous no-refresh-token policy above is superseded.
