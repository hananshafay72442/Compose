# Room events and deadlines

Rooms now have two independent features:

- **Events** are scheduled meetings or activities with a start time, duration, location, and the existing event reminder system.
- **Deadlines** track work due by a particular date and time, with a title, optional details, and active/completed status.

The Overview offers **+ Event** and **+ Deadline** separately. The room navigation has separate Events and Deadlines pages. Open a deadline to see its details and actions. Its creator or a room owner/admin can edit, complete, reopen, or delete it. Any current room member can add a deadline; event creation restrictions continue to apply only to events.

Deadlines are saved in the new `room_deadlines` table. Existing events and recording tasks are preserved and are not converted into deadlines. Deadlines do not generate event notifications or event reminders.

## Database update

The migration is `f06d3241e537`, following `5dcc74b79da3`. The existing Docker startup runs `flask --app wsgi db upgrade` before serving the new build. For a local checkout, run from the backend virtual environment:

```sh
python -m flask --app wsgi db upgrade
```

No new dependencies are required. Dates are stored as UTC and displayed in the account's selected timezone. The editor accepts dates in the browser's local timezone and identifies that timezone beside the input. New due dates must be in the future and within five years; existing overdue deadlines can still be edited, completed, or reopened.

## API

All endpoints require the existing session authentication, room membership, and CSRF protection for writes. JSON responses are private and uncached.

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/rooms/<room_id>/deadlines` | List active deadlines, ordered by due time |
| POST | `/api/rooms/<room_id>/deadlines` | Create from `title`, optional `description`, and timezone-aware `dueAt` |
| PATCH | `/api/rooms/<room_id>/deadlines/<id>` | Edit fields or set boolean `completed` |
| DELETE | `/api/rooms/<room_id>/deadlines/<id>` | Delete an authorized deadline |

GET supports `completed=true`, `limit=1..100`, and `offset=0..10000`, returning `deadlines`, `canCreate`, and `nextOffset`. Each deadline includes `id`, `roomId`, `title`, `description`, `dueAt`, `completed`, `completedAt`, and `canEdit`. Changing a deadline cannot mutate an event. Lists refresh when revisited, when the tab becomes visible, and every 30 seconds while visible.

## Validation

The backend tests cover separate persistence, CRUD/completion, membership and cross-room isolation, creator/admin permissions, input types, timezones, CSRF, pagination, and migration upgrade/downgrade while preserving events. Frontend interactions were checked with sample API responses, including separate forms/endpoints and preserving drafts after errors. Live browser layout verification was unavailable.
