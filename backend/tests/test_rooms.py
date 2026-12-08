import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from flask import g
from flask_migrate import downgrade, upgrade
from sqlalchemy import inspect, select

from app import create_app
from app.extensions import db, socketio
from app.models import Room, RoomMember, User


class RoomsTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        class Config:
            TESTING = True
            SECRET_KEY = "room-test-key"
            SQLALCHEMY_DATABASE_URI = "sqlite:///" + str(Path(self.temp.name) / "rooms.db")
            SQLALCHEMY_TRACK_MODIFICATIONS = False
        self.app = create_app(Config)
        self.context = self.app.app_context()
        self.context.push()
        self.migrations = str(Path(__file__).resolve().parents[1] / "migrations")
        upgrade(directory=self.migrations)
        db.session.add_all([
            User(name="Owner", email="owner@example.com", password_hash="unused"),
            User(name="Member", email="member@example.com", password_hash="unused"),
        ])
        db.session.commit()
        self.client = self.app.test_client()
        self.sign_in(1)

    def tearDown(self):
        db.session.remove()
        db.engine.dispose()
        self.context.pop()
        self.temp.cleanup()

    def sign_in(self, user_id):
        with self.client.session_transaction() as session:
            session.clear()
            session["user_id"] = user_id

    def post(self, path, data):
        g.pop("csrf_token", None)
        csrf = self.client.get("/api/auth/csrf").json["csrf_token"]
        return self.client.post(path, json=data, headers={"X-CSRFToken": csrf})

    def create(self, **fields):
        return self.post("/api/room", {
            "roomName": "Compose team", "description": "Our project", "preset": "project", **fields,
        })

    def test_create_list_join_and_persistence(self):
        response = self.create()
        self.assertEqual(response.status_code, 201)
        room = response.json
        self.assertRegex(room["token"], r"^[1-9][0-9]{5}$")
        self.assertEqual(room["memberCount"], 1)
        self.assertTrue(room["isOwner"])
        self.assertEqual(self.client.get("/api/room").json["rooms"], [
            {**room, "activeMembers": {"count": 0, "members": []}},
        ])
        self.sign_in(2)
        self.assertEqual(self.client.get("/api/room").json["rooms"], [])
        self.assertEqual(self.client.get("/api/room/" + room["token"]).status_code, 404)
        joined = self.post("/api/room/join", {"token": room["token"]})
        self.assertEqual(joined.status_code, 200)
        self.assertEqual(joined.json["memberCount"], 2)
        self.assertFalse(joined.json["isOwner"])
        self.assertEqual(self.post("/api/room/join", {"token": room["token"]}).json["memberCount"], 2)
        self.assertEqual(len(self.client.get("/api/room").json["rooms"]), 1)
        other_app = create_app(type("Config", (), {
            "TESTING": True, "SECRET_KEY": "room-test-key",
            "SQLALCHEMY_DATABASE_URI": self.app.config["SQLALCHEMY_DATABASE_URI"],
        }))
        other = other_app.test_client()
        with other.session_transaction() as session:
            session["user_id"] = 1
        self.assertEqual(other.get("/api/room/" + room["token"]).json["memberCount"], 2)

    def test_room_preview_counts_connected_members_once_and_caps_avatars(self):
        token = self.create().json["token"]
        db.session.get(User, 1).avatar = "portrait-1"
        db.session.add_all([
            User(name="Guest", email="guest@example.com", password_hash="unused"),
            User(name="Visitor", email="visitor@example.com", password_hash="unused"),
        ])
        db.session.commit()

        def connect(user_id):
            self.sign_in(user_id)
            g.pop("csrf_token", None)
            csrf = self.client.get("/api/auth/csrf").json["csrf_token"]
            sock = socketio.test_client(
                self.app, flask_test_client=self.client, auth={"csrfToken": csrf},
            )
            self.addCleanup(lambda: sock.disconnect() if sock.is_connected() else None)
            self.assertTrue(sock.is_connected())
            return sock

        for user_id in (2, 3):
            self.sign_in(user_id)
            self.assertEqual(self.post("/api/room/join", {"token": token}).status_code, 200)

        owner, owner_tab, member, guest, visitor = (
            connect(user_id) for user_id in (1, 1, 2, 3, 4)
        )
        self.assertFalse(visitor.emit("room:join", {"token": token}, callback=True)["ok"])
        self.assertEqual(self.client.get("/api/room").json["rooms"], [])
        self.sign_in(1)

        def preview():
            return self.client.get("/api/room").json["rooms"][0]["activeMembers"]

        self.assertEqual(preview(), {"count": 0, "members": []})
        for sock in (owner, owner_tab, member, guest):
            self.assertTrue(sock.emit("room:join", {"token": token}, callback=True)["ok"])
        members = [
            {"id": 1, "name": "Owner", "avatar": "portrait-1"},
            {"id": 2, "name": "Member", "avatar": None},
        ]
        self.assertEqual(preview(), {"count": 3, "members": members})
        owner.disconnect()
        self.assertEqual(preview(), {"count": 3, "members": members})
        owner_tab.disconnect()
        self.assertEqual(preview(), {"count": 2, "members": [
            members[1], {"id": 3, "name": "Guest", "avatar": None},
        ]})

    def test_authentication_and_csrf(self):
        self.assertEqual(self.client.post("/api/room", json={"roomName": "test"}).status_code, 400)
        self.assertEqual(self.client.post("/api/room/join", json={"token": "123456"}).status_code, 400)
        with self.client.session_transaction() as session:
            session.clear()
        for path in ["/api/room", "/api/room/123456"]:
            self.assertEqual(self.client.get(path).status_code, 401)
        self.assertEqual(self.create().status_code, 401)
        self.assertEqual(self.post("/api/room/join", {"token": "123456"}).status_code, 401)
        self.sign_in(999)
        self.assertEqual(self.client.get("/api/room").status_code, 401)

    def test_validation_and_missing_room(self):
        for fields in [
            {"roomName": "  "}, {"roomName": "x" * 61}, {"description": "x" * 201},
            {"preset": "other"}, {"roomName": []}, {"description": False}, {"preset": {}},
        ]:
            with self.subTest(fields=fields):
                self.assertEqual(self.create(**fields).status_code, 400)
        self.assertEqual(self.post("/api/room", []).status_code, 400)
        for token in ["", "12345", "1234567", "abcdef", 123456, "１２３４５６"]:
            self.assertEqual(self.post("/api/room/join", {"token": token}).status_code, 400)
        self.assertEqual(self.post("/api/room/join", {"token": "999999"}).status_code, 404)
        self.assertEqual(db.session.scalars(select(Room)).all(), [])

    def test_trimming_and_default_preset(self):
        room = self.post("/api/room", {"roomName": "  Compose  "}).json
        self.assertEqual(room["roomName"], "Compose")
        self.assertEqual(room["description"], "")
        self.assertEqual(room["preset"], "university")
        self.assertEqual(self.client.get("/api/room").headers["Cache-Control"], "no-store")

    def test_unique_token_retry(self):
        with patch("app.rooms.services.secrets.randbelow", side_effect=[0, 0, 1]):
            first = self.create().json
            second = self.create().json
        self.assertEqual(first["token"], "100000")
        self.assertEqual(second["token"], "100001")
        self.assertEqual(len(db.session.scalars(select(RoomMember)).all()), 2)

    def test_migration_matches_models_and_reverses(self):
        self.create()
        from alembic.autogenerate import compare_metadata
        from alembic.migration import MigrationContext
        with db.engine.connect() as connection:
            self.assertEqual(compare_metadata(MigrationContext.configure(connection), db.metadata), [])
        downgrade(revision="a991eca8574d", directory=self.migrations)
        self.assertEqual(set(inspect(db.engine).get_table_names()), {"users", "alembic_version"})
        self.assertEqual(db.session.scalar(select(User.name).where(User.id == 1)), "Owner")
        upgrade(directory=self.migrations)
        self.assertIn("room_members", inspect(db.engine).get_table_names())


if __name__ == "__main__":
    unittest.main()
