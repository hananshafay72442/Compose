"""Deliver saved support tickets to the Compose team."""
from datetime import timedelta
from email.headerregistry import Address
from email.message import EmailMessage
from email.policy import SMTP, SMTPUTF8

import requests
from email_validator import EmailNotValidError, validate_email
from flask import current_app
from sqlalchemy import select, update

from . import SupportTicket
from ..extensions import db
from ..gmail import GMAIL_CONFIG, send_gmail_message
from ..models import User
from ..models.messaging import utc_now

SUPPORT_EMAIL = 'trilogicode@gmail.com'
MAX_ATTEMPTS = 8
REPORT_TYPES = {
    'feedback': 'Feedback',
    'problem': 'Problem',
    'suggestion': 'Suggestion',
    'privacy': 'Privacy request',
    'security': 'Security concern',
    'access': 'Accessibility',
}


def report_email(ticket, account_email, account_name=None, sender=None):
    try:
        address = validate_email(account_email, check_deliverability=False)
    except EmailNotValidError:
        # A legacy account can still submit a report even if its stored
        # address cannot be used as an email header.
        address = None
        current_app.logger.warning('Support report #%d has no valid reply address.', ticket.id)
    message = EmailMessage(policy=SMTPUTF8 if address and address.smtputf8 else SMTP)
    sender = sender or current_app.config["GMAIL_SENDER_EMAIL"]
    message['From'] = f'Compose Support <{sender}>' if current_app.config.get("RESEND_API_KEY") else f'Compose <{sender}>'
    message['To'] = SUPPORT_EMAIL
    if address:
        message['Reply-To'] = Address(username=address.local_part, domain=address.ascii_domain)
    message['Message-ID'] = f'<support-ticket-{ticket.id}@createcompose.com>'
    message['Subject'] = f'Compose feedback #{ticket.id} · ' + ' '.join(ticket.title.split())
    message.set_content(
        f'Compose report #{ticket.id}\n'
        f'{REPORT_TYPES[ticket.kind]}\n'
        f'Submitted by: {account_name or "Member"}\n'
        f'Email: {address.normalized if address else "Unavailable"}\n\n'
        f'{ticket.details}\n'
    )
    return message


def send_resend_feedback(message, ticket_id):
    payload = {
        'from': str(message['From']),
        'to': [str(message['To'])],
        'subject': str(message['Subject']),
        'text': message.get_content(),
    }
    if message['Reply-To']:
        payload['reply_to'] = str(message['Reply-To'])
    try:
        response = requests.post(
            'https://api.resend.com/emails',
            headers={
                'Authorization': f'Bearer {current_app.config["RESEND_API_KEY"]}',
                'Idempotency-Key': f'compose-support/{ticket_id}',
            },
            json=payload,
            timeout=(3, 7),
            allow_redirects=False,
        )
    except requests.RequestException:
        current_app.logger.warning('Resend support email request failed.')
        return False
    if response.status_code != 200:
        current_app.logger.warning('Resend rejected a support email (HTTP %d).', response.status_code)
        return False
    return True


def dispatch_support_email():
    use_resend = bool(current_app.config.get('RESEND_API_KEY'))
    if use_resend:
        sender = current_app.config.get('RESEND_FROM_EMAIL') or 'support@createcompose.com'
    elif all(current_app.config.get(key) for key in GMAIL_CONFIG):
        sender = current_app.config['GMAIL_SENDER_EMAIL']
    else:
        return
    now = utc_now()
    due = SupportTicket.email_available_at <= now
    ids = db.session.scalars(select(SupportTicket.id).where(due)
        .order_by(SupportTicket.email_available_at, SupportTicket.id).limit(5)).all()
    for ticket_id in ids:
        lease_until = utc_now().replace(microsecond=0) + timedelta(minutes=5)
        by_id = update(SupportTicket).where(SupportTicket.id == ticket_id)
        claim = db.session.execute(by_id.where(due).values(email_available_at=lease_until))
        db.session.commit()
        if claim.rowcount != 1:
            continue

        row = db.session.execute(select(SupportTicket, User.email, User.name)
            .join(User, User.id == SupportTicket.user_id)
            .where(SupportTicket.id == ticket_id)).one_or_none()
        if row is None:
            db.session.rollback()
            continue
        ticket, account_email, account_name = row
        message = report_email(ticket, account_email, account_name, sender)
        attempts = ticket.email_attempts + 1
        # Release the database connection while waiting for the email provider.
        db.session.rollback()

        delivered = send_resend_feedback(message, ticket_id) if use_resend else send_gmail_message(message)
        sent_at = utc_now() if delivered else None
        retry_at = None
        if not delivered:
            if attempts < MAX_ATTEMPTS:
                delay = timedelta(minutes=min(5 * 2 ** (attempts - 1), 240))
                retry_at = utc_now() + delay
            else:
                current_app.logger.warning('Support report #%d exhausted its email delivery attempts.', ticket_id)
        db.session.execute(by_id.where(SupportTicket.email_available_at == lease_until).values(
            email_attempts=attempts, email_sent_at=sent_at, email_available_at=retry_at,
        ))
        db.session.commit()

