import click
from flask import Blueprint, current_app, request
from sqlalchemy import select, func
from ..extensions import db
from ..models.messaging import utc_now
from ..rooms.permissions import RoomAccessError
from ..account import current_user, payload
from ..models import User
from ..auth.services import is_support_admin
from sqlalchemy import ForeignKey, String, Text, text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column
from datetime import datetime


class SupportTicket(db.Model):
    __tablename__ = 'support_tickets'
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey('users.id', ondelete='CASCADE'), index=True)
    kind: Mapped[str] = mapped_column(String(12))
    title: Mapped[str] = mapped_column(String(120))
    details: Mapped[str] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(12), default='pending')
    created_at: Mapped[datetime] = mapped_column(default=utc_now)
    email_available_at: Mapped[datetime | None] = mapped_column(index=True)
    email_attempts: Mapped[int] = mapped_column(server_default=text('0'))
    email_sent_at: Mapped[datetime | None] = mapped_column()

class SupportActivity(db.Model):
    __tablename__ = 'support_activity'
    __table_args__ = (UniqueConstraint('ticket_id', 'client_id', name='uq_support_activity_client'),)
    id: Mapped[int] = mapped_column(primary_key=True)
    ticket_id: Mapped[int] = mapped_column(ForeignKey('support_tickets.id', ondelete='CASCADE'), index=True)
    actor_id: Mapped[int | None] = mapped_column(ForeignKey('users.id', ondelete='SET NULL'))
    kind: Mapped[str] = mapped_column(String(12))
    body: Mapped[str] = mapped_column(Text)
    client_id: Mapped[str | None] = mapped_column(String(36))
    created_at: Mapped[datetime] = mapped_column(default=utc_now)
    email_available_at: Mapped[datetime | None] = mapped_column(index=True)
    email_attempts: Mapped[int] = mapped_column(server_default=text('0'))
    email_sent_at: Mapped[datetime | None] = mapped_column()


support_bp = Blueprint('support', __name__, url_prefix='/api/support')


def ticket_data(row, include_preview=False):
    result = {'id': row.id, 'kind': row.kind, 'title': row.title, 'status': row.status,
              'createdAt': row.created_at.isoformat() + 'Z'}
    if include_preview:
        result['preview'] = row.details[:220] + ('…' if len(row.details) > 220 else '')
    return result


STATUSES = ('pending', 'closed', 'resolved')


def support_admin():
    user = current_user()
    if not is_support_admin(user):
        raise RoomAccessError('Support administrator access required.', 403)
    return user


def get_ticket(ticket_id, owner=None, lock=False):
    query = select(SupportTicket).where(SupportTicket.id == ticket_id)
    if owner is not None:
        query = query.where(SupportTicket.user_id == owner.id)
    if lock:
        query = query.with_for_update()
    row = db.session.scalar(query)
    if row is None:
        raise RoomAccessError('Report not found.', 404)
    return row


def activity_data(row, admin=False):
    result = {'id': row.id, 'kind': row.kind, 'body': row.body, 'createdAt': row.created_at.isoformat() + 'Z'}
    if admin:
        result['actorId'] = row.actor_id
        if row.kind == 'admin_reply':
            result['emailStatus'] = 'sent' if row.email_sent_at else 'queued' if row.email_available_at else 'failed'
    return result


def detail_data(ticket, admin=False):
    result = {**ticket_data(ticket), 'details': ticket.details}
    # All events are scoped to the authorized ticket. Keep the response bounded.
    rows = db.session.scalars(select(SupportActivity).where(SupportActivity.ticket_id == ticket.id)
        .order_by(SupportActivity.id.desc()).limit(100)).all()
    result['activity'] = [activity_data(row, admin) for row in reversed(rows)]
    if admin:
        user = db.session.get(User, ticket.user_id)
        result['reporter'] = {'name': user.name, 'email': user.email} if user else None
        result['notificationStatus'] = 'sent' if ticket.email_sent_at else 'queued' if ticket.email_available_at else 'not sent'
    return result


def add_reply(ticket, actor, kind):
    from uuid import UUID
    data = payload()
    body, client_id = data.get('body'), data.get('clientId')
    if not isinstance(body, str) or not 1 <= len(body.strip()) <= 4000:
        raise RoomAccessError('Enter a reply of up to 4000 characters.')
    try:
        client_id = str(UUID(client_id))
    except (ValueError, TypeError, AttributeError):
        raise RoomAccessError('Invalid reply identifier.') from None
    prior = db.session.scalar(select(SupportActivity).where(SupportActivity.ticket_id == ticket.id,
        SupportActivity.client_id == client_id))
    if prior:
        if prior.actor_id != actor.id or prior.kind != kind or prior.body != body.strip():
            raise RoomAccessError('Reply identifier already used.', 409)
        return
    if ticket.status == 'closed' and kind == 'user_reply':
        raise RoomAccessError('This report is closed. Reopen it first.', 409)
    if kind == 'admin_reply' and not current_app.config.get('RESEND_API_KEY'):
        raise RoomAccessError('Support email delivery is not configured.', 503)
    from ..performance_limits import TokenBudget
    budget = current_app.extensions.setdefault('support_reply_budget', TokenBudget(capacity=4096))
    if not budget.take(actor.id, 10, 1):
        raise RoomAccessError('Please wait before sending another reply.', 429)
    db.session.add(SupportActivity(ticket_id=ticket.id, actor_id=actor.id, kind=kind,
        body=body.strip(), client_id=client_id,
        email_available_at=utc_now() if kind == 'admin_reply' else None))
    if kind == 'admin_reply' and ticket.status != 'resolved':
        ticket.status = 'resolved'
        db.session.add(SupportActivity(ticket_id=ticket.id, actor_id=actor.id, kind='status', body='resolved'))
    elif kind == 'user_reply' and ticket.status != 'pending':
        ticket.status = 'pending'
        db.session.add(SupportActivity(ticket_id=ticket.id, actor_id=actor.id, kind='status', body='pending'))
    db.session.commit()


@support_bp.get('/<int:ticket_id>')
def user_ticket(ticket_id):
    return detail_data(get_ticket(ticket_id, owner=current_user()))


@support_bp.post('/<int:ticket_id>/reply')
def user_reply(ticket_id):
    user = current_user()
    ticket = get_ticket(ticket_id, owner=user, lock=True)
    add_reply(ticket, user, 'user_reply')
    return detail_data(ticket)


@support_bp.post('/<int:ticket_id>/reopen')
def user_reopen(ticket_id):
    user = current_user()
    ticket = get_ticket(ticket_id, owner=user, lock=True)
    if ticket.status in ('resolved', 'closed'):
        ticket.status = 'pending'
        db.session.add(SupportActivity(ticket_id=ticket.id, actor_id=user.id, kind='status', body='pending'))
        db.session.commit()
    return detail_data(ticket)


@support_bp.get('/admin')
def admin_tickets():
    support_admin()
    status = request.args.get('status', 'all')
    if status not in ('all', *STATUSES):
        raise RoomAccessError('Choose a valid status.')
    before = request.args.get('before', type=int)
    query = select(SupportTicket).order_by(SupportTicket.id.desc())
    if status != 'all':
        query = query.where(SupportTicket.status == status)
    if before is not None:
        query = query.where(SupportTicket.id < before)
    search = request.args.get('q', '').strip()[:120]
    if search:
        query = query.where(SupportTicket.title.contains(search, autoescape=True))
    rows = db.session.scalars(query.limit(51)).all()
    counts = dict(db.session.execute(select(SupportTicket.status, func.count()).group_by(SupportTicket.status)).all())
    return {'tickets': [ticket_data(row, include_preview=True) for row in rows[:50]],
            'next': rows[49].id if len(rows) > 50 else None, 'counts': counts}


@support_bp.get('/admin/<int:ticket_id>')
def admin_ticket(ticket_id):
    support_admin()
    return detail_data(get_ticket(ticket_id), admin=True)


@support_bp.patch('/admin/<int:ticket_id>')
def admin_status(ticket_id):
    actor = support_admin()
    status = payload().get('status')
    if status not in STATUSES:
        raise RoomAccessError('Choose a valid status.')
    ticket = get_ticket(ticket_id, lock=True)
    if ticket.status != status:
        ticket.status = status
        db.session.add(SupportActivity(ticket_id=ticket.id, actor_id=actor.id, kind='status', body=status))
        db.session.commit()
    return detail_data(ticket, admin=True)


@support_bp.post('/admin/<int:ticket_id>/reply')
def admin_reply(ticket_id):
    actor = support_admin()
    ticket = get_ticket(ticket_id, lock=True)
    add_reply(ticket, actor, 'admin_reply')
    return detail_data(ticket, admin=True)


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
    @click.option('--status', type=click.Choice(['pending', 'closed', 'resolved']), help='Update the selected ticket.')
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

