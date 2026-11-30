# Compose scalability testing

For a dedicated test deployment set `FLASK_LOAD_TEST_AUTH=true`. Google sign-in/linking and email verification are disabled while the flag is true; password registration is limited to reserved `loadtest-<name>@example.com` addresses. These accounts remain unverified. Existing password authentication, session checks, CSRF and Argon2 remain enabled. Do not use real emails for test signup. Google-only accounts cannot sign in with Google while enabled. Remove the variable (or set it to false) and restart to restore normal provider configuration. Do not delete Google or Gmail credentials.

## Local/CI checks
From backend, install requirements and run:
- `python -m unittest discover -s tests -p 'test_load_test_auth.py' -v`
- `python -m unittest discover -s tests -p 'test_performance_limits.py' -v`
- Start `COMPOSE_WEB_THREADS=8 gunicorn --bind 127.0.0.1:5099 --workers 1 --threads 8 load_testing.server:app` on an isolated development machine.
- In another terminal in backend run `python load_testing/run.py`.

The harness uses a disposable SQLite database with 27 synthetic accounts, 100 tasks and 100 documents. It verifies search throttling (429), recovery and isolation, then exercises workspace, search, resources and Pulse with 1, 5, 10 and 25 concurrent users. Output: status counts, p50/p95/max of successful requests, throughput and unexpected errors, per endpoint. Stop the server after tests. Never target public production with the script.

Current limits: search 10 burst / 30 per minute; Pulse and activity 8 / 30; resource listing 15 / 60; upload 6 / 15; download 8 / 30; three file preparation slots. These are per-account/per-process limits. Login has a global burst and a per-minute rate of 24, with an additional per-account limit. It waits up to five seconds for the single password verification slot. The harness paces sign-ins during setup.

Three failed password sign-ins trigger a 30-second cooldown for the submitted account. Further rounds of three failures raise the cooldown to 60 seconds, then 120 seconds. Successful password sign-in or 15 minutes without a failed guess clears the failure history. Active cooldowns return `429` with a `Retry-After` header.

The deployed launcher defaults to 112 Gunicorn threads. Up to 80 Socket.IO WebSockets or polls can occupy threads at once, leaving 32 threads for HTTP, including waiting sign-ins. One room tab can open multiple Socket.IO connections. If testing with a different Gunicorn thread count, set `COMPOSE_WEB_THREADS` to match it.

The harness covers HTTP. Measure capacity on an isolated staging instance with MySQL, representative data, and monitoring, including concurrent sign-ins, room subscriptions, and collaboration.
