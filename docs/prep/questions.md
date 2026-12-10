# Viva questions

[Product](#product) · [Security and privacy](#security-and-privacy) · [Tricky scenarios](#tricky-scenarios)

## Product

### What is Compose?

Compose gives a team a room for a project from the first draft to the final demo. Say our demo is on Friday. We can share the script in the room, meet to decide what needs changing, and assign the fixes. Anyone who opens the room the next morning can find the draft and see what they need to do.

### Why use Compose?

- **Work together on different schedules.** I can finish my section tonight and leave a comment about what needs checking. You can review it in the morning and reply before I'm online. The group can keep moving even when nobody's free at the same time.
- **Find the work a conversation refers to.** If someone says “check the second section,” they can share the actual document in the chat. A teammate catching up can open the draft from the discussion.
- **Make the next step clear.** After the group agrees to revise the slides, it can assign the revision as a task and post the presentation deadline in the room. People can see who is doing the work and when the group needs it.
- **Switch to a live call when it helps.** If a design question is taking several messages to explain, the team can start a meeting in the room and sketch it on the room whiteboard. Room members with board access can open the saved sketch later.

[Workspace tools](../features/workspaces.md) · [Room meetings](../features/meetings.md)

### Why use Compose when we already have Discord, Google Docs and Meet?

I'd use Compose for the handoff after a meeting. With those three tools, we can write up a decision in Docs, post the link in Discord, and agree where to track who owns the work and whether it's done. In Compose, we can link the decision directly to an assigned task.

Take the mobile meeting toolbar in Compose. Say we agree on a call that the camera switch should go in the camera menu on phones. We save the agreed layout in a room document, link it from the task, and assign it to the teammate doing the work. Even if they missed the call, they can open the task, see exactly what to build, and mark it done when it's ready to review. Nobody has to wait for the people from the call to get back online and explain the decision again.

[Workspace tools](../features/workspaces.md)

### Who would get the most out of Compose?

A team that needs to pick work up from each other. A lab group can collect references and review a report across different class schedules. A software project team can share a design, assign the implementation and review it together when everyone is free.

### What is the difference between a project room and a university room?

Both have collaboration tools. A university room can also receive course activity from a supported connection. Any unsuspended member can start a project room meeting. In a university room, only an owner or admin can start one. [Meetings](../features/meetings.md)

### How do the live features work?

Socket.IO signals changes in rooms and coordinates meeting connections. WebRTC carries meeting media. The document editor uses Yjs with Hocuspocus to synchronize concurrent edits. [Architecture](../architecture.md#live-updates)

### What are the two meeting whiteboards for?

Use the meeting board to sketch something while you talk. If the sketch needs to be there for someone who missed the call, put it on the room whiteboard. The meeting board clears when the call ends or the server restarts. The room board keeps saved work. [Meeting storage](../features/meetings.md#what-survives-a-restart)

### Does marking an assignment done submit it to the university?

No. It records completion in Compose. The official university platform determines submission and grading. [University connections](../university/connections.md)

### How did you test it?

One chat test retries a text send with the same ID and checks that both responses point to one saved message. A meeting test removes a member during the call and checks that Compose disconnects them. The document tests simulate two people typing at once and check that both edits survive. For real camera permissions, push delivery and latency under load, we use separate browser, device and capacity checks. [Chat tests](../../backend/tests/test_messaging.py) · [Meeting tests](../../backend/tests/test_room_meetings.py) · [Document tests](../../collaboration/document-editing.test.mjs) · [Testing guide](../testing/README.md)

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

For a normal double-click on text Send, the first click clears the draft. If the same request reaches the server twice, the database only allows one message for that request ID, sender and conversation. Two separate sends with the same wording get different IDs and can both appear. File uploads follow their own path. [Chat composer](../../frontend/src/features/messaging/components/MessageInput.jsx) · [Message service](../../backend/app/messaging/services.py)

### What if the server saves the message but the connection drops before the response?

A timeout can mean the server saved the message and the reply never reached the browser. If the chat shows **Send failed**, use **Retry** on that message. Compose reuses the original request ID, so the server can return the saved message or save it if the first request never went through. [Retry button](../../frontend/src/features/messaging/components/MessageList.jsx) · [Message service](../../backend/app/messaging/services.py)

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
