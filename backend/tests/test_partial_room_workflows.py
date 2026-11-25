from datetime import datetime, timedelta, timezone
from unittest import TestCase
from unittest.mock import Mock, patch
from uuid import uuid4

from app.auth.services import hash_password
from app.extensions import db, socketio
from app.models import User
import test_messaging as fixtures


class RoomWorkflowTest(TestCase):
    sign_in = fixtures.MessagingTest.sign_in
    headers = fixtures.MessagingTest.headers
    write = fixtures.MessagingTest.write
    settings = fixtures.MessagingTest.settings
    send = fixtures.MessagingTest.send
    upload = fixtures.MessagingTest.upload

    def setUp(self):
        fixtures.MessagingTest.setUp(self)
        self.sockets = []

    def tearDown(self):
        for client in self.sockets:
            if client.is_connected():
                client.disconnect()
        fixtures.MessagingTest.tearDown(self)

    def test_rotating_invitation_revokes_old_code_without_changing_the_room_url(self):
        rotated = self.write(self.base + "/administration/invite", {"reason": "Invite was forwarded"}, "PUT")
        self.assertEqual(rotated.status_code, 200, rotated.json)
        code = rotated.json["inviteCode"]
        self.assertNotEqual(code, self.token)
        self.sign_in(3)
        self.assertEqual(self.write("/api/room/join", {"token": self.token}).status_code, 404)
        self.assertEqual(self.write("/api/room/join", {"token": code}).json["token"], self.token)
        self.assertEqual(self.client.get(self.base + "/workspace").json["room"]["inviteCode"], code)
        self.assertEqual(self.write(self.base + "/administration/invite", {"reason": "Member"}, "PUT").status_code, 403)

    def test_password_change_revokes_stale_sessions(self):
        user = db.session.get(User, 1)
        user.password_hash = hash_password("compose-old-password")
        db.session.commit()
        old_browser = self.app.test_client()
        with old_browser.session_transaction() as session:
            session["user_id"] = 1
        self.assertEqual(old_browser.get("/api/auth/me").status_code, 200)
        data = {"currentPassword": "incorrect", "newPassword": "compose-new-password",
                "confirmPassword": "compose-new-password"}
        self.assertEqual(self.write("/api/account/password", data, "PUT").status_code, 403)
        data["currentPassword"] = "compose-old-password"
        self.assertEqual(self.write("/api/account/password", data, "PUT").status_code, 200)
        self.assertEqual(self.client.get("/api/auth/me").status_code, 200)
        self.assertEqual(old_browser.get("/api/auth/me").status_code, 401)
        self.sign_in(None)
        self.assertEqual(self.write("/api/auth/login", {"email": user.email, "password": data["currentPassword"]}).status_code, 401)
        self.assertEqual(self.write("/api/auth/login", {"email": user.email, "password": data["newPassword"]}).status_code, 200)

    def test_github_callback_binds_authenticated_provider_identity(self):
        self.app.config.update(GITHUB_CLIENT_ID="test", GITHUB_CLIENT_SECRET="test",
                               GITHUB_REDIRECT_URI="https://compose.example.com/api/auth/github/callback")
        from app.auth.github import oauth
        identity = oauth.create_client("github")
        with self.client.session_transaction() as session:
            from time import time
            session["github_flow"] = {"state": "valid-state", "user": 1, "started": int(time())}
        fake = Mock()
        fake.json.return_value = {"id": 430, "login": "github-user"}
        with patch.object(identity, "authorize_access_token", return_value={"access_token": "test"}), patch.object(identity, "get", return_value=fake):
            self.assertTrue(self.client.get("/api/auth/github/callback?state=wrong").location.endswith("github=expired"))
            self.assertTrue(self.client.get("/api/auth/github/callback?state=valid-state").location.endswith("github=linked"))
            self.assertTrue(self.client.get("/api/auth/github/callback?state=valid-state").location.endswith("github=expired"))
        self.assertEqual(self.client.get("/api/account").json["user"]["githubLogin"], "github-user")

    def test_task_source_assignee_status_and_calendar(self):
        origin = self.send("Track this discussion").json
        due = datetime.now(timezone.utc) + timedelta(hours=2)
        path = self.base + "/tasks"
        result = self.write(path, {"title": "Coursework", "assigneeId": 2, "category": "assignment",
            "dueAt": due.isoformat(), "priority": "high", "checklist": [{"text": "Draft", "checked": False}],
            "source": {"kind": "message", "id": origin["id"]}})
        self.assertEqual(result.status_code, 201, result.json)
        item = result.json
        self.assertIn(f"&message={origin['id']}", item["source"]["url"])
        item_path = f"{path}/{item['id']}"
        self.sign_in(2)
        self.assertFalse(self.client.get(item_path).json["canManage"])
        self.assertEqual(self.write(item_path, {"title": "Changing title"}, "PATCH").status_code, 403)
        self.assertEqual(self.write(item_path, {"status": "in_progress"}, "PATCH").json["status"], "in_progress")
        notices = self.client.get("/api/notifications/room-activity").json["notifications"]
        self.assertEqual({notice["kind"] for notice in notices}, {"assignment", "due", "message"})
        self.assertTrue(all(f"&task={item['id']}" in notice["url"] for notice in notices if notice['kind'] != 'message'))
        calendar = self.client.get(self.base + "/calendar?month=" + due.strftime("%Y-%m")).json["items"]
        self.assertEqual(calendar[0]["title"], "Coursework")
        self.sign_in(3)
        self.assertEqual(self.client.get(item_path).status_code, 404)

    def test_mentions_are_deduplicated_and_room_mute_hides_updates(self):
        self.sign_in(2)
        first = self.send("Initial question").json
        self.sign_in(1)
        data = {"body": "@Member Here is my answer", "clientId": str(uuid4()),
                "replyToId": first["id"], "mentionIds": [2]}
        for _ in range(2):
            self.assertEqual(self.write(self.root, data).status_code, 201)
        self.sign_in(2)
        inbox = self.client.get("/api/notifications/room-activity").json
        row, = inbox["notifications"]
        self.assertEqual(row["kind"], "mention")
        self.assertEqual(inbox["unread"], 1)
        self.assertEqual(self.write("/api/notifications/room-activity/read", {"id": row["id"]}).status_code, 200)
        self.assertEqual(self.client.get("/api/notifications/room-activity").json["unread"], 0)
        self.assertEqual(self.write(self.base + "/notification-preferences", {"muted": True}, "PUT").status_code, 200)
        self.assertEqual(self.client.get("/api/notifications/room-activity").json["notifications"], [])

    def test_discussion_announcement_pin_and_board_label_persist(self):
        msg = self.send("Can we decide this?").json
        discuss = f"{self.root}/{msg['id']}/discussion"
        self.sign_in(2)
        self.assertEqual(self.write(discuss, {"question": True}, "PATCH").status_code, 403)
        self.sign_in(4)
        self.assertTrue(self.write(discuss, {"question": True, "resolved": True}, "PATCH").json["resolved"])
        announcements = f"/api/rooms/{self.room_id}/announcements"
        first = self.write(announcements, {"title": "Important", "announcement": "Please read"}).json
        self.write(announcements, {"title": "Newest", "announcement": "More details"})
        self.assertTrue(self.write(f"{announcements}/{first['id']}/pin", {"pinned": True}, "PATCH").json["pinned"])
        self.assertEqual(self.client.get(announcements).json["announcements"][0]["id"], first["id"])
        board = f"/api/rooms/{self.room_id}/visual-board"
        pins = [self.write(board, {"kind": "note", "color": "paper", "title": title, "group": "Ideas"}).json["id"]
                for title in ("One", "Two")]
        link = self.write(board + "/threads", {"fromPinId": pins[0], "toPinId": pins[1]}).json
        self.assertEqual(self.write(f"{board}/threads/{link['id']}", {"label": "Depends on"}, "PATCH").status_code, 200)
        data = self.client.get(board).json
        self.assertEqual(data["threads"][0]["label"], "Depends on")
        self.assertTrue(all(pin["group"] == "Ideas" for pin in data["pins"]))

    def test_whiteboard_text_is_shared_and_undoable(self):
        self.settings(whiteboardEnabled=True)
        client = socketio.test_client(self.app, flask_test_client=self.client,
                                      auth={"csrfToken": self.headers()["X-CSRFToken"]})
        self.sockets.append(client)
        self.assertTrue(client.emit("board:join", self.token, callback=True)["ok"])
        presence, = [event for event in client.get_received() if event["name"] == "board:presence"]
        self.assertEqual(presence["args"][0]["people"], ["Owner"])
        key = str(uuid4())
        data = {"key": key, "element": {"tool": "text", "color": "#222", "text": "Heading", "strokeWidth": 4,
                                        "points": [{"x": 13, "y": 15}]}}
        self.assertEqual(client.emit("board:commit", data, callback=True)["element"]["text"], "Heading")
        self.assertFalse(client.emit("board:history", {"key": key, "active": False}, callback=True)["element"]["active"])
        restored = client.emit("board:join", self.token, callback=True)["board"]["elements"][0]
        self.assertEqual(restored["text"], "Heading")
        self.assertFalse(restored["active"])
