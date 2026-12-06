from datetime import date,datetime,timedelta,timezone
from zoneinfo import ZoneInfo,ZoneInfoNotFoundError
import re
from secrets import token_hex
from flask import request,current_app
from sqlalchemy import select,func
from . import rooms_bp
from .permissions import require_room,require_admin,RoomAccessError,MODERATORS
from .work_sources import resolve_sources
from ..extensions import db
from ..models import Contribution,PulseSettings,Room,RoomMember,User
from ..models.messaging import utc_now
from ..github_app_client import enabled as github_app_enabled

KINDS=('resource','task','document','board','visual-board','video-note','commit')
def day_of(value,zone):
    return value.replace(tzinfo=timezone.utc).astimezone(zone).date()
def streaks(days,today):
    longest=run=0
    last=None
    for day in sorted(days):
        run=run+1 if last and day-last==timedelta(days=1) else 1
        longest=max(longest,run)
        last=day
    cursor=today if today in days else today-timedelta(days=1)
    current=0
    while cursor in days:
        current+=1
        cursor-=timedelta(days=1)
    return current,longest

@rooms_bp.get('/<token>/pulse')
def pulse(token):
    room,member,role=require_room(token=token)
    settings=db.session.get(PulseSettings,room.id)
    zone=ZoneInfo(settings.timezone if settings else 'UTC')
    today=day_of(utc_now(),zone)
    try:
        period=int(request.args.get('days','90'))
        aid=int(request.args['member']) if request.args.get('member') else None
        kind=request.args.get('kind','all')
        offset=int(request.args.get('offset',0))
        if period not in (30,90,365) or kind not in ('all',*KINDS) or not 0<=offset<=100000 or (aid is not None and not 0<aid<=2147483647): raise ValueError()
    except ValueError: raise RoomAccessError('Invalid contribution filter.') from None
    filters=[Contribution.room_id==room.id]
    if aid is not None: filters.append(Contribution.user_id==aid)
    if kind!='all': filters.append(Contribution.kind==kind)
    query=select(Contribution,User.name).outerjoin(User,User.id==Contribution.user_id).where(*filters)
    first=today-timedelta(days=period-1)
    start=datetime.combine(first,datetime.min.time(),zone).astimezone(timezone.utc).replace(tzinfo=None)
    # SQL aggregation for UTC; stream other zones for exact DST/local-day behavior.
    dates=select(Contribution.created_at).where(*filters)
    active=set()
    counts={}
    if str(zone) in ('UTC','Etc/UTC'):
        day=func.date(Contribution.created_at)
        grouped=select(day,func.count()).where(*filters).group_by(day)
        for raw,count in db.session.execute(grouped):
            d=raw if isinstance(raw,date) else date.fromisoformat(str(raw))
            if d<=today: active.add(d)
            if first<=d<=today: counts[d.isoformat()]=count
    else:
        stream=db.session.scalars(dates.execution_options(yield_per=500))
        try:
            for value in stream:
                d=day_of(value,zone)
                if d<=today: active.add(d)
                if first<=d<=today: counts[d.isoformat()]=counts.get(d.isoformat(),0)+1
        finally: stream.close()
    current,longest=streaks(active,today)
    rows=db.session.execute(query.where(Contribution.created_at>=start).order_by(Contribution.created_at.desc(),Contribution.id.desc()).offset(offset).limit(51)).all()
    sources=resolve_sources(room,[{'kind':row.kind,'id':row.source_id} for row,_ in rows[:50]
                                  if row.kind not in ('commit','board','visual-board') and row.source_id is not None])
    items=[]
    for row,name in rows[:50]:
        if row.kind=='commit': source={'title':row.title,'url':row.external_url}
        elif row.kind in ('board','visual-board'): source={'title':row.title,'url':f'/dashboard/rooms/{token}?view={row.kind}'}
        else: source=sources.get((row.kind,row.source_id))
        items.append({'id':row.id,'kind':row.kind,'title':row.title,'name':name or 'Deleted account','at':row.created_at.isoformat()+'Z','date':day_of(row.created_at,zone).isoformat(),'source':source})
    return {'total':sum(counts.values()),'current':current,'longest':longest,'days':[{'date':(first+timedelta(days=i)).isoformat(),'count':counts.get((first+timedelta(days=i)).isoformat(),0)} for i in range(period)],
            'items':items,'nextOffset':offset+50 if len(rows)>50 else None,'timezone':str(zone),
            'repository':settings.repository if settings else None,'githubAppEnabled':github_app_enabled(),'githubConnection':('app' if settings and settings.github_installation_id else 'manual' if settings and settings.repository else None),'canManage':role in MODERATORS and not room.archived_at}

@rooms_bp.put('/<token>/pulse/settings')
def pulse_settings(token):
    room,_,role=require_room(token=token)
    require_admin(role)
    data=request.get_json(silent=True)
    if not isinstance(data,dict): raise RoomAccessError('Send settings.')
    row=db.session.get(PulseSettings,room.id)
    if not row:
        row=PulseSettings(room_id=room.id,timezone='UTC')
        db.session.add(row)
    result={}
    if 'timezone' in data:
        zone=data['timezone']
        try:
            if not isinstance(zone,str) or len(zone)>64: raise ValueError()
            ZoneInfo(zone)
        except (ValueError,ZoneInfoNotFoundError): raise RoomAccessError('Choose a valid IANA timezone.') from None
        row.timezone=zone
    if 'repository' in data:
        repository=data['repository']
        row.github_installation_id=row.github_repository_id=None
        if repository is None:
            row.repository=row.webhook_secret=None
        else:
            if not isinstance(repository,str) or not re.fullmatch(r'[A-Za-z0-9-]{1,39}/[A-Za-z0-9_.-]{1,100}',repository) or repository.split('/')[1] in ('.','..'):
                raise RoomAccessError('Enter a GitHub repository as owner/name.')
            row.repository=repository.lower()
            row.webhook_secret=token_hex(32)
            result={'secret':row.webhook_secret,'webhookUrl':current_app.config.get('PUBLIC_APP_URL','http://localhost:5173').rstrip('/')+f'/api/github-hooks/{token}'}
    db.session.commit()
    return {**result,'repository':row.repository,'timezone':row.timezone}
