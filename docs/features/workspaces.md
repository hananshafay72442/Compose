# Workspaces and tools

## Deadline completion and reminders

Every member can use **Done** on a deadline card to finish it for themselves, then **Undo** from the completed view. University work can also be marked done locally; this does not submit work to Moellim. Room creators/admins retain a separate **Complete for room** action. Room-shared university deadlines expose an external platform link.

Settings provides a chosen reminder time plus independent switches for a 15-minute alert and a due-time alert. Matching 15-minute reminders are combined. Finished work, changed dates, disabled preferences, muted rooms and revoked memberships are checked again before push delivery. A due-time alert means the due time has arrived; it does not complete the work.

The background worker scans approximately every 30 seconds. Device notifications also require browser permission, a registered device subscription and browser alerts enabled; push-provider and operating-system scheduling can add delay. Automated tests use controlled timestamps and mock push delivery, not a real device notification tray.

## Rooms and conversations

Users create rooms or join by invitation. Room owners manage ownership and administrator roles. Room/group settings control messaging, uploads and other tools; membership checks apply to private APIs. Leaving or removal revokes access to room channels. Owners transfer ownership or delete the room instead of leaving directly.

Messages support replies, editing within the allowed window, reactions, forwarding, scheduling, mentions and file attachments. Room announcements and deadline cards surface important updates. Global Search (Ctrl+K or Cmd+K) searches eligible content across your rooms. Scheduled sends recheck permissions. Socket notifications tell clients to refresh authorized data; they do not replace API access checks.

One check means the message was sent. Two blue checks mean at least one other current room member has seen it. Tap the time or checks on a message you sent, or choose **Seen by** from its menu, to see readers and first-view times. Only the sender can open this list. A view is recorded when the message stays visible in a focused chat. Opening a notification or loading older history alone does not count. Views before this feature was enabled cannot be recovered.

Chat and Resource Library uploads allow up to 25 MiB per file, subject to the remaining room storage quota. Both accept PDF, Office documents, PNG/JPEG images and TXT/CSV. The library also accepts supported source code files. Each upload is stored in 512 KiB database chunks in one transaction. Legacy local files remain downloadable only where the actual files still exist. Missing files from old ephemeral containers cannot be reconstructed from metadata.

Both upload paths check format signatures or Office ZIP structure, size and text content as applicable. Office macro-enabled ZIP content is rejected. These are format checks, not an antivirus guarantee. Downloads use attachment disposition and `nosniff`.

## Shared tools

[Write equations in Video Workbench and Live Documents](equations.md) with **Alt + =**, UnicodeMath or LaTeX.

- **Documents** offer templates, live editing, comments, named checkpoints and restoration. Verify that changes are saved before closing or restoring.
- **Visual Board** pins references and ideas for a room.
- Use **Tasks** to assign and track work.
- **Whiteboard** supports shared drawing with room permissions and persistent actions.
- **Video Workbench** brings YouTube recordings together with timestamped notes and related discussion/tasks.
- **Resource Library** supports nested folders, notes, links, files, bookmarks, search and copy/move/delete operations. It defaults to **Name A–Z**, with pinned resources first and numbered titles in natural order (`Lecture 2.pdf` before `Lecture 10.pdf`). Click a PDF card to open it in a new browser tab or choose **Download** to save a copy. Moderation can hold uploads pending approval.
- **Contribution Pulse** shows recorded contributions and streaks by room timezone. Counts describe participation, not quality or grades. Historical work is not automatically reconstructed.

Room owners and admins can connect a repository for GitHub contributions. See the [GitHub App guide](../operations/github-app.md) for setup and the [meeting guide](meetings.md) for live calls and board options.

## University GPA calculator

In a University Room, open **Tools → GPA calculator**. The calculator opens on the room’s current semester, initially Semester 1. You can browse semesters 1–8 without changing that default. Select **Set as current** to open a different semester just for you, or **Use room default** to follow the room again.

Owners and admins can set **Room’s current semester** under **Room courses** and edit shared courses for the semester they’re viewing. **Copy my courses** adds personal courses from all semesters to a draft, skipping courses already listed for the same semester. Review names and credits and remove any unwanted rows before choosing **Save for room**. Marks stay private. **Cancel** discards the draft.

Owners and admins can change **Grading rules** for all semesters using either a deduction per mark or fixed points per grade.

Under **My courses**, add a course or select its pencil to edit its name and credits for yourself. Editing keeps your mark. Select **Use room name and credits** to undo a personal change to a shared course. Use **−** or **+** to adjust credits by one hour, or type the credit hours directly. Enter marks out of 100.

On mobile, open the pencil to find the remove button. Removing a room course from your list clears its mark. You can restore the course under **Removed room courses**. If an admin removes a shared course you have already graded, it stays on your private list. Leaving the room or losing membership deletes your private calculation for that room.

Each course contributes its grade points multiplied by its credit hours. **Semester GPA** divides the total by graded credit hours for the chosen semester. **CGPA** uses all graded courses across semesters. Blank marks are skipped and zero marks count. For example, 78 marks in a three-credit course and 90 in a one-credit course give (3.8 × 3 + 4 × 1) ÷ 4 = 3.85 under the default rules.
