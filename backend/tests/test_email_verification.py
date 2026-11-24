import unittest
from datetime import timedelta
from types import SimpleNamespace
from unittest.mock import patch
from urllib.parse import parse_qs, urlsplit

from flask import g
from sqlalchemy import select

from app import create_app
from app.extensions import db
from app.models import User
from app.models.email_verification import EmailVerification
from app.models.messaging import utc_now

SIGNUP = "/api/auth/registration"
VERIFY = f"{SIGNUP}/verification"
PASSWORD = "a-long-enough-password"
EMAIL = "member@example.com"


class EmailVerificationTest(unittest.TestCase):
    def setUp(self):
        class Config:
            TESTING = True
            SECRET_KEY = "test-signup-key"
            SQLALCHEMY_DATABASE_URI = "sqlite://"
            BREVO_API_KEY = "test-key"
            VERIFICATION_FROM_EMAIL = "compose@example.com"
            PUBLIC_APP_URL = "https://compose.example.com"

        self.app = create_app(Config)
        context = self.app.app_context()
        context.push()
        self.addCleanup(context.pop)
        db.create_all()
        self.addCleanup(db.drop_all)
        self.client = self.app.test_client()
        send = patch("app.auth.email_verification.requests.post", return_value=SimpleNamespace(status_code=201))
        self.send = send.start()
        self.addCleanup(send.stop)

    def post(self, url, body):
        g.pop("csrf_token", None)
        token = self.client.get("/api/auth/csrf").json["csrf_token"]
        return self.client.post(url, json=body, headers={"X-CSRFToken": token})

    def signup(self, **fields):
        return self.post(SIGNUP, {
            "name": "New member", "email": EMAIL,
            "password": PASSWORD, "confirm_password": PASSWORD, **fields,
        })

    def verification_link(self):
        content = self.send.call_args.kwargs["json"]["textContent"]
        return urlsplit(content.split("\n")[2])

    def test_verifies_before_creating_account_and_consumes_link(self):
        self.assertEqual(self.client.get(VERIFY).json, {"required": True})
        self.assertEqual(self.signup().status_code, 400)
        self.assertEqual(self.post(VERIFY, {"email": "Member@example.com", "next": "/dashboard/rooms/123456"}).status_code, 202)
        self.assertIsNone(db.session.scalar(select(User)))
        call = self.send.call_args
        self.assertEqual(call.args[0], "https://api.brevo.com/v3/smtp/email")
        self.assertEqual(call.kwargs["json"]["to"], [{"email": EMAIL}])
        url = self.verification_link()
        self.assertEqual((url.scheme, url.netloc, url.path, url.query), ("https", "compose.example.com", "/verify-email", ""))
        params = parse_qs(url.fragment)
        token = params["token"][0]
        self.assertEqual(params["next"], ["/dashboard/rooms/123456"])
        self.assertNotEqual(db.session.get(EmailVerification, EMAIL).token_hash, token)

        self.client = self.app.test_client()
        self.assertEqual(self.signup(email="other@example.com", verification_token=token).status_code, 201)
        user = db.session.scalar(select(User))
        self.assertEqual(user.email, EMAIL)
        self.assertIsNotNone(user.email_verified_at)
        self.assertIsNone(db.session.get(EmailVerification, EMAIL))
        self.assertEqual(self.signup(verification_token=token).status_code, 400)
        self.assertEqual(self.post("/api/auth/login", {"email": EMAIL, "password": PASSWORD}).status_code, 200)

    def test_expired_links_and_unauthorized_requests_are_rejected(self):
        self.assertEqual(self.client.post(VERIFY, json={"email": EMAIL}).status_code, 400)
        self.assertEqual(self.post(VERIFY, {"email": "bad email"}).status_code, 400)
        self.assertEqual(self.post(VERIFY, {"email": EMAIL, "next": "https://other.example"}).status_code, 202)
        params = parse_qs(self.verification_link().fragment)
        self.assertEqual(params["next"], ["/dashboard"])
        row = db.session.get(EmailVerification, EMAIL)
        row.expires_at = utc_now() - timedelta(seconds=1)
        db.session.commit()
        self.assertEqual(self.signup(verification_token=params["token"][0]).status_code, 400)
        self.assertIsNone(db.session.scalar(select(User)))

    def test_retry_same_address_waits_through_cooldown(self):
        self.assertEqual(self.post(VERIFY, {"email": EMAIL}).status_code, 202)
        self.client = self.app.test_client()
        self.assertEqual(self.post(VERIFY, {"email": EMAIL}).status_code, 202)
        self.send.assert_called_once()

    def test_failed_delivery_can_be_retried(self):
        self.send.return_value.status_code = 400
        self.assertEqual(self.post(VERIFY, {"email": EMAIL}).status_code, 503)
        self.assertIsNone(db.session.get(EmailVerification, EMAIL))
        self.send.return_value.status_code = 201
        self.assertEqual(self.post(VERIFY, {"email": EMAIL}).status_code, 202)

    def test_existing_accounts_keep_working_and_cannot_be_replaced(self):
        self.app.config.update(BREVO_API_KEY="", VERIFICATION_FROM_EMAIL="")
        self.assertEqual(self.client.get(VERIFY).json, {"required": False})
        self.assertEqual(self.signup().status_code, 201)
        self.app.config.update(BREVO_API_KEY="test-key", VERIFICATION_FROM_EMAIL="compose@example.com")
        self.assertEqual(self.post(VERIFY, {"email": EMAIL}).status_code, 202)
        self.send.assert_not_called()
        self.assertEqual(self.post("/api/auth/login", {"email": EMAIL, "password": PASSWORD}).status_code, 200)

    def test_incomplete_configuration_cannot_skip_verification(self):
        self.app.config["VERIFICATION_FROM_EMAIL"] = ""
        self.assertEqual(self.client.get(VERIFY).json, {"required": True})
        self.assertEqual(self.post(VERIFY, {"email": EMAIL}).status_code, 503)
        self.assertEqual(self.signup().status_code, 400)
        self.send.assert_not_called()
