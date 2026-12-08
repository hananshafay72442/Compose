# Room permissions and moderation: implementation notes

## Phase 1 (foundation)

This change centralizes existing capability decisions for chat (including scheduled
messages and forwarding through the existing group guard), uploads, the resource
library, groups, whiteboard REST and Socket.IO, video sharing/discussion, events
and deadlines. Existing membership checks, error messages, room settings, roles,
storage limits, approval rules, General chat exception, archive checks and
resource-specific authorization remain unchanged. No schema, frontend, or
deployment changes are made in this phase.

The capability keys are `upload_files`, `share_videos`, `whiteboard`,
`create_groups`, `create_events`, and `restricted_messages`. The events key
also applies to deadlines. The whiteboard key covers drawing and board management
where already authorized. Owner-only operations are explicitly outside this
capability list.

## Proposed precedence for subsequent phases

1. Verify authenticated active membership and room/resource scope.
2. Keep owner-only and other role-sensitive operations outside profile grants.
3. Evaluate existing room/group settings and the legacy individual chat restriction.
4. Apply the assigned profile, then an explicit individual allow/deny.
5. An archived room, hard-disabled feature, or active suspension cannot be bypassed.
6. Existing object-level authorization, file approval/storage limits, and other
   feature validation still apply.

The pure resolver has tests for precedence; it is intentionally not wired to
persistence until the storage and review endpoints can be implemented together.
A grant must never implicitly promote a member.

## Conservative product defaults for review

- Only owners define or edit profiles; owners can manage all non-owner members.
- Admins can review and moderate regular members within owner-defined limits;
  admins cannot change another admin or owner.
- Individual overrides use the six capability keys above.
- Suspension blocks participation/writes rather than removal or permanent data loss.
- Warnings are informational; no automatic penalties.
- Owners and authorized admins review permission requests; no duplicate pending
  requests. An explicit grant must not bypass a hard-disabled feature.
- Preserve General chat's existing exception unless a separate suspension policy
  explicitly changes it.

These are proposed defaults, not active product behavior.

## Remaining implementation and release gates

Profiles/assignment/overrides storage and endpoints; request lifecycle,
notifications and deduplication; warnings/suspension/restore, including active
sockets and scheduled jobs; member administration UI; audit history/filtering;
migration, deletion/leave/rejoin cleanup and regression coverage. Do not merge
the complete feature until backend/frontend builds, migration tests, existing
regressions and owner/admin/member direct API and socket tests pass.
