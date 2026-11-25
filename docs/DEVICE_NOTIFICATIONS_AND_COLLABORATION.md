# Device notifications and real-time documents

## Device alerts
The room alert outbox creates one durable push job per opted-in browser when a new room alert is generated. The worker generates approaching deadline notices even if nobody is browsing Compose. It revalidates membership, mute settings and completion/due times before delivery. Lock-screen messages intentionally contain generic text, with a link to the original Compose item.

Generate a stable VAPID key pair with `flask --app wsgi generate-push-keys` in the backend environment. Configure VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY and VAPID_SUBJECT (mailto:your-real-contact-email) in Render, never in Git. In Settings, enable device notifications and grant OS/browser permission. On iOS/iPadOS 16.4+ add Compose to the Home Screen and open the installed web app before enabling. Delivery depends on the OS, browser, network and the availability of the background worker.

The Docker entry point now runs the reminder worker alongside the web server. A sleeping free Render service cannot guarantee notifications while asleep; use an always-on service or an independent scheduled worker (same database and VAPID credentials) for continuous delivery.

## Hocuspocus + Yjs
The collaboration server is a dedicated Node process in the existing Docker container. The gateway forwards /collab WebSocket connections to it and forwards the normal frontend/API and Socket.IO to Flask. Flask issues authenticated, short-lived tickets and the server rechecks membership and archive permissions. The Yjs binary state is stored in TiDB and projected into the existing blocks/search fields. Shared character edits use Y.Text; presence uses awareness. Comments and checkpoints remain on the authenticated Flask API. Save a checkpoint after the persistence indicator settles.

For local development, set the same random COLLAB_INTERNAL_SECRET (32+ characters) in the Flask and Node processes. In collaboration run npm install, npm run build:client, and npm start; then start Flask on port 5000 and Vite normally. For Docker, the internal secret is generated automatically unless supplied. Do not expose the internal Flask bridge or Node port publicly.

The collaboration package pins direct dependencies; a package lock should be generated and committed after a successful npm install. The single-instance server assumes one collaboration process per shared database. Multi-instance hosting requires a shared collaboration synchronization/persistence strategy. Test migrations, concurrent updates, reconnects, permissions, checkpoints and real push delivery before release.
