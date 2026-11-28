# Compose — Performance optimization

Baseline: `3c4747fedbef6e84ac9d71fb2ae81a07e94e023b` (main, 27 November 2026 UTC).
This release optimizes the existing React/Flask/TiDB/Socket.IO/Hocuspocus architecture. It does not remove features, modify room permissions, or require a paid service.

## Implemented

| Area | Change |
| --- | --- |
| Hocuspocus | Single narrow authorization query per inbound message; deferred Yjs binary loading; per-connection token budget; persistence debounce 750 ms, maximum 2.5 s. Full update validation remains enabled. |
| Documents | Idle metadata polling every 15 s; 2.5 s while unsaved; no hidden-tab polling or redundant HTTP presence heartbeat. Yjs Awareness supplies presence. Document lists and source pickers load only required columns; checkpoint payloads are deferred. |
| Room workspace | 45 s reconciliation while socket connected, 15 s fallback; existing socket invalidations remain. |
| Notifications | 60 s periodic reconciliation while connected, 30 s fallback; socket/push events still trigger immediate refresh. |
| University | Page polling 45 s. Worker claims at most 20 due accounts per pass, batches activity lookups (500 keys), fetches subscriptions once, flushes new activities together, releases the database connection before external requests. |
| Search | Collect narrow ID/date/author candidates; hydrate only the 50 selected results; batch author lookup. Retains room and publication visibility checks. |
| Resource Library | Batch author/bookmark queries, memoize repeated source links per request; downloads spool to temporary disk above 1 MiB and close the database cursor before sending. |
| Contribution Pulse | SQL day aggregation for UTC rooms; streamed aggregation for other time zones to preserve DST and exact dates. |
| Deadline alerts | Batch existing reminder-key lookups instead of one lookup per deadline. |
| Database | Seven composite indexes; explicit per-process pool size 5, overflow 3, checkout timeout 10 s, recycle 300 s. |
| Frontend | Lazy-loaded dashboard child routes, variable font declarations with font-display swap, gzip/Brotli precompression of built assets, private immutable caching for fingerprinted files. |
| Resource protection | In-memory per-account budgets for expensive requests, max 3 simultaneous upload/download preparation requests per web process, HTTP 429/503 with Retry-After. |
| Deployment | Optional RUN_BACKGROUND_WORKERS=false to disable in-container worker processes when separately deployed. Default remains true. |

## Polling estimate

For a visible, idle, connected document editor with no incoming events or user actions, the prior recurring requests/minute were about 27.3 document + 4 workspace + 4 presence + 6 notifications = 41.3. The new estimate is 4 + 1.3 + 0 + 3 = 8.3. This is about an 80% reduction in **periodic HTTP requests only**, not an 80% reduction in total traffic or page load time. Editing, reconnects, events and worker activity generate additional traffic.

## Deployment

1. Back up the database and verify migration heads: `flask --app wsgi db heads` (backend directory).
2. Run `flask --app wsgi db upgrade` (the Docker entry point also applies migrations). New revision: 4cf1ad728e60, after c934bda802f1.
3. Deploy main through the existing Docker service. Docker generates compressed assets automatically.
4. Keep all existing database, OAuth, VAPID, university and collaboration secrets. No new secret is required.
5. Keep RUN_BACKGROUND_WORKERS at its default unless independent reminder and university workers are actually deployed with the same configuration and database.
6. Check logs, /api/health, room access, chat, notification delivery, document synchronization, search, uploads and downloads. Do not deploy multiple Socket.IO/Hocuspocus instances without shared coordination.

## Tests and measurement

- Backend: from backend, run `python -m unittest discover -s tests -v`.
- Frontend: from frontend, run `npm ci` and `npm run build`; run `node scripts/compress-assets.mjs` after the build when testing compressed assets.
- Collaboration: from collaboration, run `npm install`, `npm test` and `npm run build:client` before a local Vite run.
- Compare the same data and devices before and after deployment, excluding cold starts from warm latency. Capture p50/p95 API latency, CPU, RSS, database query count, connection checkout time, transferred bytes, and WebSocket editing latency.
- Test 1, 5 and 10 authorized users on a staging room. Test simultaneous editing, membership removal, archived rooms, network loss/reconnect, normal chat, notification updates, university sync, searches, and concurrent file transfers.
- Targets from proposal: warm API at or below 2 s and live updates at or below 1 s for 10 active users. These are targets, not measured results.

## Remaining work and limitations

- Full Yjs validation still clones the document for each accepted edit; this protects state integrity. Permission caching was deliberately not added because immediate revocation must be preserved. Profile actual validation cost before changing it.
- Search still uses substring matching and bounded offset pagination; full-text indexing and cursor pagination need a measured design. Non-UTC contribution histories still scan timestamps, though in bounded batches.
- Room write locks and quota locks remain for consistency. Narrowing them requires concurrency testing. Unique linked-source lookups are not fully batched.
- The university worker still fetches provider data sequentially, at the existing five-minute schedule. Incremental remote sync, backoff, and carefully bounded parallelism are future improvements; provider support must be verified.
- Ordinary chat still creates per-recipient notifications, to preserve existing behavior. Background fan-out coalescing and retention policy need separate design/testing.
- File spooling bounds preparation memory, not total temporary disk or duration of downloads. Object storage/CDN and shared rate limits are not configured.
- Fonts are still TTF; WOFF2 conversion and list virtualization are not included. Only build-time static assets are compressed; private API payloads are not cached.
- Rate limits are per process, not distributed; upload/download semaphore covers preparation, not streaming lifetime. They are not a complete DDoS defense. Use edge protection and shared limits when scaling.
- The current hosting still runs several processes in one container unless explicitly separated. Free hosting sleep/cold starts are unchanged.
- No production performance metrics, actual deployment, dependency installation, full build, migration execution, or integration tests were available in this change session. New regression tests were added; run them before considering the release verified.
