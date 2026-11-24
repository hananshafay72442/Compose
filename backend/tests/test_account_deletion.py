import unittest
from datetime import datetime
from time import time

from flask import g
from sqlalchemy import select

from app import create_app
from app.auth.services import hash_password, register_user
from app.extensions import db, socketio
from app.models import (
    Announcements, BoardElement, EventNotification, EventReminderPreference, Note,
    PushDelivery, PushSubscription, Recording, Room, RoomDeadline, RoomEvent,
    RoomGroup, RoomMember, RoomMessage, User, UserSettings, VisualComment, VisualPin,
)
from app.models.email_verification import EmailVerification


class AccountDeletionTest(unittest.TestCase):
    email = "owner@example.com"
    password = "compose-test-password"

    def setUp(self):
        class Config:
            TESTING = True
            SECRET_KEY = "account-deletion-test"
            SQLALCHEMY_DATABASE_URI = "sqlite://"

        self.app = create_app(Config)
        self.context = self.app.app_context()
        self.context.push()
        self.addCleanup(self.context.pop)
        self.addCleanup(db.engine.dispose)
        self.addCleanup(db.session.remove)
        with db.engine.connect() as connection:
            connection.exec_driver_sql("PRAGMA foreign_keys=ON")
        db.create_all()
        db.session.add_all([
            User(id=1, name="Owner", email=self.email, bio="Private bio",
                 google_sub="test-subject", password_hash=hash_password(self.password)),
            User(id=2, name="Member", email="member@example.com"),
            User(id=3, name="Admin", email="admin@example.com"),
        ])
        db.session.commit()
        self.client = self.app.test_client()

    def csrf(self, client):
        g.pop("csrf_token", None)
        return {"X-CSRFToken": client.get("/api/auth/csrf").json["csrf_token"]}

    def login(self):
        return self.client.post("/api/auth/login", headers=self.csrf(self.client),
                                json={"email": self.email, "password": self.password})

    def remove_account(self, confirmation="DELETE"):
        return self.client.delete("/api/account", headers=self.csrf(self.client),
                                  json={"confirmation": confirmation})

    def test_requires_csrf_recent_sign_in_and_confirmation(self):
        self.assertEqual(self.remove_account().status_code, 401)
        self.assertEqual(self.login().status_code, 200)
        self.assertTrue(self.client.get("/api/account").json["user"]["recentlyAuthenticated"])
        self.assertEqual(self.client.delete("/api/account", json={"confirmation": "DELETE"}).status_code, 400)
        self.assertEqual(self.remove_account("delete").status_code, 400)
        with self.client.session_transaction() as session:
            session["authenticated_at"] = int(time()) - 601
        self.assertFalse(self.client.get("/api/account").json["user"]["recentlyAuthenticated"])
        denied = self.remove_account()
        self.assertEqual(denied.status_code, 403)
        self.assertEqual(denied.json["error"], "Sign in again to delete your account.")
        self.assertIsNotNone(db.session.get(User, 1))

    def test_deletes_account_transfers_rooms_and_preserves_contributions(self):
        now = datetime(2026, 11, 24, 12)
        db.session.add_all([
            Room(id=1, token="111111", room_name="Team", owner_id=1),
            Room(id=2, token="222222", room_name="Pair", owner_id=1),
            Room(id=3, token="333333", room_name="Solo", owner_id=1),
        ])
        db.session.flush()
        db.session.add_all([
            RoomMember(room_id=1, user_id=1), RoomMember(room_id=2, user_id=1),
            RoomMember(room_id=3, user_id=1),
            RoomMember(room_id=1, user_id=2, joined_at=now),
            RoomMember(room_id=1, user_id=3, role="admin"),
            RoomMember(room_id=2, user_id=2),
            RoomGroup(id=1, room_id=1, name="General"),
            VisualPin(id=1, room_id=1, creator_id=1, kind="note", lane="ideas",
                      color="lilac", position=0, content={"title": "Idea"}),
            RoomEvent(id=1, room_id=1, creator_id=1, title="Meeting", starts_at=now),
            Recording(id=1, room_id=1, shared_by=1, external_id="video"),
            UserSettings(user_id=1),
            PushSubscription(id=1, user_id=1, endpoint_hash="hash", endpoint="https://example.com/push",
                             p256dh="key", auth="token"),
            EmailVerification(email=self.email, token_hash="hash", sent_at=now, expires_at=now),
        ])
        db.session.flush()
        db.session.add_all([
            Announcements(id=1, room_id=1, creator_id=1, title="Update", announcement="Content"),
            BoardElement(id=1, room_id=1, author_id=1, action_key="stroke", element={}),
            Note(id=1, recording_id=1, author_id=1, author_name="Owner", content="Note"),
            RoomDeadline(id=1, room_id=1, creator_id=1, title="Deadline", due_at=now),
            RoomMessage(id=1, room_id=1, group_id=1, sender_id=1, kind="text", body="Hello"),
            VisualComment(id=1, pin_id=1, author_id=1, body="Comment", mentions=[]),
            EventReminderPreference(event_id=1, user_id=1, minutes=30),
            EventNotification(id=1, event_id=1, user_id=1, event_version=1, kind="created"),
            EventNotification(id=2, event_id=1, user_id=2, event_version=1, kind="created"),
        ])
        db.session.flush()
        db.session.add(PushDelivery(id=1, notification_id=1, subscription_id=1))
        db.session.commit()

        self.assertEqual(self.login().status_code, 200)
        other_device = self.app.test_client()
        with other_device.session_transaction() as session:
            session["user_id"] = 1
        socket = socketio.test_client(self.app, flask_test_client=other_device,
                                     auth={"csrfToken": self.csrf(other_device)["X-CSRFToken"]})
        self.assertTrue(socket.is_connected())
        self.addCleanup(lambda: socket.disconnect() if socket.is_connected() else None)
        response = self.remove_account()
        self.assertEqual(response.status_code, 200, response.json)
        self.assertEqual(response.json, {"deleted": True})
        self.assertFalse(socket.is_connected())
        self.assertEqual(self.client.get("/api/account").status_code, 401)
        self.assertEqual(other_device.get("/api/auth/me").status_code, 401)
        self.assertEqual(self.login().status_code, 401)

        self.assertIsNone(db.session.get(User, 1))
        solo_room = db.session.get(Room, 3)
        archive = db.session.get(User, solo_room.owner_id)
        self.assertEqual(archive.name, "Deleted account")
        self.assertTrue(archive.email.endswith("@deleted.invalid"))
        self.assertIsNone(archive.google_sub)
        self.assertIsNone(archive.password_hash)
        self.assertFalse(solo_room.allow_joining)
        self.assertEqual(db.session.get(Room, 1).owner_id, 3)
        self.assertEqual(db.session.get(Room, 2).owner_id, 2)
        self.assertIsNotNone(db.session.get(RoomMember, (1, 2)))
        for model, key in (
            (RoomMember, (1, 1)), (UserSettings, 1), (EventReminderPreference, (1, 1)),
            (EventNotification, 1), (PushSubscription, 1), (PushDelivery, 1),
            (EmailVerification, self.email),
        ):
            with self.subTest(model=model):
                self.assertIsNone(db.session.get(model, key))
        self.assertIsNotNone(db.session.get(EventNotification, 2))
        for model, author_column in (
            (Announcements, "creator_id"), (BoardElement, "author_id"), (Note, "author_id"),
            (Recording, "shared_by"), (RoomDeadline, "creator_id"), (RoomEvent, "creator_id"),
            (RoomMessage, "sender_id"), (VisualComment, "author_id"), (VisualPin, "creator_id"),
        ):
            with self.subTest(model=model):
                self.assertEqual(getattr(db.session.get(model, 1), author_column), archive.id)
        self.assertEqual(db.session.get(Note, 1).author_name, "Deleted account")
        self.assertEqual(db.session.get(RoomMessage, 1).to_dict()["senderName"], "Deleted account")
        replacement = register_user(name="New Account", email=self.email, password=self.password)
        self.assertNotEqual(replacement.id, 1)
        self.assertIsNone(db.session.scalar(select(User).where(User.google_sub == "test-subject")))
