"""Send mail through the authorized Compose Gmail account."""
from base64 import urlsafe_b64encode

import requests
from flask import current_app


GMAIL_CONFIG = ("GMAIL_CLIENT_ID", "GMAIL_CLIENT_SECRET", "GMAIL_REFRESH_TOKEN", "GMAIL_SENDER_EMAIL")
GMAIL_ERROR_REASONS = {
    "ACCESS_TOKEN_SCOPE_INSUFFICIENT",
    "SERVICE_DISABLED",
    "accessNotConfigured",
    "accountDisabled",
    "dailyLimitExceeded",
    "domainPolicy",
    "insufficientPermissions",
    "rateLimitExceeded",
    "userRateLimitExceeded",
}


def gmail_error_reason(response):
    try:
        data = response.json()
    except ValueError:
        return "unknown"
    error = data.get("error") if isinstance(data, dict) else None
    if not isinstance(error, dict):
        return "unknown"
    for field in ("details", "errors"):
        entries = error.get(field)
        if isinstance(entries, list):
            for entry in entries:
                reason = entry.get("reason") if isinstance(entry, dict) else None
                if isinstance(reason, str) and reason in GMAIL_ERROR_REASONS:
                    return reason
    return "unknown"


def send_gmail_message(message):
    config = current_app.config
    raw_message = urlsafe_b64encode(message.as_bytes()).decode("ascii")

    try:
        token_response = requests.post(
            "https://oauth2.googleapis.com/token",
            data={
                "grant_type": "refresh_token",
                "client_id": config["GMAIL_CLIENT_ID"],
                "client_secret": config["GMAIL_CLIENT_SECRET"],
                "refresh_token": config["GMAIL_REFRESH_TOKEN"],
            },
            timeout=(3, 7),
            allow_redirects=False,
        )
        if token_response.status_code != 200:
            try:
                body = token_response.json()
            except ValueError:
                body = {}
            reason = body.get('error') if isinstance(body, dict) else None
            if reason not in {'invalid_grant', 'invalid_client', 'unauthorized_client', 'invalid_request',
                              'temporarily_unavailable', 'access_denied'}:
                reason = 'unknown'
            # Only allowlisted error codes are logged, never provider text or tokens.
            current_app.logger.warning('Gmail sender authorization failed (HTTP %d, reason: %s).',
                                       token_response.status_code, reason)
            return False
        try:
            token = token_response.json()
        except ValueError:
            current_app.logger.warning('Google returned an invalid Gmail token response.')
            return False
        access_token = token.get("access_token") if isinstance(token, dict) else None
        if not isinstance(access_token, str) or not access_token:
            current_app.logger.warning("Google did not return a Gmail access token.")
            return False

        response = requests.post(
            "https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
            headers={"Authorization": f"Bearer {access_token}"},
            json={"raw": raw_message},
            timeout=(3, 7),
            allow_redirects=False,
        )
    except requests.RequestException:
        current_app.logger.warning("Gmail send request failed.")
        return False
    if response.status_code != 200:
        current_app.logger.warning(
            "Gmail rejected an email (HTTP %d, reason: %s).",
            response.status_code,
            gmail_error_reason(response),
        )
        return False
    return True
