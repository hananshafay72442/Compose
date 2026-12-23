# Workspaces and tools

## Deadline completion and reminders

Every member can use **Done** on a deadline card to finish it for themselves, then **Undo** from the completed view. University work can also be marked done locally; this does not submit work to Moellim. Room creators/admins retain a separate **Complete for room** action. Room-shared university deadlines expose an external platform link.

Settings provides a chosen reminder time plus independent switches for a 15-minute alert and a due-time alert. Matching 15-minute reminders are combined. Finished work, changed dates, disabled preferences, muted rooms and revoked memberships are checked again before push delivery. A due-time alert means the due time has arrived; it does not complete the work.

The background worker scans approximately every 30 seconds. Device notifications also require browser permission, a registered device subscription and browser alerts enabled; push-provider and operating-system scheduling can add delay. Automated tests use controlled timestamps and mock push delivery, not a real device notification tray.

## Rooms and conversations

Users create rooms or join by invitation. Room owners manage ownership and administrator roles. Room/group settings control messaging, uploads and other tools; membership checks apply to private APIs. Leaving or removal revokes access to room channels. Owners transfer ownership or delete the room instead of leaving directly.

Messages support replies, editing within the allowed window, reactions, forwarding, scheduling, mentions and file attachments. Room announcements and deadline cards surface important updates. Global Search (Ctrl+K or Cmd+K) searches eligible content across your rooms. Scheduled sends recheck permissions. Socket notifications tell clients to refresh authorized data; they do not replace API access checks.

Uploads are limited to 10 MiB and the room quota. Supported types are PDF, Office documents, PNG/JPEG images and TXT/CSV. New chat files are stored transactionally in database chunks. Legacy local files remain downloadable only where the actual files still exist. Missing files from old ephemeral containers cannot be reconstructed from metadata.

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

In a University Room, open **Tools → GPA calculator** and choose Semester 1–8. Select **Set as current** to make that semester open by default for you in this room. The calculator starts on Semester 1 until you choose a different default. Browsing another semester leaves your current semester unchanged.

Owners and admins can use **Room courses** to set its shared course names and credit hours. **Grading rules** applies to all semesters and supports either a deduction per mark or fixed points per grade.

Use **−** or **+** to adjust credits by one hour, or type the credit hours directly. Enter marks out of 100. **Add course** and the remove button change only your own list. Marks and personal courses save privately with your room membership. Removing a room course from your list clears its mark. You can restore the course under **Removed room courses**. If an admin removes a shared course you have already graded, it stays on your private list. Leaving the room or losing membership deletes your private calculation for that room.

Each course contributes its grade points multiplied by its credit hours. **Semester GPA** divides the total by graded credit hours for the chosen semester. **CGPA** uses all graded courses across semesters. Blank marks are skipped and zero marks count. For example, 78 marks in a three-credit course and 90 in a one-credit course give (3.8 × 3 + 4 × 1) ÷ 4 = 3.85 under the default rules.
