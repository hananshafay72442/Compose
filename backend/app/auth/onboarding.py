"""Verified identity is a signup proof, not a completed Compose account."""
from time import time

from flask import request, session

from . import auth_bp
from .email_verification import pending_verification
from .services import session_user

POLICY_VERSION = '2026-12-01'
SIGNUP_TTL = 1800


def pending_google_signup():
    proof = session.get('pending_google_signup')
    if not isinstance(proof, dict) or not isinstance(proof.get('started'), int):
        return None
    if not 0 <= time() - proof['started'] < SIGNUP_TTL:
        session.pop('pending_google_signup', None)
        return None
    if not all(isinstance(proof.get(key), str) and proof[key] for key in ('email', 'subject')):
        return None
    return proof


def consent_error(data):
    if data.get('accepted_terms') is not True or data.get('acknowledged_privacy') is not True:
        return {'error': 'Accept the Terms of Use and acknowledge the Privacy Policy to continue.'}, 400
    if type(data.get('notifications_enabled', False)) is not bool:
        return {'error': 'Choose whether to enable room and deadline notifications.'}, 400
    return None


@auth_bp.post('/registration/context')
def registration_context():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return {'error': 'Send a JSON object.'}, 400
    token = data.get('verification_token')
    if token is not None:
        proof = pending_verification(token)
        if proof is None:
            return {'error': 'This verification link has expired or already been used. Request a new link.'}, 400
        return {'email': proof.email, 'name': '', 'source': 'email'}, 200, {'Cache-Control': 'no-store'}
    user = session_user()
    if user is not None:
        from ..account import settings_data
        return {'email': user.email, 'name': user.name, 'source': 'account',
                'hasPassword': user.password_hash is not None,
                'notificationsEnabled': settings_data(user.id)['notificationsEnabled']}, 200, {'Cache-Control': 'no-store'}
    proof = pending_google_signup()
    if proof:
        return {'email': proof['email'], 'name': proof.get('name', ''), 'source': 'google',
                'next': proof.get('destination', '/dashboard')}, 200, {'Cache-Control': 'no-store'}
    return {'error': 'Verify your email or continue with Google before finishing account setup.'}, 401


@auth_bp.after_request
def signup_headers(response):
    if request.path.startswith('/api/auth/registration'):
        response.headers['Cache-Control'] = 'no-store'
        response.headers['Referrer-Policy'] = 'same-origin'
    return response
