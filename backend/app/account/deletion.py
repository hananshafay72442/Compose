from uuid import uuid4

from sqlalchemy import case, delete, or_, select, update

from ..extensions import db, socketio
from ..models import (
    Announcements, BoardElement, EventNotification, EventReminderPreference, Note,
    PushDelivery, RoomPushDelivery, PushSubscription, Recording, Room, RoomDeadline, RoomEvent,
    MemberGpa, RoomMember, RoomMessage, User, UserSettings, DeadlineCompletion, VisualComment, VisualPin,
    DocumentPresence, DocumentComment, DocumentCheckpoint, RoomDocument, Contribution,
)
from ..models.email_verification import EmailVerification


def delete_account(user):
    user_id = user.id
    # Give shared contributions a neutral author and keep old session IDs retired.
    archive = User(name="Deleted account", email=f"{uuid4().hex}@deleted.invalid")
    db.session.add(archive)
    db.session.flush()

    owned_rooms = db.session.scalars(
        select(Room).where(Room.owner_id == user_id).order_by(Room.id).with_for_update()
    )
    for room in owned_rooms:
        successor = db.session.scalar(
            select(RoomMember)
            .where(RoomMember.room_id == room.id, RoomMember.user_id != user_id)
            .order_by(case((RoomMember.role == "admin", 0), else_=1), RoomMember.joined_at, RoomMember.user_id)
            .limit(1)
            .with_for_update()
        )
        room.owner_id = successor.user_id if successor else archive.id
        if successor is None:
            room.allow_joining = False

    for model, column in (
        (Announcements, Announcements.creator_id),
        (BoardElement, BoardElement.author_id),
        (Recording, Recording.shared_by),
        (RoomDeadline, RoomDeadline.creator_id),
        (RoomEvent, RoomEvent.creator_id),
        (RoomMessage, RoomMessage.sender_id),
        (VisualComment, VisualComment.author_id),
        (VisualPin, VisualPin.creator_id),
    ):
        db.session.execute(update(model).where(column == user_id).values({column.key: archive.id}))
    db.session.execute(
        update(Note).where(Note.author_id == user_id).values(author_id=archive.id, author_name=archive.name)
    )

    db.session.execute(delete(DocumentPresence).where(DocumentPresence.user_id == user_id))
    for model in (DocumentComment, DocumentCheckpoint, RoomDocument):
        db.session.execute(update(model).where(model.author_id == user_id).values(author_id=None))
    db.session.execute(update(Contribution).where(Contribution.user_id == user_id).values(user_id=None))

    from ..moellim import disconnect_user
    disconnect_user(user_id)

    from ..models.password_reset import PasswordReset
    db.session.execute(delete(PasswordReset).where(PasswordReset.email == user.email))

    from ..support import SupportActivity, SupportTicket
    db.session.execute(delete(SupportActivity).where(SupportActivity.ticket_id.in_(select(SupportTicket.id).where(SupportTicket.user_id == user_id))))
    db.session.execute(update(SupportActivity).where(SupportActivity.actor_id == user_id).values(actor_id=None))
    db.session.execute(delete(SupportTicket).where(SupportTicket.user_id == user_id))

    subscriptions = select(PushSubscription.id).where(PushSubscription.user_id == user_id)
    notifications = select(EventNotification.id).where(EventNotification.user_id == user_id)
    db.session.execute(delete(RoomPushDelivery).where(RoomPushDelivery.subscription_id.in_(subscriptions)))
    db.session.execute(delete(PushDelivery).where(or_(
        PushDelivery.subscription_id.in_(subscriptions),
        PushDelivery.notification_id.in_(notifications),
    )))
    from ..models.room_permissions import MemberAccess, PermissionRequest
    db.session.execute(delete(PermissionRequest).where(PermissionRequest.user_id == user_id))
    db.session.execute(update(PermissionRequest).where(PermissionRequest.reviewer_id == user_id).values(reviewer_id=None))
    db.session.execute(delete(MemberAccess).where(MemberAccess.user_id == user_id))
    from ..models import PersonalCalendarSubscription
    for model in (PersonalCalendarSubscription, EventReminderPreference, EventNotification, PushSubscription, DeadlineCompletion, MemberGpa, RoomMember, UserSettings):
        db.session.execute(delete(model).where(model.user_id == user_id))
    db.session.execute(delete(EmailVerification).where(EmailVerification.email == user.email))
    db.session.delete(user)
    db.session.commit()


def disconnect_account(user_id):
    participants = list(socketio.server.manager.get_participants("/", f"user:{user_id}"))
    for sid, _ in participants:
        socketio.server.disconnect(sid, namespace="/")
