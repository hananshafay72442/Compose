"""Server-side bot protection for public authentication actions."""
from urllib.parse import urlsplit
import requests
from flask import current_app, jsonify
from . import auth_bp
from .load_test_mode import enabled as load_test_auth_enabled

VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify'


def enabled():
    config = current_app.config
    return not load_test_auth_enabled() and bool(
        config.get('TURNSTILE_ENABLED') or config.get('TURNSTILE_SITE_KEY') or config.get('TURNSTILE_SECRET_KEY'))


def settings():
    config = current_app.config
    site = config.get('TURNSTILE_SITE_KEY')
    secret = config.get('TURNSTILE_SECRET_KEY')
    host = urlsplit(config.get('PUBLIC_APP_URL', '')).hostname
    return site, secret, host


@auth_bp.get('/turnstile')
def status():
    active = enabled()
    site, secret, host = settings()
    if active and not (site and secret and host):
        return unavailable()
    response = jsonify(enabled=active, siteKey=site if active else None)
    response.headers['Cache-Control'] = 'no-store'
    return response


def unavailable():
    return {'error': 'Security verification is temporarily unavailable. Please try again later.',
            'code': 'turnstile_unavailable'}, 503, {'Cache-Control': 'no-store'}


def rejected():
    return {'error': 'Complete the security verification and try again.',
            'code': 'turnstile_required'}, 400, {'Cache-Control': 'no-store'}


def check(payload, action):
    if not enabled():
        return None
    site, secret, host = settings()
    if not (site and secret and host):
        return unavailable()
    token = payload.get('turnstile_token')
    if not isinstance(token, str) or not 1 <= len(token) <= 2048:
        return rejected()
    try:
        response = requests.post(VERIFY_URL, data={'secret': secret, 'response': token},
                                 timeout=(3, 5), allow_redirects=False)
        if response.status_code != 200:
            return unavailable()
        result = response.json()
    except (requests.RequestException, ValueError):
        return unavailable()
    if not isinstance(result, dict):
        return unavailable()
    if result.get('success') is not True or result.get('action') != action or result.get('hostname') != host:
        return rejected()
    return None
