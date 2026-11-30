# Testing

From `backend`, after installing requirements, run:

```sh
python -m unittest discover -s tests -q
```

The suite uses disposable fixtures and includes permissions, CSRF, session behavior, room isolation, moderation, messages, events, notifications, university sync and migrations. New upload checks exercise file-type mismatches, durable download after the local directory disappears, and chunk removal. Tests with mocked providers do not establish live external delivery.

From `frontend`, run `npm ci --include=dev`, the Node tests in `tests/`, and `npm run build`. From `collaboration`, install dependencies and run `npm test` and `npm run build:client`.

The Launch checks workflow runs backend regressions and the frontend production build. The [capacity workflow](capacity.md) is manual-only and sends live traffic; do not confuse it with ordinary CI.

## Query scaling checks

`backend/tests/test_query_scaling.py` uses small disposable databases to check room-list counts and shared-item query growth. A history page containing 50 distinct shared folders must resolve them with one source query, and chat search must also batch its source lookups. Foreign-room, pending and missing sources remain hidden.

Room-list member counts are restricted to the signed-in user's rooms before aggregation. Workspace member lists fetch display and permission fields rather than complete account records. Shared resource previews omit resource bodies. Existing unique email indexes, cursor-paged message history and bounded connection pooling remain in place.

These regressions check query behavior and correctness, not latency with 100,000 accounts or sustained production capacity. No large synthetic dataset is needed to run them.

## Manual release checklist

- Two users in separate rooms cannot read each other's private content.
- A removed member loses socket and HTTP access.
- Login/logout, password changes, account deletion and session expiration behave correctly.
- A permitted upload downloads with identical bytes after a fresh application process.
- Documents converge and persist, and reconnects do not duplicate work.
- Reminder times, opt-out and cancellation are tested on actual devices.
- University syncing handles revoked credentials and duplicate personal/shared courses.
- Mobile layouts, keyboard focus, contrast and reduced motion are checked in browsers.
- Backup restoration is exercised against an isolated database.

See [dated capacity results](capacity-results.md) for measurements and their limits. Raw JSON belongs in the harness results folder or workflow artifacts, not among user guides.
