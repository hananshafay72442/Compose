import json
import time
import unittest
from unittest.mock import patch
from urllib.parse import parse_qs, urlsplit

from joserfc import jwt
from joserfc.jwk import RSAKey
from requests import Response
from flask import g
from sqlalchemy import select

from app import create_app
from app.extensions import db
from app.models import Room, RoomMember, User
from app.models.messaging import utc_now

ISSUER = "https://accounts.google.com"
DISCOVERY = f"{ISSUER}/.well-known/openid-configuration"
AUTHORIZATION = f"{ISSUER}/o/oauth2/v2/auth"
TOKEN = "https://oauth2.googleapis.com/token"
KEYS = "https://www.googleapis.com/oauth2/v3/certs"
CALLBACK = "https://compose.example.com/api/auth/google/callback"
GOOGLE_PATH = "/api/auth/google"


class GoogleAuthTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.key = RSAKey.generate_key(parameters={"kid": "test-key"})

    def setUp(self):
        class Config:
            TESTING = True
            SECRET_KEY = "test-session-key"
            AUTH_RATE_LIMITS_ENABLED = False
            SQLALCHEMY_DATABASE_URI = "sqlite://"
            GOOGLE_CLIENT_ID = "test-client"
            GOOGLE_CLIENT_SECRET = "test-secret"
            GOOGLE_REDIRECT_URI = CALLBACK
            GMAIL_CLIENT_ID = 'configured-signup-requires-proof'

        self.app = create_app(Config)
        context = self.app.app_context()
        context.push()
        self.addCleanup(context.pop)
        db.create_all()
        self.addCleanup(db.drop_all)
        self.client = self.app.test_client()
        self.exchanges = []
        self.addCleanup(patch.stopall)
        patch("requests.sessions.Session.request", side_effect=self.google_response).start()

    def google_response(self, method, url, **kwargs):
        if url == DISCOVERY and method == "GET":
            body = {
                "issuer": ISSUER,
                "authorization_endpoint": AUTHORIZATION,
                "token_endpoint": TOKEN,
                "jwks_uri": KEYS,
                "id_token_signing_alg_values_supported": ["RS256"],
                "token_endpoint_auth_methods_supported": ["client_secret_basic"],
            }
        elif url == KEYS and method == "GET":
            body = {"keys": [self.key.as_dict()]}
        elif url == TOKEN and method == "POST":
            self.exchanges.append(kwargs["data"])
            body = {"access_token": "fake-access-token", "token_type": "Bearer", "id_token": self.id_token}
        else:
            self.fail(f"Unexpected provider request {method} {url}")
        response = Response()
        response.status_code = 200
        response._content = json.dumps(body).encode()
        return response

    def start(self, next_path=None):
        response = self.client.get(f"{GOOGLE_PATH}/start", query_string={"next": next_path} if next_path else {})
        self.assertEqual(response.status_code, 302)
        return self.read_authorization(response.location)

    def read_authorization(self, url):
        target = urlsplit(url)
        self.assertEqual(f"{target.scheme}://{target.netloc}{target.path}", AUTHORIZATION)
        params = {name: values[0] for name, values in parse_qs(target.query).items()}
        self.assertEqual(params["redirect_uri"], CALLBACK)
        self.assertEqual(set(params["scope"].split()), {"openid", "profile", "email"})
        self.assertEqual(params["code_challenge_method"], "S256")
        for key in ("code_challenge", "state", "nonce"):
            self.assertTrue(params[key])
        return params

    def callback(self, authorization, **overrides):
        now = int(time.time())
        claims = {
            "iss": ISSUER,
            "aud": "test-client",
            "sub": "google-123",
            "email": "member@gmail.com",
            "email_verified": True,
            "name": "New Member",
            "iat": now,
            "exp": now + 120,
            "nonce": authorization["nonce"],
        }
        self.id_token = jwt.encode({"alg": "RS256", "kid": "test-key"}, claims | overrides, self.key)
        return self.client.get(
            f"{GOOGLE_PATH}/callback", query_string={"state": authorization["state"], "code": "test-code"},
        )

    def signed_in(self, user_id):
        with self.client.session_transaction() as session:
            session.clear()
            if user_id is not None:
                session["user_id"] = user_id

    def link(self):
        token = self.client.get("/api/auth/csrf").json["csrf_token"]
        response = self.client.post(f"{GOOGLE_PATH}/link", headers={"X-CSRFToken": token})
        self.assertEqual(response.status_code, 200, response.json)
        return self.read_authorization(response.json["url"])

    def complete(self, **overrides):
        g.pop('csrf_token', None)
        csrf = self.client.get('/api/auth/csrf').json['csrf_token']
        return self.client.post('/api/auth/registration', headers={'X-CSRFToken': csrf}, json={
            'google_signup': True, 'email': 'ignored@example.net', 'name': 'Chosen Compose name',
            'accepted_terms': True, 'acknowledged_privacy': True, **overrides})

    def test_uses_normal_compose_session_and_reuses_google_identity(self):
        self.assertEqual(self.client.get(f"{GOOGLE_PATH}/status").json, {"enabled": True})
        destination = "/dashboard/rooms/123456?view=overview"
        authorization = self.start(destination)
        response = self.callback(authorization)
        self.assertEqual(response.location, '/complete-account')
        self.assertIsNone(db.session.scalar(select(User)))
        self.assertEqual(self.client.get('/api/auth/me').status_code, 401)
        csrf = self.client.get('/api/auth/csrf').json['csrf_token']
        context = self.client.post('/api/auth/registration/context', headers={'X-CSRFToken': csrf}, json={})
        self.assertEqual(context.json, {'source': 'google', 'email': 'member@gmail.com',
                                        'name': 'New Member', 'next': destination})
        self.assertEqual(self.complete().status_code, 201)
        self.assertIsNotNone(self.client.get_cookie(self.app.config["SESSION_COOKIE_NAME"]).expires)
        user = db.session.scalar(select(User))
        self.assertEqual(user.email, "member@gmail.com")
        self.assertIsNotNone(user.email_verified_at)
        self.assertIsNone(user.password_hash)
        self.assertEqual(user.name, 'Chosen Compose name')
        self.assertIsNotNone(user.terms_accepted_at)
        self.assertIsNotNone(user.privacy_acknowledged_at)
        self.assertEqual(self.client.get("/api/auth/me").json["user"]["id"], user.id)
        self.assertFalse(self.client.get('/api/auth/me').json['user']['hasPassword'])
        self.assertTrue(self.client.get("/api/account").json["user"]["recentlyAuthenticated"])
        self.assertEqual(self.exchanges[0]["redirect_uri"], CALLBACK)
        self.assertTrue(self.exchanges[0]["code_verifier"])
        user_id = user.id

        self.signed_in(None)
        response = self.callback(self.start("//other.example"), email="updated@gmail.com")
        self.assertEqual(response.location, "/dashboard")
        self.assertEqual(self.client.get("/api/auth/me").json["user"]["id"], user_id)

    def test_verified_admin_google_login_and_link_use_admin_portal(self):
        self.app.config['SUPPORT_ADMIN_EMAILS'] = 'trilogicode@gmail.com'
        user = User(name='TriLogi', email='trilogicode@gmail.com',
                    password_hash='existing-hash', email_verified_at=utc_now())
        db.session.add(user)
        db.session.commit()
        self.signed_in(user.id)
        authorization = self.link()
        self.assertEqual(self.callback(authorization, email=user.email).location,
                         '/admin/profile?google=linked')
        self.signed_in(None)
        response = self.callback(self.start('/dashboard/rooms/123456'), email=user.email)
        self.assertEqual(response.location, '/admin')
        self.assertTrue(self.client.get('/api/auth/me').json['user']['isSupportAdmin'])
        self.assertEqual(self.client.get(f'{GOOGLE_PATH}/start').location, '/admin')

    def test_google_only_account_rejects_password_login(self):
        db.session.add(User(name='Legacy member', email='member@gmail.com', google_sub='google-123'))
        db.session.commit()
        self.signed_in(None)
        csrf = self.client.get("/api/auth/csrf").json["csrf_token"]
        response = self.client.post("/api/auth/login", headers={"X-CSRFToken": csrf},
                                    json={"email": "member@gmail.com", "password": "not-the-password"})
        self.assertEqual(response.status_code, 401)

    def test_matching_email_requires_authenticated_linking_and_keeps_memberships(self):
        user = User(name="Existing Member", email="member@gmail.com", password_hash="original-hash")
        db.session.add(user)
        db.session.flush()
        room = Room(token="123456", room_name="Existing room", owner_id=user.id)
        db.session.add(room)
        db.session.flush()
        db.session.add(RoomMember(room_id=room.id, user_id=user.id))
        db.session.commit()
        self.assertEqual(self.callback(self.start()).location, "/login?google=existing")
        self.assertIsNone(user.google_sub)
        self.assertEqual(self.client.get("/api/auth/me").status_code, 401)

        self.signed_in(user.id)
        self.assertEqual(self.client.post(f"{GOOGLE_PATH}/link").status_code, 400)
        self.assertEqual(self.callback(self.link(), email="other@gmail.com").location,
                         "/dashboard/profile?google=different")
        self.assertEqual(self.callback(self.link()).location, "/dashboard/profile?google=linked")
        db.session.refresh(user)
        self.assertEqual(user.google_sub, "google-123")
        self.assertEqual(user.password_hash, "original-hash")
        self.assertIsNotNone(db.session.get(RoomMember, (room.id, user.id)))
        self.assertTrue(self.client.get("/api/account").json["user"]["googleLinked"])
        user_id = user.id
        self.signed_in(None)
        self.assertEqual(self.callback(self.start()).location, "/dashboard")
        self.assertEqual(self.client.get("/api/auth/me").json["user"]["id"], user_id)

    def test_unmatched_expired_and_replayed_state_cannot_exchange_code(self):
        authorization = self.start()
        response = self.client.get(f"{GOOGLE_PATH}/callback", query_string={"state": "wrong", "code": "test-code"})
        self.assertEqual(response.location, "/login?google=expired")
        self.assertEqual(self.exchanges, [])
        with self.client.session_transaction() as session:
            session["google_flow"] = {**session["google_flow"], "started_at": int(time.time()) - 601}
        self.assertEqual(self.callback(authorization).location, "/login?google=expired")
        self.assertEqual(self.exchanges, [])
        authorization = self.start()
        self.assertEqual(self.callback(authorization).location, '/complete-account')
        self.assertEqual(self.callback(authorization).location, "/login?google=expired")
        self.assertEqual(len(self.exchanges), 1)

    def test_rejects_wrong_nonce_wrong_audience_and_untrusted_email(self):
        for invalid_claims in ({"nonce": "wrong"}, {"aud": "other-client"}, {"iss": "https://other.example"}):
            self.assertEqual(self.callback(self.start(), **invalid_claims).location, "/login?google=failed")
        for invalid_email in ({"email_verified": False}, {"email": "member@example.com"}):
            self.assertEqual(self.callback(self.start(), **invalid_email).location, "/login?google=unverified")
        self.assertIsNone(db.session.scalar(select(User)))

    def test_credentials_are_optional(self):
        self.app.config["GOOGLE_CLIENT_SECRET"] = ""
        self.assertEqual(self.client.get(f"{GOOGLE_PATH}/status").json, {"enabled": False})
        self.assertEqual(self.client.get(f"{GOOGLE_PATH}/start").location, "/login?google=unavailable")

    def test_google_signup_requires_a_name_and_explicit_consents(self):
        self.assertEqual(self.complete().status_code, 400)
        self.callback(self.start())
        for invalid in ({'accepted_terms': False}, {'acknowledged_privacy': 'true'},
                        {'name': ' '}, {'name': 'a' * 101}):
            self.assertEqual(self.complete(**invalid).status_code, 400)
            self.assertIsNone(db.session.scalar(select(User)))
        self.assertEqual(self.complete().status_code, 201)
        self.assertEqual(self.complete().status_code, 400)
        self.assertEqual(len(db.session.scalars(select(User)).all()), 1)

    def test_expired_google_signup_proof_cannot_create_an_account(self):
        self.callback(self.start())
        with self.client.session_transaction() as sess:
            sess['pending_google_signup'] = {**sess['pending_google_signup'], 'started': int(time.time()) - 1801}
        self.assertEqual(self.complete().status_code, 400)
        self.assertIsNone(db.session.scalar(select(User)))

    def test_optional_password_requires_recent_sign_in_with_the_same_google_identity(self):
        user = User(name='Legacy member', email='member@gmail.com', google_sub='google-123')
        db.session.add(user); db.session.commit()
        self.signed_in(user.id)
        def setup(**overrides):
            g.pop('csrf_token', None)
            csrf = self.client.get('/api/auth/csrf').json['csrf_token']
            return self.client.post('/api/account/setup', headers={'X-CSRFToken': csrf}, json={
                'password': 'a-new-password-for-compose', 'confirm_password': 'a-new-password-for-compose',
                **overrides})
        self.assertEqual(setup().status_code, 403)
        auth = self.read_authorization(self.client.get('/api/auth/google/reauth').location)
        self.assertEqual(self.callback(auth, sub='someone-else').location, '/dashboard/settings?google=different')
        self.assertEqual(setup().status_code, 403)
        auth = self.read_authorization(self.client.get('/api/auth/google/reauth').location)
        self.assertEqual(self.callback(auth).location, '/dashboard/settings')
        old_version = user.session_version
        self.assertEqual(self.client.get('/api/notifications').json['notifications'], [])
        self.assertEqual(setup(confirm_password='different').status_code, 400)
        previous_settings = self.client.get('/api/account').json['settings']
        self.assertEqual(setup().status_code, 200)
        db.session.refresh(user)
        self.assertIsNotNone(user.password_hash)
        self.assertEqual(user.session_version, old_version + 1)
        self.assertEqual(user.name, 'Legacy member')
        self.assertIsNone(user.terms_accepted_at)
        self.assertIsNone(user.privacy_acknowledged_at)
        self.assertEqual(self.client.get('/api/account').json['settings'], previous_settings)
        self.assertEqual(setup().status_code, 409)
        self.signed_in(None)
        g.pop('csrf_token', None)
        csrf = self.client.get('/api/auth/csrf').json['csrf_token']
        logged_in = self.client.post('/api/auth/login', headers={'X-CSRFToken': csrf},
                                     json={'email': 'member@gmail.com', 'password': 'a-new-password-for-compose'})
        self.assertEqual(logged_in.status_code, 200)
        self.signed_in(None)
        self.assertEqual(self.callback(self.start()).location, '/dashboard')
