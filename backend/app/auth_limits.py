"""Bound authentication cost without trusting unverified proxy headers."""
from contextlib import contextmanager
from hashlib import sha256
from threading import BoundedSemaphore
from flask import g, request, session, current_app
from .performance_limits import TokenBudget
from .upload_validation import MAX_UPLOAD_REQUEST_BYTES, UPLOAD_SIZE_ERROR

# A single Argon2 operation at a time protects the small memory allocation.
# Do not change Argon2 parameters or stored hashes.
_hash_slots=BoundedSemaphore(1)
class PasswordWorkBusy(Exception):
    pass

@contextmanager
def password_slot():
    if not _hash_slots.acquire(blocking=False):
        raise PasswordWorkBusy()
    try:
        yield
    finally:
        _hash_slots.release()

# Separate fixed global buckets are never evicted by identity churn.
RULES={
    ('POST','/api/auth/password/forgot'):('forgot-password',12,12,3,1),
    ('POST','/api/auth/password/reset'):('reset-password',12,12,0,0),
    ('POST','/api/auth/login'):('login',24,24,5,5),
    ('POST','/api/auth/registration'):('registration',12,12,3,3),
    ('POST','/api/auth/registration/verification'):('verification',12,12,3,3),
    ('POST','/api/auth/registration/context'):('signup-context',30,30,0,0),
    ('POST','/api/account/setup'):('password-setup',12,12,5,5),
    ('GET','/api/github-app/callback'):('github-app-callback',20,20,0,0),
    ('GET','/api/auth/google/start'):('google-start',20,20,0,0),
    ('GET','/api/auth/google/callback'):('google-callback',20,20,0,0),
    ('GET','/api/auth/google/reauth'):('google-reauth',12,12,0,0),
    ('POST','/api/auth/google/link'):('google-link',12,12,0,0),
    ('PUT','/api/account/password'):('password-change',12,12,5,5),
}

def install_body_limits(app):
    @app.before_request
    def bound_auth_body():
        # Flask-WTF reads multipart data before the view runs.
        if request.endpoint in ('messaging.upload', 'rooms.create_resource', 'rooms.save_code'):
            limit = min(request.max_content_length or MAX_UPLOAD_REQUEST_BYTES, MAX_UPLOAD_REQUEST_BYTES)
            request.max_content_length = limit
            if request.content_length is not None and request.content_length > limit:
                return {'error': UPLOAD_SIZE_ERROR}, 413
        if request.method == 'POST' and request.path in ('/api/support', '/api/moellim/connection'):
            request.max_content_length=16*1024
        if (request.method,request.path) in RULES and request.method != 'GET':
            request.max_content_length=16*1024

def limited():
    return {'error':'Too many authentication requests. Please try again shortly.'},429,{'Retry-After':'60','Cache-Control':'no-store'}

def install(app):
    global_budget=TokenBudget(capacity=32)
    identities=TokenBudget(capacity=4096)
    @app.before_request
    def limit_authentication():
        rule=RULES.get((request.method,request.path))
        if not rule or app.config.get('AUTH_RATE_LIMITS_ENABLED',True) is False:
            return
        name,burst,refill,individual,individual_refill=rule
        if not global_budget.take(name,burst,refill):
            return limited()
        if not individual:
            return
        if name in {'password-change', 'password-setup'}:
            key=session.get('user_id')
            if key is None:return
        else:
            data=request.get_json(silent=True)
            email=data.get('email') if isinstance(data,dict) else None
            if not isinstance(email,str) or not 1<=len(email.strip())<=254:
                return
            # Do not retain raw email addresses in the limiter.
            key=sha256(email.strip().lower().encode()).digest()
        if not identities.take((name,key),individual,individual_refill):
            return limited()

    @app.errorhandler(PasswordWorkBusy)
    def password_busy(_error):
        return {'error':'Authentication is busy. Please retry in a few seconds.'},503,{'Retry-After':'3','Cache-Control':'no-store'}
