# Library, search, activity and administration

Resources are room-scoped notes, links and files. Files are stored in bounded database chunks so new library uploads survive app restarts; the existing chat upload storage is unchanged. Apply migrations before using the library. Room upload quotas include library bytes. Pending/rejected resource records are visible only to their author and room moderators; rejected files cannot be downloaded. Version labels are editable metadata, not full revision history. Resource links use room work-source authorization.

Search indexes permitted published library resources, shared files, discussions, tasks, deadlines, video notes and announcements using database queries. Topic filters apply to folders/tags, discussion group, task category or recording title. Document search/linking requires the future collaborative editor. Activity is recorded prospectively for resource changes, file uploads, tasks/assignments and deadlines; private or removed sources are omitted from the member feed. Room moderation retains the restricted audit log.

Platform administration is disabled by default. Set PLATFORM_ADMIN_USER_IDS to a comma-separated list of verified internal user IDs on the backend. Access it from Profile or /dashboard/administration. The API allows only explicit abuse reports and archived-room metadata, not arbitrary private room content. Sensitive operations require recent authentication and a reason, and are audited. No admin is automatically granted room membership. Backups and disaster recovery still require infrastructure verification.

Run backend tests and the frontend build before deployment; apply flask db upgrade. No new Google permissions are needed.
