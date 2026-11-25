from datetime import timezone
from zoneinfo import ZoneInfo
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from .extensions import db
from .models import Contribution, PulseSettings, RoomMember
from .models.messaging import utc_now

def zone_for(room_id):
    settings=db.session.get(PulseSettings,room_id)
    return ZoneInfo(settings.timezone if settings else 'UTC')

def credit(room_id,user_id,kind,source_id,title,*,key=None,url=None,at=None,daily=False):
    if not user_id or db.session.get(RoomMember,(room_id,user_id)) is None:
        return False
    now=at or utc_now()
    if key is None:
        key=f'{kind}:{source_id}'
        if daily:
            day=now.replace(tzinfo=timezone.utc).astimezone(zone_for(room_id)).date()
            key+=f':{user_id}:{day}'
    # Caller commits the work and its contribution together; nested savepoint handles duplicates.
    if db.session.scalar(select(Contribution.id).where(Contribution.room_id==room_id,Contribution.credit_key==key)):
        return False
    try:
        with db.session.begin_nested():
            db.session.add(Contribution(room_id=room_id,user_id=user_id,kind=kind,source_id=source_id,
                                        title=title[:150],credit_key=key,external_url=url,created_at=now))
            db.session.flush()
        return True
    except IntegrityError:
        return False
