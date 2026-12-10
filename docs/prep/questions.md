# Viva questions

[Product](#product) · [Security and privacy](#security-and-privacy) · [Tricky scenarios](#tricky-scenarios)

## Product

### What is Compose?

It's a workspace for student groups and project teams. A room gives the group one place to discuss work, share files, edit documents, track deadlines and hold meetings.

### Who is it for, and what problem does it solve?

Students and small teams often keep their group chat, files and deadlines in separate places. In Compose, a discussion can stay in the same room as the document, task or deadline it refers to.

### What is the difference between a project room and a university room?

Both have collaboration tools. A university room can also receive course activity from a supported connection. Any unsuspended member can start a project room meeting. In a university room, only an owner or admin can start one. [Meetings](../features/meetings.md)

### How do the live features work?

Socket.IO signals changes in rooms and coordinates meeting connections. WebRTC carries meeting media. The document editor uses Yjs with Hocuspocus to synchronize concurrent edits. [Architecture](../architecture.md#live-updates)

### What are the two meeting whiteboards for?

Use the meeting whiteboard for scratch work. It disappears when the meeting ends, and a server restart also clears it. The room whiteboard keeps saved work under the room's usual permissions. [Meeting storage](../features/meetings.md#what-survives-a-restart)

### Does marking an assignment done submit it to the university?

No. It records completion in Compose. The official university platform determines submission and grading. [University connections](../university/connections.md)

### How did you test it?

We have backend regression tests, frontend tests and a collaboration suite. They cover cases such as room isolation, duplicate writes, login protection and concurrent document edits. Real devices, live provider delivery and load have separate checks. [Testing](../testing/README.md)

## Security and privacy

### What happens during a DDoS attack?

The app rate-limits selected routes and caps costly work so one instance can shed some load. Turnstile helps with auth bots. A large distributed flood needs mitigation at the edge, and we can only claim edge coverage after checking the live deployment. [Rate limiting](security.md#rate-limiting) · [Cloudflare Turnstile](security.md#cloudflare-turnstile)

### What stops brute-force login attempts?

Login uses per-identity and process-wide budgets, and Argon2 work has a concurrency cap. Turnstile adds a bot check when enabled. The server stores password hashes. [Rate limiting](security.md#rate-limiting) · [Session protection](security.md#sessions-and-room-access)

### What if Turnstile is down?

If enabled, Compose blocks the protected submission and asks the user to try later. Returning Google sign-in and using a previously issued reset link remain available through their usual checks. [Cloudflare Turnstile](security.md#cloudflare-turnstile)

### Can I change a room or document ID in a request and open someone else's work?

The server checks the signed-in user, current room membership and whether the resource belongs to that room. Changing the ID does not grant access. Global search uses the same visibility boundaries. [Room access](security.md#sessions-and-room-access)

### What if someone uses a reset link twice or the wrong person clicks it?

A reset link grants the holder the ability to reset the password until it expires or is consumed. The first successful reset consumes it in the same transaction as the password update and invalidates old sessions. A reused or expired link is rejected. If a link was exposed, request a replacement and secure the mailbox. [Password recovery](../operations/security-and-recovery.md#forgotten-passwords)

### Can a file be dangerous even if an upload succeeds?

Yes. Compose checks type, size and quota and rejects recognized macro-enabled Office ZIP uploads. A file can pass those checks and still contain malicious content. [File protections](security.md#files-and-external-integrations)

### Can I use Compose if I decline analytics?

Yes. Session and security storage still works. Optional analytics stays off for that browser until the user enables it. It can be turned off again in Cookies & choices. [Signup consent and optional choices](legality.md#signup-consent-and-optional-choices)

### Does deleting an account erase everything it ever shared?

Personal settings, subscriptions and the account are removed. Some room content remains with a neutral or blank author so the rest of the team can keep using it. Copies, past email and backups have their own retention. [Deletion and retention](legality.md#deletion-and-retention)

## Tricky scenarios

### If someone double-clicks Send, will a message appear twice?

For the same text-send request ID, the server returns the existing message. The database keeps that ID unique for the sender and conversation, so concurrent copies of the request cannot create two messages. Two distinct request IDs represent two sends. The attachment endpoint does not use that text-send ID. [Message service](../../backend/app/messaging/services.py) · [Database constraint](../../backend/app/models/messaging.py)

### What if the server saves the message but the connection drops before the response?

The browser cannot tell from the timeout alone whether the save succeeded. Check the conversation or retry the same logical text send with its original request ID. The server returns the saved message if it already exists. [Message service](../../backend/app/messaging/services.py)

### Two people press Start meeting at the same time. Who wins?

The start transaction locks the room and stores one meeting row per room. The first authorized request creates the meeting. The next sees the active meeting and returns it. Only the creation queues the start alerts. [Meeting start logic](../../backend/app/rooms/meetings.py) · [Meeting regression tests](../../backend/tests/test_room_meetings.py)

### What if a product has a purchase button and someone clicks twice?

Compose has no checkout. For a purchase flow, give each purchase attempt an idempotency key and keep it across retries. Store it with the order under a database uniqueness constraint, reuse a stable key with the payment provider and return the existing order for a repeated request. If the provider times out, reconcile the payment status before trying a new charge. Disabling the button only helps at the UI level. [Current terms](https://createcompose.com/terms-of-service)

### What happens when two people type in the same document at the same time?

Yjs merges edits so clients converge after exchanging updates. Both changes can survive, and users may still need to review the wording if they edited the same passage. If a client disconnects, give it time to reconnect and confirm the document has saved before closing it. [Collaboration checks](../testing/README.md#collaboration-stability)

### A member is removed while a scheduled message is waiting or a meeting is open. What happens?

The scheduled sender's room access is checked again at dispatch. The worker skips a send that has lost permission. Compose revokes current meeting access and checks membership again on rejoin. Anything a former member already downloaded remains outside Compose's control. [Scheduled messages](../../backend/app/messaging/scheduled.py) · [Room access](security.md#sessions-and-room-access)

### What if GitHub sends the same push event twice?

The signed webhook is scoped to the connected repository. Compose deduplicates contributions by room, repository and commit, so retries do not award credit again. Provider delays and failed deliveries can still require redelivery. [GitHub integration](../operations/github-app.md)

### What if the website restarts during a meeting?

The call connections drop, and the meeting chat and temporary board disappear with the process. An unexpired meeting record can still let authorized users rejoin. Room tools keep their own saved data. [Meeting storage](../features/meetings.md#what-survives-a-restart)

### Can someone join a meeting if they block the camera or microphone?

Yes. They can join without either device and still use meeting tools. The browser controls permission, and they can enable an approved device later. [Meeting controls](../features/meetings.md#in-the-call)

### Why did my teammate get a meeting alert when I didn't?

Alerts go to eligible members. Muting and alert settings matter, and device notifications also need browser permission and a working subscription. A meeting that ends before the worker sends a queued push may never show up on the device. [Meeting alerts](../features/meetings.md#starting-and-joining)

### What happens if a database migration is missing?

The production container applies migrations before starting the services. If readiness detects an outdated schema, `/api/health` returns 503. Apply the missing migration to the configured database and check readiness before putting it back into service. [Deployment](../operations/deployment.md#configuration) · [University upgrade example](../testing/university-runtime.md)

### How many simultaneous users can Compose actually support?

The November 30 Railway read test met a 5-second p95 target at five active test users. At ten, p95 was 5.44 seconds. The test covered short read workloads. It did not measure sustained load or calls. [Measured capacity](../testing/capacity-results.md)

### Can you guarantee recovery after the database is lost?

Recovery depends on a usable backup, its age and the relevant secrets. Our automated restore checks verify an isolated fixture and detect missing chunks. The production restore time and amount of recoverable data depend on a real provider backup and a tested restore. [Availability and recovery](security.md#availability-and-recovery)
