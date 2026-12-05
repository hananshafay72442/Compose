"""Verify signed push deliveries, then resolve author identity through GitHub's API."""
import hashlib,hmac,re
from datetime import datetime,timezone
from flask import Blueprint,request,current_app
from sqlalchemy import select
import requests
from .extensions import db,csrf
from .models import Room,PulseSettings,User,RoomMember,Contribution
from .contributions import credit

hooks_bp=Blueprint('github_hooks',__name__,url_prefix='/api/github-hooks')

@hooks_bp.post('/<token>')
@csrf.exempt
def github_push(token):
    request.max_content_length=2*1024*1024
    raw=request.get_data()
    row=db.session.execute(select(Room,PulseSettings).join(PulseSettings,PulseSettings.room_id==Room.id).where(Room.token==token)).first()
    if not row or not row[1].webhook_secret or row[0].archived_at: return {'error':'Not available.'},404
    room,settings=row
    # Capture the configuration that authenticated this delivery before any external call.
    room_id,original_repo,original_secret=room.id,settings.repository,settings.webhook_secret
    signature=request.headers.get('X-Hub-Signature-256','')
    expected='sha256='+hmac.new(settings.webhook_secret.encode(),raw,hashlib.sha256).hexdigest()
    if not signature.isascii() or not hmac.compare_digest(signature,expected): return {'error':'Invalid signature.'},403
    if request.headers.get('X-GitHub-Event')=='ping': return {'ok':True}
    if request.headers.get('X-GitHub-Event')!='push': return {'ignored':True}
    data=request.get_json(silent=True)
    if not isinstance(data,dict): return {'error':'Invalid delivery.'},400
    repo=data.get('repository')
    if not isinstance(repo,dict) or str(repo.get('full_name','')).lower()!=settings.repository: return {'error':'Repository mismatch.'},403
    if not str(data.get('ref','')).startswith('refs/heads/') or data.get('deleted'): return {'ignored':True}
    commits=data.get('commits')
    size=data.get('size',len(commits) if isinstance(commits,list) else 0)
    if not isinstance(commits,list) or len(commits)>100 or type(size) is not int or not 0<=size<=len(commits):
        return {'error':'Incomplete or oversized push; deliver a smaller push.'},422
    headers={'Accept':'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'}
    api_token=current_app.config.get('GITHUB_COMMIT_READ_TOKEN')
    if api_token: headers['Authorization']='Bearer '+api_token
    verified=[]
    seen=set()
    try:
        for item in commits:
            sha=item.get('id') if isinstance(item,dict) else None
            if not isinstance(sha,str) or not re.fullmatch(r'[0-9a-f]{40}',sha): return {'error':'Invalid commit.'},400
            if sha in seen: continue
            seen.add(sha)
            key=f'commit:{original_repo}:{sha}'
            # Long repository names cannot overflow the unique key column.
            key='commit:'+hashlib.sha256(key.encode()).hexdigest()
            if db.session.scalar(select(Contribution.id).where(Contribution.room_id==room.id,Contribution.credit_key==key)): continue
            response=requests.get(f'https://api.github.com/repos/{original_repo}/commits/{sha}',headers=headers,timeout=(3,6),allow_redirects=False)
            if response.status_code!=200: return {'error':'GitHub commit verification unavailable; redeliver.'},503
            value=response.json()
            if not isinstance(value,dict) or value.get('sha')!=sha: return {'error':'Commit identity mismatch.'},422
            author=value.get('author')
            if not isinstance(author,dict) or author.get('type')!='User' or str(author.get('login','')).endswith('[bot]'): continue
            github_id=author.get('id')
            if type(github_id) is not int or not 0<github_id<2**63: continue
            user=db.session.scalar(select(User).where(User.github_id==github_id))
            if not user or db.session.get(RoomMember,(room.id,user.id)) is None: continue
            meta=value.get('commit',{})
            at=datetime.fromisoformat(meta['author']['date'].replace('Z','+00:00')).astimezone(timezone.utc).replace(tzinfo=None)
            from .models.messaging import utc_now
            if at>utc_now(): at=utc_now()
            title=str(meta.get('message','Commit')).split('\n',1)[0][:150] or 'Commit'
            verified.append((user.id,github_id,key,title,sha,at))
    except (requests.RequestException,ValueError,KeyError,TypeError,AttributeError):
        return {'error':'GitHub verification failed; redeliver.'},503
    # Recheck configuration after external calls; a disconnected repo cannot credit a delivery.
    # End the read transaction before taking locks: MySQL/TiDB snapshots must not
    # authorize an outdated configuration or membership after slow provider requests.
    db.session.rollback()
    locked_room=db.session.get(Room,room_id,with_for_update=True,populate_existing=True)
    if not locked_room or locked_room.archived_at: return {'error':'Room unavailable.'},409
    current=db.session.get(PulseSettings,room_id,with_for_update=True,populate_existing=True)
    if not current or current.repository!=original_repo or current.webhook_secret!=original_secret: return {'error':'Connection changed.'},409
    count=0
    for uid,github_id,key,title,sha,at in sorted(verified,key=lambda item:item[0]):
        user=db.session.get(User,uid,with_for_update=True,populate_existing=True)
        member=db.session.get(RoomMember,(room_id,uid),with_for_update=True,populate_existing=True)
        if not user or user.github_id!=github_id or not member: continue
        count+=credit(room_id,uid,'commit',None,title,key=key,url=f'https://github.com/{original_repo}/commit/{sha}',at=at)
    db.session.commit()
    return {'credited':count}
