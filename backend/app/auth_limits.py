"""Bound authentication cost without trusting unverified proxy headers."""
from collections import OrderedDict
from contextlib import contextmanager
from dataclasses import dataclass
from hashlib import sha256
from math import ceil
from threading import BoundedSemaphore, Lock
from time import monotonic

from flask import current_app, request, session

from .performance_limits import TokenBudget

LOGIN_BURST = 24
LOGIN_WAIT_SECONDS = 5
FAILURES_PER_COOLDOWN = 3
COOLDOWN_SECONDS = (30, 60, 120)
FAILURE_HISTORY_SECONDS = 15 * 60

# Serialize Argon2 work to bound memory, including registration and password changes.
_hash_slots = BoundedSemaphore(1)
_login_requests = BoundedSemaphore(LOGIN_BURST)


class PasswordWorkBusy(Exception):
    pass


class LoginCooldown(Exception):
    def __init__(self, seconds):
        super().__init__(seconds)
        self.seconds = seconds


@dataclass
class _LoginFailures:
    count: int = 0
    level: int = 0
    retry_at: float = 0
    expires_at: float = 0


class LoginCooldowns:
    def __init__(self):
        self._accounts = OrderedDict()
        self._lock = Lock()

    def _active_failures(self, key, now):
        failures = self._accounts.get(key)
        if failures is not None and failures.expires_at <= now:
            del self._accounts[key]
            return None
        return failures

    def check(self, key):
        with self._lock:
            now = monotonic()
            failures = self._active_failures(key, now)
            if failures is not None and failures.retry_at > now:
                raise LoginCooldown(ceil(failures.retry_at - now))

    def failed(self, key):
        with self._lock:
            now = monotonic()
            failures = self._active_failures(key, now) or _LoginFailures()
            failures.count += 1
            failures.expires_at = now + FAILURE_HISTORY_SECONDS
            self._accounts[key] = failures
            self._accounts.move_to_end(key)
            if len(self._accounts) > 4096:
                self._accounts.popitem(last=False)
            if failures.count == FAILURES_PER_COOLDOWN:
                seconds = COOLDOWN_SECONDS[failures.level]
                failures.count = 0
                failures.level = min(failures.level + 1, len(COOLDOWN_SECONDS) - 1)
                failures.retry_at = now + seconds
                raise LoginCooldown(seconds)

    def clear(self, key):
        with self._lock:
            self._accounts.pop(key, None)


def login_cooldowns():
    if current_app.config.get("AUTH_RATE_LIMITS_ENABLED", True) is False:
        return None
    return current_app.extensions["compose_login_cooldowns"]


def account_key(email):
    return sha256(email.strip().lower().encode()).digest()


@contextmanager
def password_slot(*, timeout=0):
    if not _hash_slots.acquire(timeout=timeout):
        raise PasswordWorkBusy()
    try:
        yield
    finally:
        _hash_slots.release()


@contextmanager
def login_password_slot():
    if not _login_requests.acquire(blocking=False):
        raise PasswordWorkBusy()
    try:
        with password_slot(timeout=LOGIN_WAIT_SECONDS):
            yield
    finally:
        _login_requests.release()


# Separate fixed global buckets are never evicted by identity churn.
RULES={
    ('POST','/api/auth/login'):('login',LOGIN_BURST,24,5,5),
    ('POST','/api/auth/registration'):('registration',12,12,3,3),
    ('POST','/api/auth/registration/verification'):('verification',12,12,3,3),
    ('GET','/api/auth/google/start'):('google-start',20,20,0,0),
    ('GET','/api/auth/google/callback'):('google-callback',20,20,0,0),
    ('POST','/api/auth/google/link'):('google-link',12,12,0,0),
    ('PUT','/api/account/password'):('password-change',12,12,5,5),
}

def install_body_limits(app):
    @app.before_request
    def bound_auth_body():
        if (request.method,request.path) in RULES and request.method != 'GET':
            request.max_content_length=16*1024

def limited():
    return {'error':'Too many authentication requests. Please try again shortly.'},429,{'Retry-After':'60','Cache-Control':'no-store'}

def install(app):
    global_budget=TokenBudget(capacity=32)
    identities=TokenBudget(capacity=4096)
    cooldowns = LoginCooldowns()
    app.extensions["compose_login_cooldowns"] = cooldowns

    @app.before_request
    def limit_authentication():
        rule=RULES.get((request.method,request.path))
        if not rule or app.config.get('AUTH_RATE_LIMITS_ENABLED',True) is False:
            return
        name,burst,refill,individual,individual_refill=rule
        key = None
        if name == 'password-change':
            key = session.get('user_id')
        elif individual:
            data = request.get_json(silent=True)
            email = data.get('email') if isinstance(data, dict) else None
            if isinstance(email, str) and 1 <= len(email.strip()) <= 254:
                key = account_key(email)
        if name == 'login' and key is not None:
            cooldowns.check(key)
        if not global_budget.take(name,burst,refill):
            return limited()
        if individual and key is not None and not identities.take((name,key),individual,individual_refill):
            return limited()

    @app.errorhandler(LoginCooldown)
    def login_is_cooling_down(error):
        return (
            {"error": f"Too many sign-in attempts. Please wait {error.seconds}s and try again."},
            429,
            {"Retry-After": str(error.seconds), "Cache-Control": "no-store"},
        )

    @app.errorhandler(PasswordWorkBusy)
    def password_busy(_error):
        return {'error':'Authentication is busy. Please retry in a few seconds.'},503,{'Retry-After':'3','Cache-Control':'no-store'}
