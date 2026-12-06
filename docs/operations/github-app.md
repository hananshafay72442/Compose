# Compose GitHub App setup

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
