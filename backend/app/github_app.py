"""OAuth callback and signed, repository-scoped GitHub App event processing."""
import hashlib
import hmac
import re
from datetime import datetime, timezone
from time import time
from urllib.parse import quote
from authlib.integrations.base_client.errors import OAuthError
from flask import Blueprint, current_app, jsonify, redirect, request, session
from requests import RequestException
from sqlalchemy import select
from .auth.google import oauth, private
from .auth.services import session_user
from .extensions import db, csrf
from .models import Room, RoomMember, User, PulseSettings, Contribution
from .models.messaging import utc_now
from .contributions import credit
from .github_app_client import enabled, valid_id, installation_token, github, GitHubAppError, installations, repositories, accessible_installation, repo_allowed, REPO
from .github_account import authorization, begin, identity, seal, fingerprint, FLOW_TTL
from sqlalchemy.exc import IntegrityError

github_app_bp=Blueprint('github_app',__name__,url_prefix='/api/github-app')


def account_result(**values):
    return private(jsonify(**values))


@github_app_bp.get('/account')
def account():
    user=session_user()
    if not user: return {'error':'Sign in to manage GitHub.'},401
    available=enabled()
    return account_result(enabled=available,login=user.github_login,
        authorized=bool(available and authorization(user)),
        installUrl='https://github.com/apps/'+current_app.config['GITHUB_APP_SLUG']+'/installations/new' if available else None)


@github_app_bp.post('/account/start')
def account_start():
    user=session_user()
    if not user: return {'error':'Sign in to connect GitHub.'},401
    if not enabled(): return {'error':'GitHub App unavailable.'},503
    try: return account_result(url=begin(user))
    except (OAuthError,RequestException,ValueError,RuntimeError):
        return {'error':'Could not start GitHub authorization.'},503


@github_app_bp.get('/account/installations')
def account_installations():
    user=session_user()
    if not user: return {'error':'Sign in to manage GitHub.'},401
    access=authorization(user) if enabled() else None
    if not access: return {'error':'Authorize GitHub again.'},403
    try:
        page=int(request.args.get('page',1))
        if not 1<=page<=5: raise ValueError()
        rows=installations(access,page)
        return account_result(items=[{'id':str(r['id']),'account':str((r.get('account') or {}).get('login','GitHub account'))[:100]} for r in rows],
            nextPage=page+1 if len(rows)==100 and page<5 else None)
    except ValueError: return {'error':'Invalid page.'},400
    except GitHubAppError as error: return {'error':str(error)},503


@github_app_bp.get('/account/repositories')
def account_repositories():
    user=session_user()
    if not user: return {'error':'Sign in to manage GitHub.'},401
    access=authorization(user) if enabled() else None
    if not access: return {'error':'Authorize GitHub again.'},403
    try:
        installation=int(request.args.get('installation',0))
        page=int(request.args.get('page',1))
        if not valid_id(installation) or not 1<=page<=10: raise ValueError()
        if not accessible_installation(access,installation): return {'error':'Installation access denied.'},403
        rows=repositories(access,installation,page)
        return account_result(items=[{'id':str(r['id']),'name':r['full_name'],'private':bool(r.get('private')),
            'canManage':bool(repo_allowed(r))} for r in rows if isinstance(r,dict) and valid_id(r.get('id'))
            and isinstance(r.get('full_name'),str) and REPO.fullmatch(r['full_name']) and r['full_name'].split('/')[1] not in ('.','..')],
            nextPage=page+1 if len(rows)==100 and page<10 else None)
    except ValueError: return {'error':'Invalid repository filter.'},400
    except GitHubAppError as error: return {'error':str(error)},503


@github_app_bp.get('/callback')
def callback():
    user=session_user()
    flow=session.get('github_app_flow')
    state=request.args.get('state','')
    def finish(code):
        room=flow.get('room') if flow else None
        path='/dashboard/rooms/'+quote(room,safe='')+'?view=pulse&githubApp='+code if room else '/dashboard/settings?githubApp='+code
        return private(redirect(path))
    if not flow or not state.isascii() or not hmac.compare_digest(flow['state'],state): return finish('expired')
    session.pop('github_app_flow',None)
    if not enabled(): return finish('expired')
    client=oauth.github_app
    if not user or user.id!=flow['uid'] or user.session_version!=flow['version'] or not 0<=time()-flow['started']<=FLOW_TTL:
        client.framework.clear_state_data(session,state)
        return finish('expired')
    def room_allowed():
        if not flow.get('room'): return True
        room=db.session.scalar(select(Room).where(Room.token==flow['room']))
        member=db.session.get(RoomMember,(room.id,flow['uid'])) if room else None
        return bool(room and not room.archived_at and member and (room.owner_id==flow['uid'] or member.role=='admin'))
    if not room_allowed():
        client.framework.clear_state_data(session,state)
        return finish('expired')
    try:
        token=client.authorize_access_token()
        access=token.get('access_token')
        if not isinstance(access,str) or not 1<=len(access)<=512: return finish('failed')
        gid,login=identity(github('/user',access))
        db.session.rollback()
        user=db.session.get(User,flow['uid'],with_for_update=True,populate_existing=True)
        if not user or user.session_version!=flow['version'] or user.github_id!=flow.get('identity') or fingerprint(user)!=flow.get('credential') or not room_allowed():
            return finish('expired')
        if user.github_id is not None and user.github_id!=gid: return finish('conflict')
        user.github_id,user.github_login=gid,login
        user.github_app_authorization=seal(user,token)
        db.session.commit()
        return finish('select' if flow.get('room') else 'linked')
    except IntegrityError:
        db.session.rollback()
        return finish('conflict')
    except (OAuthError,RequestException,ValueError,TypeError,KeyError,GitHubAppError,RuntimeError):
        db.session.rollback()
        return finish('failed')


def signed():
    secret=current_app.config.get('GITHUB_APP_WEBHOOK_SECRET','')
    signature=request.headers.get('X-Hub-Signature-256','')
    return bool(secret and len(secret)>=32 and signature.isascii() and hmac.compare_digest(
        signature,'sha256='+hmac.new(secret.encode(),request.get_data(),hashlib.sha256).hexdigest()))


def matching(installation,repository=None):
    query=select(PulseSettings.room_id).where(PulseSettings.github_installation_id==installation)
    if repository is not None: query=query.where(PulseSettings.github_repository_id==repository)
    return list(db.session.scalars(query.order_by(PulseSettings.room_id)))


@github_app_bp.post('/webhook')
@csrf.exempt
def webhook():
    request.max_content_length=2*1024*1024
    if not enabled(): return {'error':'GitHub App unavailable.'},503
    if not signed(): return {'error':'Invalid signature.'},403
    event=request.headers.get('X-GitHub-Event')
    if event=='ping': return {'ok':True}
    data=request.get_json(silent=True)
    if not isinstance(data,dict): return {'error':'Invalid delivery.'},400
    installation=data.get('installation')
    iid=installation.get('id') if isinstance(installation,dict) else None
    if not valid_id(iid): return {'ignored':True}
    if event in ('installation','installation_repositories'):
        action=data.get('action')
        removed=data.get('repositories_removed',[])
        all_removed=event=='installation' and action in ('deleted','suspend')
        if not all_removed and not (event=='installation_repositories' and action=='removed' and isinstance(removed,list)):
            return {'ignored':True}
        ids={r['id'] for r in removed if isinstance(r,dict) and valid_id(r.get('id'))} if isinstance(removed,list) else set()
        room_ids=matching(iid)
        db.session.rollback()
        for room_id in room_ids:
            room=db.session.get(Room,room_id,with_for_update=True,populate_existing=True)
            row=db.session.get(PulseSettings,room_id,with_for_update=True,populate_existing=True)
            if room and row and row.github_installation_id==iid and (all_removed or row.github_repository_id in ids):
                row.github_installation_id=row.github_repository_id=None
                row.repository=row.webhook_secret=None
        db.session.commit()
        return {'ok':True}
    if event!='push' or data.get('deleted') or not str(data.get('ref','')).startswith('refs/heads/'): return {'ignored':True}
    repo=data.get('repository')
    rid=repo.get('id') if isinstance(repo,dict) else None
    if not valid_id(rid): return {'error':'Invalid repository.'},400
    name=repo.get('full_name')
    from .github_app_client import REPO
    if not isinstance(name,str) or not REPO.fullmatch(name) or name.split('/')[1] in ('.','..'): return {'error':'Invalid repository.'},400
    name=name.lower()
    commits=data.get('commits')
    size=data.get('size',len(commits) if isinstance(commits,list) else 0)
    if not isinstance(commits,list) or len(commits)>100 or type(size) is not int or not 0<=size<=len(commits):
        return {'error':'Incomplete or oversized push.'},422
    shas=set()
    for item in commits:
        sha=item.get('id') if isinstance(item,dict) else None
        if not isinstance(sha,str) or not re.fullmatch(r'[0-9a-f]{40}',sha): return {'error':'Invalid commit.'},400
        shas.add(sha)
    room_ids=matching(iid,rid)
    db.session.rollback()
    if not room_ids or not shas: return {'credited':0}
    verified=[]
    try:
        access=installation_token(iid,rid)
        # Verify each distinct commit only once even when the repository serves several rooms.
        for sha in sorted(shas):
            value=github(f'/repos/{name}/commits/{sha}',access)
            if value.get('sha')!=sha: return {'error':'Commit identity mismatch.'},422
            author=value.get('author')
            if not isinstance(author,dict) or author.get('type')!='User' or str(author.get('login','')).endswith('[bot]'): continue
            gid=author.get('id')
            if not valid_id(gid): continue
            meta=value['commit']
            at=datetime.fromisoformat(meta['author']['date'].replace('Z','+00:00')).astimezone(timezone.utc).replace(tzinfo=None)
            title=str(meta.get('message','Commit')).split('\n',1)[0][:150] or 'Commit'
            key='commit:'+hashlib.sha256(f'commit:{name}:{sha}'.encode()).hexdigest()
            verified.append((gid,key,title,sha,min(at,utc_now())))
    except (GitHubAppError,ValueError,KeyError,TypeError,AttributeError):
        return {'error':'GitHub verification unavailable; redeliver.'},503
    count=0
    for room_id in room_ids:
        room=db.session.get(Room,room_id,with_for_update=True,populate_existing=True)
        current=db.session.get(PulseSettings,room_id,with_for_update=True,populate_existing=True)
        if not room or room.archived_at or not current or (current.github_installation_id,current.github_repository_id,current.repository)!=(iid,rid,name):
            db.session.rollback()
            continue
        for gid,key,title,sha,at in sorted(verified,key=lambda x:x[0]):
            user=db.session.scalar(select(User).where(User.github_id==gid).with_for_update().execution_options(populate_existing=True))
            if not user or not db.session.get(RoomMember,(room_id,user.id),with_for_update=True,populate_existing=True): continue
            count+=credit(room_id,user.id,'commit',None,title,key=key,url=f'https://github.com/{name}/commit/{sha}',at=at)
        db.session.commit()
    return {'credited':count}
