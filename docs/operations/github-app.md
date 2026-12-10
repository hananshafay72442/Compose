# Compose GitHub App setup

Use a GitHub App to connect a repository to a room's Contribution Pulse. Each push is verified using repository-scoped access. Existing rooms using manual webhooks can continue using that delivery path.

## Configure the app

1. Create a public GitHub App with the [GitHub App registration form](https://github.com/settings/apps/new). Use `https://createcompose.com` for the homepage.
2. Set the user authorization callback to `https://createcompose.com/api/github-app/callback` and the webhook URL to `https://createcompose.com/api/github-app/webhook`.
3. Enable webhooks with a new random secret of at least 32 characters. Grant read-only Contents and Metadata access, subscribe to Push and allow installations on any account.
4. Leave user authorization during installation off. Compose initiates its own authorization with OAuth state and PKCE.
5. Configure the following values privately on the Railway application service. Keep the identity sign-in OAuth client and existing manual webhook secrets separate.

| Variable | Value |
| --- | --- |
| `GITHUB_APP_ID` | GitHub App ID |
| `GITHUB_APP_SLUG` | Slug from the App URL |
| `GITHUB_APP_CLIENT_ID` | App OAuth client ID |
| `GITHUB_APP_CLIENT_SECRET` | App OAuth client secret |
| `GITHUB_APP_PRIVATE_KEY` | Entire private key PEM, including its header and footer |
| `GITHUB_APP_WEBHOOK_SECRET` | Matching webhook secret |
| `GITHUB_APP_REDIRECT_URI` | `https://createcompose.com/api/github-app/callback` |

## Connect a room

Room owners and admins open **Contribution Pulse**, choose **Connect GitHub**, then authorize or install the app and confirm a repository they administer. After managing installation access in GitHub, return to the room and refresh the list if needed. Compose verifies repository access again when the user confirms the room connection.

Personal Settings shows the linked identity and repository connections in the user's rooms. Repository selection and installation management start from the room. Other members link their own GitHub identity to receive credit for verified commits.

## Authorization and delivery

Compose stores GitHub App authorization encrypted on the account so it works across devices. Expired access tokens can be renewed with a stored refresh token. Old authorizations without one, or ones revoked at GitHub, require the user to authorize again. Compose uses installation credentials scoped to the repository for push processing.

Disconnecting a room removes that binding and keeps its contribution history. Removing access at GitHub, uninstalling the app or suspending its installation can disconnect affected rooms. Renaming a repository requires reconnecting it. Historical name-based deduplication does not cover renames.

Verify a test installation, a private repository push, repeat delivery, uninstall and rejection of an unauthorized repository before release. The handler rejects pushes above 100 commits. Large deliveries can hit GitHub's webhook deadline, and failed deliveries may need manual redelivery. Earlier commits are not imported.

[GitHub App code](../../backend/app/github_app.py) · [Regression tests](../../backend/tests/test_github_app.py) · [Rollout history](../history/github-app-evolution.md)
