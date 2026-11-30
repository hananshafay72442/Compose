# Workspaces and tools

## Rooms and conversations

Users create rooms or join by invitation. Room owners manage ownership and administrator roles. Room/group settings control messaging, uploads and other tools; membership checks apply to private APIs. Leaving or removal revokes access to room channels. Owners transfer ownership or delete the room instead of leaving directly.

Messages support replies, editing within the allowed window, reactions, forwarding, scheduling and file attachments. Scheduled sends recheck permissions. Socket notifications tell clients to refresh authorized data; they do not replace API access checks.

Uploads are limited to 10 MiB and the room quota. Supported types are PDF, Office documents, PNG/JPEG images and TXT/CSV. New chat files are stored transactionally in database chunks. Legacy local files remain downloadable only where the actual files still exist. Missing files from old ephemeral containers cannot be reconstructed from metadata.

Both upload paths check format signatures or Office ZIP structure, size and text content as applicable. Office macro-enabled ZIP content is rejected. These are format checks, not an antivirus guarantee. Downloads use attachment disposition and `nosniff`.

## Shared tools

- **Documents:** templates, live editing, comments, named checkpoints and restoration. Verify that changes are saved before closing or restoring.
- **Whiteboard:** shared drawing with room permissions and persistent actions.
- **Video workbench:** YouTube recordings, timestamped notes and related discussion/tasks.
- **Resource Library:** nested folders, notes, links, files, bookmarks, search and copy/move/delete operations. Moderation can hold uploads pending approval.
- **Contribution Pulse:** recorded contributions and streaks by room timezone. Counts describe participation, not quality or grades. Historical work is not automatically reconstructed.

GitHub contribution integration requires a room-configured repository and webhook secret. Keep webhook secrets private; private repository reads need narrowly scoped access. Consult the code and regression tests for exact endpoint contracts rather than relying on old implementation change logs.
