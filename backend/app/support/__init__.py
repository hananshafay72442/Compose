import click
from flask import Blueprint, current_app
from sqlalchemy import select
from ..extensions import db
from ..models.messaging import utc_now
from ..rooms.permissions import RoomAccessError
from ..account import current_user, payload
from sqlalchemy import ForeignKey, String, Text, text
from sqlalchemy.orm import Mapped, mapped_column
from datetime import datetime


class SupportTicket(db.Model):
    __tablename__ = 'support_tickets'
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey('users.id', ondelete='CASCADE'), index=True)
    kind: Mapped[str] = mapped_column(String(12))
    title: Mapped[str] = mapped_column(String(120))
    details: Mapped[str] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(12), default='open')
    created_at: Mapped[datetime] = mapped_column(default=utc_now)
    email_available_at: Mapped[datetime | None] = mapped_column(index=True)
    email_attempts: Mapped[int] = mapped_column(server_default=text('0'))
    email_sent_at: Mapped[datetime | None] = mapped_column()

support_bp = Blueprint('support', __name__, url_prefix='/api/support')


def ticket_data(row):
    return {'id': row.id, 'kind': row.kind, 'title': row.title, 'status': row.status,
            'createdAt': row.created_at.isoformat() + 'Z'}


@support_bp.errorhandler(RoomAccessError)
def error(err):
    db.session.rollback()
    return {'error': str(err)}, err.status


@support_bp.after_request
def private(response):
    response.headers['Cache-Control'] = 'private, no-store'
    return response


@support_bp.get('')
def tickets():
    user = current_user()
    rows = db.session.scalars(select(SupportTicket).where(SupportTicket.user_id == user.id)
        .order_by(SupportTicket.id.desc()).limit(20)).all()
    return {'tickets': [ticket_data(row) for row in rows]}


@support_bp.post('')
def submit():
    user, data = current_user(lock=True), payload()
    if data.get('kind') not in ('problem', 'suggestion', 'privacy', 'security', 'access', 'feedback'):
        raise RoomAccessError('Choose a report type.')
    feedback = data['kind'] == 'feedback'
    title, details = data.get('title', '') if feedback else data.get('title'), data.get('details')
    if not isinstance(title, str) or len(title.strip()) > 120 or (not title.strip() and not feedback):
        raise RoomAccessError('Enter a subject of up to 120 characters.')
    title = title.strip() or 'Feedback'
    if not isinstance(details, str) or not 1 <= len(details.strip()) <= 2000:
        raise RoomAccessError('Describe your report in up to 2000 characters.')
    # Return the previous ticket if a submission is retried after a lost response.
    recent = db.session.scalar(select(SupportTicket).where(SupportTicket.user_id == user.id,
        SupportTicket.title == title.strip(), SupportTicket.details == details.strip(),
        SupportTicket.kind == data['kind']).order_by(SupportTicket.id.desc()).limit(1).with_for_update())
    if recent and (utc_now() - recent.created_at).total_seconds() < 300:
        return ticket_data(recent)
    from ..performance_limits import TokenBudget
    budget = current_app.extensions.setdefault('support_budget', TokenBudget(capacity=4096))
    if not budget.take(user.id, 6, 1):
        return {'error': 'Please wait a minute before sending more feedback.'}, 429, {'Retry-After': '60'}
    row = SupportTicket(user_id=user.id, kind=data['kind'], title=title.strip(),
                        details=details.strip(), email_available_at=utc_now())
    db.session.add(row)
    db.session.commit()
    return ticket_data(row), 201


def register_commands(app):
    @app.cli.command('support-tickets')
    @click.option('--ticket', type=int, help='Read one ticket.')
    @click.option('--status', type=click.Choice(['open', 'resolved']), help='Update the selected ticket.')
    def manage(ticket, status):
        if status and not ticket:
            raise click.UsageError('Choose --ticket to update its status.')
        if ticket:
            row = db.session.get(SupportTicket, ticket)
            if not row:
                raise click.ClickException('Ticket not found.')
            if status:
                row.status = status
                db.session.commit()
            click.echo(f'#{row.id} [{row.status}] {row.title}\n{row.details}')
        else:
            for row in db.session.scalars(select(SupportTicket).order_by(SupportTicket.id.desc()).limit(50)):
                click.echo(f'#{row.id} [{row.status}] {row.kind} / {row.title}')

