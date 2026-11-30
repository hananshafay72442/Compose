# Railway capacity results — 30 November 2026

The largest passing **API read** stage in this short benchmark was **5 concurrent active users**, using a **5-second p95 response-time ceiling**. At 10 users p95 rose to 5.44 seconds; every measured request still returned 200. This is a workload-specific response-time boundary, not the website's hard connection limit or an overall guarantee of supporting only five visitors.

## Target and evidence

- Target: `https://createcompose.com`, confirmed as the custom domain on Railway project `compose`, service `Compose`, production environment.
- App deployment throughout testing: `500e8909-8875-4f9d-b433-1fbcb8cc8b8a`; source commit `8d4523ec56f3f16d296342240a43400e8260170d`. One replica in Railway's `iad` region. No deployment, authentication-policy or resource configuration changes were made for the benchmark.
- Railway reported a 1 GB memory limit. Sampled memory near the run was approximately 0.27–0.29 GB, without observed CPU saturation. These are infrastructure snapshots, not per-request profiles or a complete transient-peak trace. The $5 trial credit is not a user-capacity specification.
- [Strict run](https://github.com/hananshafay72442/Compose/actions/runs/46439099038): 30 November, approximately 7:27–7:35 pm Pakistan time. API ceiling 2 seconds, document convergence ceiling 1 second; 45-second measured stages after HTTP warmup.
- [5-second run](https://github.com/hananshafay72442/Compose/actions/runs/46440642725): approximately 7:35–7:44 pm Pakistan time. API ceiling 5 seconds; 30-second measured stages after HTTP warmup. The 10-user stage stopped early on latency, as designed.

## API results, 5-second run

One session per simulated user rotated through workspace, message history, document details, resources, search and contribution Pulse. Each user requested a new operation roughly every 2–3 seconds when responses permitted. Response times include network latency from the GitHub-hosted generator to the site. Setup and authentication were sequential and excluded from performance samples.

| Active users | Measured requests | Successful | Median | p95 | Achieved requests/s | Result |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 10 | 10 | 2.69 s | 4.38 s | 0.31 | Passed 5-second ceiling |
| 5 | 57 | 57 | 2.54 s | 3.95 s | 1.74 | Passed 5-second ceiling |
| 10 | 39 | 39 | 3.29 s | 5.44 s | 2.84 | Stopped on latency |

The small samples and different endpoint mixes explain why five users' measured p95 was lower than one user's; this is not evidence that adding users improves performance. At 10 users search had a maximum observed response time of 6.11 seconds. The read workload's 5-second boundary is bracketed between the tested 5- and 10-user stages; counts 6–9 were not tested. No 20- or 50-user live capacity claim is supported by these runs.

The strict run had 16/16 successful read responses at one user, median 2.62 seconds and p95 4.06 seconds. Therefore it already missed the stricter 2-second target at baseline. A `largest_passing_stage` value of zero under that target does not mean the site supports zero users.

## Chat and documents

Chat used a real authenticated Socket.IO WebSocket, group subscription, message writes and invalidation reception. In the second run the private room contained 10 test members, with one active chat client. The measured steady-state message POST took 6.54 seconds and returned 201; reads also succeeded, and two invalidations were received across the stage. This exceeded the 5-second ceiling, so the ramp stopped before testing more chat clients. **A maximum concurrent-chat count was not established.** This is HTTP message-write latency, not measured end-to-end delivery latency.

Five document clients connected and synchronized initially in about 8.03 seconds. Three concurrent edit waves converged across all peers in roughly 2.08–2.53 seconds, exceeding the 1-second target, so the stage stopped. No disconnects were recorded. One document client verified saving, but its local echo timing is not remote synchronization latency.

The first harness's fixed post-edit persistence check did not verify every marker at the five-client stage. That does not establish permanent data loss. The delivered harness polls persistence for up to 20 seconds and reports single-client convergence percentiles as null. These reporting improvements were unit/syntax checked; the document phase was not rerun with those revisions. The observed five-peer convergence timings above remain measurements from the linked strict run.

## Cleanup and test quality

Both test rooms and all 15 GitHub-run temporary accounts were deleted. The strict report marks two deletions as client-side failures because its original 8-second timeout expired; Railway's application access logs subsequently recorded HTTP 200 for all five deletion operations. The second run allowed 30 seconds for setup/cleanup and explicitly confirmed all ten deletions. Two preliminary local-test accounts were also confirmed deleted by application access logs. Account deletion follows Compose's existing anonymization behavior, which can retain tombstones.

Six checks passed for percentile/error handling, stop decisions, and ensuring cleanup refuses unrelated room/account identities. The suite is now manual-only in GitHub Actions, with configurable caps, stage lengths and API thresholds. See [the test guide](capacity.md) and the raw [strict](../../backend/load_testing/results/2026-11-30/strict.json) and [5-second](../../backend/load_testing/results/2026-11-30/five-second.json) reports.

These are short synthetic tests of small private fixtures, not browser performance, production-scale datasets, a sustained soak, simultaneous login capacity, or large-file/provider/push workloads. CPU and memory did not appear to be the first constraint. Database/network waits or serialized request work are plausible causes of the low-load latency, but profiling is required to identify the cause. Establish an operating limit only after addressing baseline latency, repeating near the boundary with custom stages, and validating a candidate level with a longer soak.
