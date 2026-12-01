import unittest
from base64 import urlsafe_b64decode
from datetime import timedelta, timezone
from email import policy
from email.parser import BytesParser
from html import escape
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
GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token"
GMAIL_SEND_URL = "https://gmail.googleapis.com/gmail/v1/users/me/messages/send"
GMAIL_ENV = {
    "GMAIL_CLIENT_ID": "test-sender-client",
    "GMAIL_CLIENT_SECRET": "test-sender-secret",
    "GMAIL_REFRESH_TOKEN": "test-refresh-token",
    "GMAIL_SENDER_EMAIL": "compose@example.com",
}


class EmailVerificationTest(unittest.TestCase):
    def setUp(self):
        class Config:
            TESTING = True
            SECRET_KEY = "test-signup-key"
            SQLALCHEMY_DATABASE_URI = "sqlite://"
            PUBLIC_APP_URL = "https://compose.example.com"
            VERIFICATION_IMAGE_ORIGIN = "https://images.compose.example.com"

        self.app = create_app(Config)
        self.app.config.update(GMAIL_ENV)
        context = self.app.app_context()
        context.push()
        self.addCleanup(context.pop)
        db.create_all()
        self.addCleanup(db.drop_all)
        self.client = self.app.test_client()
        self.token_status = 200
        self.send_status = 200
        self.send_body = {}
        send = patch("app.auth.email_verification.requests.post", side_effect=self.google_response)
        self.send = send.start()
        self.addCleanup(send.stop)

    def google_response(self, url, **kwargs):
        if url == GOOGLE_TOKEN_URL:
            return SimpleNamespace(status_code=self.token_status, json=lambda: {"access_token": "google-access-token"})
        self.assertEqual(url, GMAIL_SEND_URL)
        return SimpleNamespace(status_code=self.send_status, json=lambda: self.send_body)

    def post(self, url, body):
        g.pop("csrf_token", None)
        token = self.client.get("/api/auth/csrf").json["csrf_token"]
        return self.client.post(url, json=body, headers={"X-CSRFToken": token})

    def signup(self, **fields):
        return self.post(SIGNUP, {
            "name": "New member", "email": EMAIL,
            "password": PASSWORD, "confirm_password": PASSWORD, "accepted_terms": True, "acknowledged_privacy": True, **fields,
        })

    def verification_message(self):
        raw = self.send.call_args.kwargs["json"]["raw"]
        return BytesParser(policy=policy.default).parsebytes(urlsafe_b64decode(raw))

    def verification_link(self):
        return urlsplit(self.verification_message().get_body(preferencelist=("plain",)).get_content().splitlines()[2])

    def test_verifies_before_creating_account_and_consumes_link(self):
        self.assertEqual(self.client.get(VERIFY).json, {"required": True})
        self.assertEqual(self.signup().status_code, 400)
        self.assertEqual(self.post(VERIFY, {"email": "Member@example.com", "next": "/dashboard/rooms/123456"}).status_code, 202)
        self.assertIsNone(db.session.scalar(select(User)))
        refresh, delivery = self.send.call_args_list
        self.assertEqual(refresh.args[0], GOOGLE_TOKEN_URL)
        self.assertEqual(refresh.kwargs["data"], {
            "client_id": GMAIL_ENV["GMAIL_CLIENT_ID"],
            "client_secret": GMAIL_ENV["GMAIL_CLIENT_SECRET"],
            "refresh_token": GMAIL_ENV["GMAIL_REFRESH_TOKEN"],
            "grant_type": "refresh_token",
        })
        self.assertEqual(delivery.args[0], GMAIL_SEND_URL)
        self.assertEqual(delivery.kwargs["headers"], {"Authorization": "Bearer google-access-token"})
        self.assertFalse(refresh.kwargs["allow_redirects"])
        self.assertFalse(delivery.kwargs["allow_redirects"])
        message = self.verification_message()
        self.assertEqual(message["To"], EMAIL)
        self.assertEqual(message["From"], "Compose <compose@example.com>")
        url = self.verification_link()
        self.assertEqual((url.scheme, url.netloc, url.path, url.query), ("https", "compose.example.com", "/verify-email", ""))
        self.assertEqual(message.get_content_type(), "multipart/alternative")
        html = message.get_body(preferencelist=("html",)).get_content()
        self.assertIn(f'href="{escape(url.geturl(), quote=True)}"', html)
        self.assertIn("Verify email address", html)
        self.assertIn("expires in 30 minutes", html)
        self.assertEqual([part.get_content_type() for part in message.iter_parts()], ["text/plain", "text/html"])
        self.assertEqual(list(message.iter_attachments()), [])
        anonymous = self.app.test_client()
        for filename in ("wordmark.png", "envelope.png"):
            asset_path = f"/api/auth/verification-email-images/{filename}"
            self.assertIn(f'src="https://images.compose.example.com{asset_path}"', html)
            with anonymous.get(asset_path) as graphic:
                self.assertEqual(graphic.status_code, 200)
                self.assertEqual(graphic.mimetype, "image/png")
                self.assertTrue(graphic.cache_control.public)
                self.assertIsNone(graphic.headers.get("Set-Cookie"))
                self.assertTrue(graphic.data.startswith(b"\x89PNG\r\n\x1a\n"))
        self.assertEqual(anonymous.get("/api/auth/verification-email-images/unknown.png").status_code, 404)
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
        self.send.reset_mock()
        duplicate = self.post(VERIFY, {"email": "Member@example.com"})
        self.assertEqual(duplicate.status_code, 409)
        self.assertIsNone(db.session.get(EmailVerification, EMAIL))
        self.send.assert_not_called()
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
        self.assertEqual(self.send.call_count, 2)

    def test_failed_delivery_can_be_retried(self):
        self.send_status = 403
        self.send_body = {"error": {
            "message": "provider diagnostic containing private values",
            "details": [{"reason": "SERVICE_DISABLED", "metadata": {"project": "private-project"}}],
            "errors": [{"reason": "accessNotConfigured"}],
        }}
        with self.assertLogs(self.app.logger, level="WARNING") as logs:
            self.assertEqual(self.post(VERIFY, {"email": EMAIL}).status_code, 503)
        self.assertIn("HTTP 403, reason: SERVICE_DISABLED", logs.output[0])
        self.assertNotIn("private", logs.output[0])
        self.assertIsNone(db.session.get(EmailVerification, EMAIL))
        self.send_status = 200
        self.assertEqual(self.post(VERIFY, {"email": EMAIL}).status_code, 202)

    def test_expired_sender_token_stops_before_gmail_send(self):
        self.token_status = 400
        self.assertEqual(self.post(VERIFY, {"email": EMAIL}).status_code, 503)
        self.assertIsNone(db.session.get(EmailVerification, EMAIL))
        self.send.assert_called_once()
        self.assertEqual(self.send.call_args.args[0], GOOGLE_TOKEN_URL)

    def test_existing_accounts_keep_working_and_cannot_be_replaced(self):
        self.app.config.update(dict.fromkeys(GMAIL_ENV, ""))
        self.assertEqual(self.client.get(VERIFY).json, {"required": False})
        self.assertEqual(self.signup().status_code, 201)
        self.app.config.update(GMAIL_ENV)
        with self.client.session_transaction() as session:
            session["verification_requested_at"] = int(utc_now().replace(tzinfo=timezone.utc).timestamp())
        duplicate = self.post(VERIFY, {"email": EMAIL})
        self.assertEqual(duplicate.status_code, 409)
        self.assertEqual(duplicate.json["error"], "An account with this email already exists. Sign in instead.")
        self.send.assert_not_called()
        self.assertEqual(self.post("/api/auth/login", {"email": EMAIL, "password": PASSWORD}).status_code, 200)

    def test_incomplete_configuration_cannot_skip_verification(self):
        self.app.config["GMAIL_REFRESH_TOKEN"] = ""
        self.assertEqual(self.client.get(VERIFY).json, {"required": True})
        self.assertEqual(self.post(VERIFY, {"email": EMAIL}).status_code, 503)
        self.assertEqual(self.signup().status_code, 400)
        self.send.assert_not_called()

    def test_link_context_never_creates_an_account_and_policies_cannot_be_omitted(self):
        self.post(VERIFY, {'email': EMAIL})
        token = parse_qs(self.verification_link().fragment)['token'][0]
        context = self.post(SIGNUP + '/context', {'verification_token': token})
        self.assertEqual(context.json, {'email': EMAIL, 'name': '', 'source': 'email'})
        self.assertIsNone(db.session.scalar(select(User)))
        self.assertIsNotNone(db.session.get(EmailVerification, EMAIL))
        self.assertEqual(self.signup(verification_token=token, accepted_terms=False).status_code, 400)
        self.assertEqual(self.signup(verification_token=token, acknowledged_privacy='true').status_code, 400)
        self.assertIsNone(db.session.scalar(select(User)))
        # Reset only this test's rate limiter; validation behavior is covered separately.
        self.app.config['AUTH_RATE_LIMITS_ENABLED'] = False
        self.assertEqual(self.signup(verification_token=token, notifications_enabled=False).status_code, 201)
        from app.models import UserSettings
        user = db.session.scalar(select(User))
        self.assertFalse(db.session.get(UserSettings, user.id).notifications_enabled)
        self.assertEqual(user.policy_version, '2026-12-01')

    def test_production_signup_never_skips_verification_when_sender_config_is_absent(self):
        self.app.config.update(dict.fromkeys(GMAIL_ENV, ''))
        self.app.config['TESTING'] = False
        self.assertEqual(self.client.get(VERIFY).json, {'required': True})
        self.assertEqual(self.signup().status_code, 400)
        self.assertIsNone(db.session.scalar(select(User)))

    def test_sender_authorization_diagnostics_never_log_provider_secrets(self):
        response = SimpleNamespace(status_code=400, json=lambda: {
            'error': 'invalid_grant', 'error_description': 'private-token-and-account-details'})
        with patch('app.auth.email_verification.requests.post', return_value=response):
            with self.assertLogs(self.app.logger, level='WARNING') as logs:
                failure = self.post(VERIFY, {'email': EMAIL})
        self.assertEqual(failure.status_code, 503)
        self.assertEqual(failure.json['code'], 'email_delivery_unavailable')
        self.assertIn('reason: invalid_grant', logs.output[0])
        self.assertNotIn('private-token', ' '.join(logs.output))
        self.assertIsNone(db.session.get(EmailVerification, EMAIL))
