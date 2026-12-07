"""Room admin connection flow. No manually copied webhook secrets."""
from flask import current_app, jsonify, request, session
from sqlalchemy.exc import IntegrityError
from . import rooms_bp
from .permissions import require_room, require_admin, RoomAccessError
from ..auth.google import oauth, private
from ..auth.services import session_user
from ..github_account import authorization, can_authorize, renew_authorization, begin, identity
from ..extensions import db
from ..models import User, PulseSettings
from ..github_app_client import (enabled, github, installations, accessible_installation,
    repositories, repo_allowed, installation_token, valid_id, GitHubAppError)

oauth.register(name='github_app', authorize_url='https://github.com/login/oauth/authorize',
    access_token_url='https://github.com/login/oauth/access_token',
    api_base_url='https://api.github.com/',
    client_kwargs={'code_challenge_method':'S256','default_timeout':10})


def result(code, **values):
    return private(jsonify(result=code,**values))


def room_admin(token,writing=False):
    room,member,role=require_room(token=token,writing=writing)
    require_admin(role)
    if room.archived_at: raise RoomAccessError('Room is archived.',403)
    if not enabled(): raise RoomAccessError('GitHub App is not configured.',503)
    return room,member


@rooms_bp.post('/<token>/pulse/github/start')
def start(token):
    room,member=room_admin(token)
    try:
        return result('authorize',url=begin(session_user(),room.token))
    except Exception:
        raise RoomAccessError('Could not start GitHub authorization.',503) from None


def selection(token,member):
    user=session_user()
    if not user or user.id!=member.user_id:
        raise RoomAccessError('Sign in again.',401)
    try: access=renew_authorization(user)
    except GitHubAppError as error: raise RoomAccessError(str(error),503) from None
    if not access:
        raise RoomAccessError('Renew GitHub repository access for your Compose account.',403)
    return access


@rooms_bp.get('/<token>/pulse/github/installations')
def list_installations(token):
    _,member=room_admin(token)
    access=selection(token,member)
    try:
        page=int(request.args.get('page',1))
        if not 1<=page<=5: raise ValueError()
        rows=installations(access,page)
        return result('installations',items=[{'id':str(r['id']),'account':str((r.get('account') or {}).get('login','GitHub account'))[:100]} for r in rows],
                      nextPage=page+1 if len(rows)==100 and page<5 else None)
    except ValueError: raise RoomAccessError('Invalid page.') from None
    except GitHubAppError as error: raise RoomAccessError(str(error),503) from None


@rooms_bp.get('/<token>/pulse/github/repositories')
def list_repositories(token):
    _,member=room_admin(token)
    access=selection(token,member)
    try:
        installation=int(request.args.get('installation','0'))
        page=int(request.args.get('page',1))
        if not valid_id(installation) or not 1<=page<=10: raise ValueError()
        if not accessible_installation(access,installation): raise RoomAccessError('Installation not available to your GitHub account.',403)
        rows=repositories(access,installation,page)
        return result('repositories',items=[{'id':str(r['id']),'name':r['full_name'],'private':bool(r.get('private'))}
            for r in rows if repo_allowed(r)],nextPage=page+1 if len(rows)==100 and page<10 else None)
    except ValueError: raise RoomAccessError('Invalid repository filter.') from None
    except GitHubAppError as error: raise RoomAccessError(str(error),503) from None


@rooms_bp.post('/<token>/pulse/github/connect')
def connect(token):
    room,member=room_admin(token)
    access=selection(token,member)
    credential=session_user().github_app_authorization
    values=request.get_json(silent=True)
    if not isinstance(values,dict) or values.get('consent') is not True:
        raise RoomAccessError('Confirm that commit titles and links will be visible to this room.')
    try:
        if not all(isinstance(values.get(k),str) and values[k].isascii() and values[k].isdigit() and len(values[k])<=19 for k in ('installation','repository')):
            raise ValueError()
        installation,repository=map(int,(values['installation'],values['repository']))
        if not valid_id(installation) or not valid_id(repository): raise ValueError()
    except (ValueError,KeyError): raise RoomAccessError('Choose a valid repository.') from None
    try:
        if not accessible_installation(access,installation): raise RoomAccessError('Installation access denied.',403)
        # Check current user permission AND actual installation access, not client claims.
        profile=github('/user',access)
        selected=github(f'/repositories/{repository}',access)
        if selected.get('id')!=repository or not repo_allowed(selected):
            raise RoomAccessError('You need administrator access to this repository.',403)
        scoped=installation_token(installation,repository)
        confirmed=github(f'/repositories/{repository}',scoped)
        if confirmed.get('id')!=repository or confirmed.get('full_name')!=selected['full_name']:
            raise RoomAccessError('Repository access changed. Reconnect.',409)
        gid,login=identity(profile)
    except ValueError: raise RoomAccessError('Invalid GitHub identity.',403) from None
    except GitHubAppError as error: raise RoomAccessError(str(error),503) from None
    # Recheck room/admin/session after network calls. Bind identity only on explicit connect.
    db.session.rollback()
    room,member=room_admin(token,writing=True)
    user=db.session.get(User,member.user_id,with_for_update=True,populate_existing=True)
    if not user or user.session_version!=session.get('version',0): raise RoomAccessError('Sign in again.',401)
    if user.github_id!=gid or user.github_app_authorization!=credential or not authorization(user):
        raise RoomAccessError('GitHub authorization changed. Try again.',409)
    user.github_login=login
    row=db.session.get(PulseSettings,room.id)
    if not row:
        row=PulseSettings(room_id=room.id,timezone='UTC')
        db.session.add(row)
    row.repository=selected['full_name'].lower()
    row.github_installation_id,row.github_repository_id=installation,repository
    row.webhook_secret=None
    try: db.session.commit()
    except IntegrityError:
        db.session.rollback()
        raise RoomAccessError('This GitHub account is linked to another Compose account.',409) from None
    return result('connected',repository=row.repository)


@rooms_bp.post('/<token>/pulse/github/cancel')
def cancel(token):
    room_admin(token)
    return result('cancelled')


@rooms_bp.get('/<token>/pulse/github/info')
def info(token):
    room_admin(token)
    return result('available',authorized=can_authorize(session_user()),login=session_user().github_login,installUrl='https://github.com/apps/'+current_app.config['GITHUB_APP_SLUG']+'/installations/new')
