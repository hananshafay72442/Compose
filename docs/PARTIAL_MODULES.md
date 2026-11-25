# Library, search, activity and administration

Resources are room-scoped notes, links and files. Files are stored in bounded database chunks so new library uploads survive app restarts; the existing chat upload storage is unchanged. Apply migrations before using the library. Room upload quotas include library bytes. Pending/rejected resource records are visible only to their author and room moderators; rejected files cannot be downloaded. Version labels are editable metadata, not full revision history. Resource links use room work-source authorization.

Search indexes permitted published library resources, shared files, discussions, tasks, deadlines, video notes and announcements using database queries. Topic filters apply to folders/tags, discussion group, task category or recording title. Document search/linking requires the future collaborative editor. Activity is recorded prospectively for resource changes, file uploads, tasks/assignments and deadlines; private or removed sources are omitted from the member feed. Room moderation retains the restricted audit log.

Administration is room-scoped only. Room owners manage ownership, administrators and archiving/restoration; room administrators and owners manage member permissions, submissions, reports and the moderation audit log under existing room permission rules. Regular members have no moderation authority. No global administrator role or environment allowlist is required. Backups and disaster recovery still require infrastructure verification.

Run backend tests and the frontend build before deployment; apply flask db upgrade. No new Google permissions are needed.
