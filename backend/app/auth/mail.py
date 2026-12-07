"""Account mail via Resend. Never log email addresses, payloads or secret links."""
import re
import requests
from flask import current_app

AUTH_MAIL_CONFIG = ('RESEND_API_KEY', 'RESEND_AUTH_FROM_EMAIL')


def configured():
    return all(current_app.config.get(key) for key in AUTH_MAIL_CONFIG)


def send_account_email(to_email, subject, text, html, *, purpose):
    if not configured():
        current_app.logger.warning('Resend account email is not configured.')
        return False
    try:
        response = requests.post(
            'https://api.resend.com/emails',
            headers={'Authorization': 'Bearer ' + current_app.config['RESEND_API_KEY']},
            json={'from': 'Compose Accounts <' + current_app.config['RESEND_AUTH_FROM_EMAIL'] + '>',
                  'to': [to_email], 'subject': subject, 'text': text, 'html': html,
                  'tags': [{'name': 'purpose', 'value': purpose}]},
            timeout=(3, 7), allow_redirects=False,
        )
        if not 200 <= response.status_code < 300:
            current_app.logger.warning('Resend rejected account email (HTTP %d, purpose: %s).',
                                       response.status_code, purpose)
            return False
        result = response.json()
        message_id = result.get('id') if isinstance(result, dict) else None
        if not isinstance(message_id, str) or not re.fullmatch(r'[0-9a-fA-F-]{36}', message_id):
            current_app.logger.warning('Resend account email response missing valid delivery ID.')
            return False
        current_app.logger.info('Resend accepted account email (purpose: %s, ID: %s).', purpose, message_id)
        return True
    except (requests.RequestException, ValueError):
        current_app.logger.warning('Resend account email request failed (purpose: %s).', purpose)
        return False
