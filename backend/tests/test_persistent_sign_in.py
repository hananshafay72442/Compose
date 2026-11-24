import unittest
from datetime import datetime, timedelta, timezone
from time import time
from unittest.mock import patch

from app import create_app
from app.auth.services import hash_password
from app.extensions import db
from app.models import User


class PersistentSignInTest(unittest.TestCase):
    origin = "https://localhost"
    email = "member@example.com"
    password = "compose-test-password"

    def setUp(self):
        class Config:
            TESTING = True
            SECRET_KEY = "persistent-sign-in-test"
            SQLALCHEMY_DATABASE_URI = "sqlite://"
            SESSION_COOKIE_SECURE = True
            SESSION_COOKIE_SAMESITE = "Lax"

        self.app = create_app(Config)
        with self.app.app_context():
            db.create_all()
            user = User(name="Member", email=self.email, password_hash=hash_password(self.password))
            db.session.add(user)
            db.session.commit()
            self.user_id = user.id
        self.client = self.app.test_client()
        self.cookie_name = self.app.config["SESSION_COOKIE_NAME"]

    def csrf_headers(self):
        token = self.client.get("/api/auth/csrf", base_url=self.origin).json["csrf_token"]
        return {"X-CSRFToken": token, "Referer": f"{self.origin}/login"}

    def sign_in(self):
        return self.client.post("/api/auth/login", base_url=self.origin, headers=self.csrf_headers(),
                                json={"email": self.email, "password": self.password})

    def visit(self):
        return self.client.get("/api/auth/me", base_url=self.origin)

    def test_login_cookie_persists_and_renews_until_fourteen_days_of_inactivity(self):
        self.assertEqual(self.app.permanent_session_lifetime, timedelta(days=14))
        fourteen_days = int(timedelta(days=14).total_seconds())
        started = int(time())
        clock = patch("itsdangerous.TimestampSigner.get_timestamp", return_value=started)
        with clock as signer:
            self.assertEqual(self.sign_in().status_code, 200)
            cookie = self.client.get_cookie(self.cookie_name)
            self.assertIsNotNone(cookie.expires)
            self.assertAlmostEqual(
                (cookie.expires - datetime.now(timezone.utc)).total_seconds(), fourteen_days, delta=5
            )
            self.assertTrue(cookie.http_only)
            self.assertTrue(cookie.secure)
            self.assertEqual(cookie.same_site, "Lax")
            with self.client.session_transaction(base_url=self.origin) as session:
                signed_in_at = session["authenticated_at"]
                self.assertTrue(session.permanent)

            # Start a new browser session with just the persistent cookie.
            self.client = self.app.test_client()
            self.client.set_cookie(self.cookie_name, cookie.value)
            signer.return_value = started + fourteen_days - 1
            self.assertEqual(self.visit().json["user"]["id"], self.user_id)
            renewed = self.client.get_cookie(self.cookie_name)
            self.assertNotEqual(renewed.value, cookie.value)
            serializer = self.app.session_interface.get_signing_serializer(self.app)
            self.assertEqual(serializer.loads(renewed.value)["authenticated_at"], signed_in_at)

            signer.return_value = started + fourteen_days + 1
            self.assertEqual(self.visit().status_code, 200)
            signer.return_value += fourteen_days + 1
            self.assertEqual(self.visit().status_code, 401)

            # Replaying the original cookie after the original deadline also fails.
            self.client.set_cookie(self.cookie_name, cookie.value)
            self.assertEqual(self.visit().status_code, 401)

    def test_returning_user_cookie_becomes_persistent_and_logout_clears_it(self):
        with self.client.session_transaction(base_url=self.origin) as session:
            session["user_id"] = self.user_id
        self.assertIsNone(self.client.get_cookie(self.cookie_name).expires)

        self.assertEqual(self.visit().status_code, 200)
        self.assertIsNotNone(self.client.get_cookie(self.cookie_name).expires)
        response = self.client.post("/api/auth/logout", base_url=self.origin, headers=self.csrf_headers())
        self.assertEqual(response.status_code, 200)
        self.assertIsNone(self.client.get_cookie(self.cookie_name))
        self.assertEqual(self.visit().status_code, 401)
