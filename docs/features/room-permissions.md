# Room permission profiles and moderation

## Policy

Owner, Admin and Member remain existing roles. Profiles are separate and never
grant ownership, role promotion, room deletion, transfer, archive or admin
removal. New memberships have no assigned profile and inherit the legacy settings.
Member, Contributor and Moderator are templates; owners can edit them or create
their own. Contributor explicitly grants uploads. Moderator initially grants
warning and request review, not admin status. Owners may configure delegated
warning, review and suspension authority. Admins may manage ordinary members
and assign non-sensitive profiles; assigning profiles containing messaging or
moderation grants, or changing individual messaging access, remains owner-only.
No self-moderation or peer-admin moderation is allowed.

Capability keys: upload_files, share_videos, whiteboard, create_groups,
create_events (including deadlines), restricted_messages. Evaluation: verify
membership, resource scope and role-only rules; calculate room/group default;
apply assigned profile; apply explicit per-member allow/deny; enforce hard blocks.
Disabled messaging/video/whiteboard modes, disabled whiteboard availability,
archived rooms and current suspension cannot be bypassed. Uploads use the room
switch as the default rather than a hard block so selected contributors can
upload. Upload approval, quota and validation are independent. General chat
retains its legacy exception except during suspension/archive.

Warnings are informational. A suspension denies room writes, scheduled messages,
whiteboard commits/previews and new meeting admissions; existing local meeting
connections are revoked and collaborative documents are marked read-only.
Members retain read access and may leave/cancel their request. Leaving clears
grants but preserves any active suspension to prevent rejoin bypass. The expiry
timestamp is checked on each authorization; the background worker logs expiry.
Suspension lasts 1 minute to 30 days. Existing notifications use the room alert
system and respect existing notification preferences.

## Storage and UI

Migration 54a90c12fe31 adds three tables without changing existing room/member
columns. Profile configurations are room scoped; assignments/overrides/suspension
are member scoped; pending requests have a database unique constraint. Existing
audit rows record profile, request and moderation events. Membership removal and
account/room deletion clear new records. Downgrading removes only these tables.
Room settings → Member access provides My access, Members, Permission profiles,
Permission requests and history. The existing moderation audit log supports
member, actor, action and UTC date filters. Existing settings and queues remain.

## Verification

The [permission policy tests](../../backend/tests/test_room_permission_policy.py) and
[member access tests](../../backend/tests/test_member_access.py) cover
profiles, override precedence, upload approval, duplicate requests, review
authorization, notifications, role boundaries, General chat, suspension/expiry,
rejoining, direct event/deadline APIs and whiteboard socket writes. The regular
launch and dependency workflows exercise the rest of Compose. Production MySQL,
browser/mobile accessibility and multi-process socket behavior still require
manual staging verification.
