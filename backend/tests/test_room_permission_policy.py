from itertools import product
from types import SimpleNamespace
from unittest import TestCase

from app.rooms.permission_policy import (
    CAPABILITIES, MODERATORS, mode_allows, resolve_permission, room_permission,
)


class RoomPermissionPolicyTest(TestCase):
    def test_room_modes_match_existing_role_boundaries(self):
        for role, mode in product(("owner", "admin", "member"), ("all", "admins", "disabled", "inherit")):
            expected = mode != "disabled" and (mode != "admins" or role in {"owner", "admin"})
            with self.subTest(role=role, mode=mode):
                self.assertEqual(mode_allows(mode, role), expected)
                room = SimpleNamespace(video_sharing_mode=mode, whiteboard_mode=mode)
                for capability in ("share_videos", "whiteboard"):
                    self.assertEqual(room_permission(room, role, capability), expected)

    def test_upload_group_and_event_defaults_preserved(self):
        for role, enabled, event_mode in product(("owner", "admin", "member"), (False, True), ("all", "admins")):
            room = SimpleNamespace(allow_uploads=enabled, members_can_create_groups=enabled,
                                   event_creation_mode=event_mode)
            with self.subTest(role=role, enabled=enabled, event_mode=event_mode):
                self.assertEqual(room_permission(room, role, "upload_files"), enabled)
                self.assertEqual(room_permission(room, role, "create_groups"), enabled or role in MODERATORS)
                self.assertEqual(room_permission(room, role, "create_events"), event_mode == "all" or role in MODERATORS)

    def test_restricted_messages_require_both_modes_and_member_access(self):
        for role, room_mode, group_mode, can_message in product(
                ("owner", "admin", "member"), ("all", "admins", "disabled"),
                ("inherit", "all", "admins", "disabled"), (False, True)):
            room = SimpleNamespace(messaging_mode=room_mode)
            member = SimpleNamespace(can_message=can_message)
            expected = can_message and not any(
                mode == "disabled" or (mode == "admins" and role == "member")
                for mode in (room_mode, group_mode))
            with self.subTest(role=role, room_mode=room_mode, group_mode=group_mode, can_message=can_message):
                self.assertEqual(room_permission(room, role, "restricted_messages",
                                                member=member, group_mode=group_mode), expected)

    def test_no_implicit_owner_only_or_unknown_capability(self):
        room = SimpleNamespace()
        for role in ("owner", "admin", "member"):
            for capability in ("transfer_ownership", "archive_room", "promote_admin", "remove_admin", "unknown"):
                self.assertNotIn(capability, CAPABILITIES)
                self.assertFalse(room_permission(room, role, capability))

    def test_future_precedence_denial_and_hard_blocks(self):
        for inherited, profile, override, suspended, hard_block in product(
                (False, True), (None, False, True), (None, False, True), (False, True), (False, True)):
            expected = False if suspended or hard_block else (
                override if override is not None else profile if profile is not None else inherited)
            self.assertEqual(resolve_permission(inherited, profile=profile, override=override,
                                               suspended=suspended, hard_block=hard_block), expected)
        with self.assertRaises(ValueError):
            resolve_permission(False, override="allow")
