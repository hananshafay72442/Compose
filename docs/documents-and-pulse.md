# Documents and Contribution Pulse

Both modules are room-scoped. Run the existing Alembic migrations before using the new tables. Existing room access and archive rules apply.

## Documents
Create a document from a blank, proposal, minutes, study notes or report template. Add paragraph, heading, list, table or link blocks. Changes autosave; clients poll and use workspace notifications to refresh. Each block has a version, and concurrent stale edits receive HTTP 409 rather than silently overwriting saved text. Compare the latest text and choose a resolution. This is block-based collaboration, not a character-level CRDT. Drafts stay in the open editor; copy unsaved text before leaving. Named checkpoints preserve document content, and restoring creates a backup checkpoint. Comments can quote a passage, support replies and can be resolved. Print using the browser's print / Save as PDF option.

## Contribution Pulse
Filter the room's activity by member, period and contribution type. Current and longest streaks use distinct days in the configured room timezone. Credits are deduplicated: one per completed task, approved resource or video note, and one per member per document or board per day. GitHub credits are deduplicated by repository and commit SHA. Totals describe participation, not quality or grades. Tracking begins with recorded events after the feature is enabled; historical activity is not reconstructed.

A room administrator can configure a repository and timezone in Pulse. Create a GitHub push webhook using the generated payload URL and secret. Use application/json. Keep the secret private. The webhook checks its SHA-256 HMAC and repository name, then fetches each commit from GitHub to resolve the author to a linked room member. For a private repository, configure GITHUB_COMMIT_READ_TOKEN in the backend with narrowly scoped read access. Unlinked identities and bot accounts do not receive credit. The webhook rejects incomplete pushes; manually redeliver failed deliveries after addressing the error. Configure PUBLIC_APP_URL to the deployed app origin. Test with a small push after setup.

## Verification
Run the backend regression suite and frontend production build using the project's normal environment. Verify migrations, simultaneous document editing, checkpoint restoration, room authorization, contribution sources, webhook delivery and the mobile layout before release.
