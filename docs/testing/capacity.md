# Railway capacity test

This test targets **https://createcompose.com** only. The $5 trial credit is a spending balance, not a concurrency allowance. Inspect Railway's actual service configuration and resource metrics for the run. Do not reuse Render figures.

## Run

From the repository root:

```bash
python -m venv .capacity-venv
# Linux/macOS; on Windows use .capacity-venv\Scripts\activate
source .capacity-venv/bin/activate
pip install -r backend/load_testing/capacity-requirements.txt
npm --prefix collaboration install --no-audit --no-fund
python -m unittest discover -s backend/load_testing -p test_capacity.py -v
python backend/load_testing/capacity.py --run-live --max-users 50 --seconds 60 --output capacity-results.json
```

Nothing runs from an ordinary application start or CI push. This is an explicit live test. It uses existing registration, password hashing, CSRF, permissions and normal sessions. It does **not** enable `FLASK_LOAD_TEST_AUTH`, alter OAuth, or change hosting resources. If verification is required, it refuses before creating accounts; use dedicated verified fixtures in a future extension rather than weakening production authentication.

The **Railway bounded capacity test** GitHub Actions workflow is manual-only (`workflow_dispatch`). Open Actions, select the workflow and choose **Run workflow**. Its inputs select the user cap, stage length, API latency ceiling and modes. The workflow defaults to ten users and a strict 2-second API ceiling to match the proposal; the Python CLI also defaults to the 2-second target. Select 5000 ms explicitly for separate limit-discovery runs. Every report records the chosen values. Trial credit is consumed by actual platform usage during the test; no service upgrade or paid resource is created.

## Workloads and pass criteria

| Mode | Activity | Passing stage |
| --- | --- | --- |
| http | One session per user; rotating workspace, message history, document details, resources, search, contribution Pulse | At most 1% failures; p95 at most 2 s |
| chat | The same HTTP workload plus a real authenticated Socket.IO WebSocket per user, group subscription, periodic message writes, invalidation reception | HTTP criteria plus successful connections and receipt of invalidations |
| documents | One Yjs/Hocuspocus connection per user; concurrent edit waves every 5 s, convergence across all peers, final HTTP persistence check | No authentication/disconnection failures; every wave converges; p95 convergence at most 1 s; edits persisted |

Stages are 1, 5, 10, 20, 30, 50, 75, 100 users, limited by `--max-users` (default 50). Each HTTP/chat stage warms up for 10 seconds then measures 60 seconds by default. Each user's request cycle is paced at 2–3 seconds, so the achieved request rate is shown with the result. This is a closed-loop test: a slow server reduces achieved throughput. Do not describe it as sustaining a fixed request rate.

The run uses a single private room with 20 seed messages and a proposal document. A fresh document is created per document stage. This is a shared-room fan-out scenario, not a representative copy of all production data. Registration/login are sequential fixture setup, not an authentication capacity benchmark. Small datasets may underestimate query costs for mature rooms.

HTTP times include client-to-server network latency. Summaries include all statuses and timeouts; 429 and 503 are failures for useful-capacity reporting, even when overload protection is intentional. A rolling 10-second window with at least 20 responses stops a workload when thresholds are breached. A failure stops the ramp for that mode; two failed independent health checks stop the entire run. Default upper budgets are 12,000 application requests (setup included) and 20 minutes, checked at request/stage boundaries; cleanup and the separate health probe are exempt. Document traffic is bounded by at most 100 peers, finite stage durations, and one edit per peer per 5-second wave. An individual in-flight operation may finish after a budget deadline.

Press Ctrl+C once for a graceful stop and cleanup. Temporary credentials are journaled to an owner-readable `*.private.json` file for recovery after interruption; never commit or share it. Normal completion removes this journal only if cleanup succeeds. Reports contain no passwords, cookies, or collaboration tickets. To recover after an interrupted local run, use `python backend/load_testing/capacity.py --run-live --cleanup-file capacity-results.private.json --output recovery-results.json`. This performs no registration/load and checks the unique account/room identities before deleting. An invalid login is recorded as `credentials_no_longer_valid`, not direct proof of database deletion. Do not issue broad database deletions. The existing account-deletion API may preserve anonymized tombstones. Setup and cleanup operations allow 30 seconds; measured requests allow 8 seconds.

## Interpretation

`largest_passing_stage` is a measured lower bound for each workload and this run's duration/data, **not** a maximum-user guarantee. The next failed stage brackets a performance threshold; repeat near that boundary, then use a 5-minute soak (`--seconds 300`) to validate a candidate operating level. Passing the cap means the limit was not reached. A chat connection failure is a functional/concurrency limit for that scenario, not evidence that the entire website supports only that many visitors. API-only and document modes can be run separately with `--modes http` or `--modes documents`.

One document client measures initial connection and persistence only; local Yjs echo is not remote convergence, so its convergence percentiles are null. With two or more clients, convergence requires every peer to have identical content containing every marker. Persistence is polled for up to 20 seconds after clients finish, allowing delayed server saves; failure means the markers were not verified within that window, not proof of permanent loss.

For a finer boundary, specify counts explicitly: `--stages 1,2,3,4,5 --max-users 5`. Raising only `--max-users` does not add intermediate stages. Use `--p95-ms 5000` for a separate 5-second limit-discovery pass; keep those results separate from the stricter 2-second target.

Before, during, and after the test record Railway CPU, memory, HTTP error rate, latency and deployment ID. Stop on restart/OOM, health failures, or a clearly saturated resource. Recheck `/api/health` and the original deployment ID afterward. Resource metrics can lag behind live requests. Keep a separate note of request timestamps and platform metric windows so observations are not mistaken for exact causal measurements.

Excluded: large uploads/downloads, browser paint and interaction, real Moellim/provider traffic, push/email delivery, long-term data growth, whiteboard operations, reconnect storms, simultaneous registration/login storms, and sustained multihour operation. The chat test counts invalidations and coalesces history refreshes into the next paced request; it does not prove one-to-one message delivery latency or issue an immediate refresh for every event. Test those separately before promising a full-product SLA.

## Isolated HTTP benchmark

The older localhost harness uses a disposable SQLite database. From backend, start `gunicorn --bind 127.0.0.1:5099 --workers 1 --threads 8 load_testing.server:app`, then run `python load_testing/run.py` in another terminal. Stop the fixture server afterward. It exercises 1, 5, 10 and 25 users but is not a Railway/TiDB measurement. Never retarget this fixture harness at production.

## Phase 4 — query regression guard

Contribution Pulse and room activity history resolve visible sources in batches, with one source query per represented content type instead of one per entry. Activity history retrieves actor names in the same query as audit records. Pulse aggregates timestamps without joining user profiles and retains timezone-aware historical streak calculations. Regression fixtures check 48 contributions (including pending, foreign, and missing references), activity pagination across 205 rows, and rejection of out-of-range filters. The tests measure query growth, not production latency.

The manual Railway workflow defaults to 10 users, 60 measured seconds per stage, a 2-second API p95 ceiling, and all three workloads. Its existing 1-second document convergence ceiling and safe-stop conditions remain unchanged. Verified test accounts or an approved isolated test deployment are required before a new live run can proceed when signup verification is enabled. Do not disable production verification or alter live user records for load testing. No new production capacity claim is made by this change.
