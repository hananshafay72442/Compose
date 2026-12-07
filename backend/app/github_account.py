"""Account-owned, encrypted, expiring provider authorization."""
import base64
import hashlib
import hmac
import json
from time import time
from flask import current_app, session
import requests
from .extensions import db
from .models import User
from cryptography.fernet import Fernet, InvalidToken
from .auth.google import oauth
from .github_app_client import valid_id, GitHubAppError

FLOW_TTL=600
MAX_ACCESS_TTL=8*60*60
MAX_REFRESH_TTL=15897600

def cipher():
    key=current_app.secret_key
    if isinstance(key,str): key=key.encode()
    return Fernet(base64.urlsafe_b64encode(hmac.new(key,b'compose-github-app-account-v1',hashlib.sha256).digest()))

def fingerprint(user):
    return hashlib.sha256((user.github_app_authorization or '').encode()).hexdigest()

def valid_token(token):
    return isinstance(token,str) and 1<=len(token)<=512


def lifetime(value,maximum):
    if type(value) not in (int,float) or not 0<value<=365*86400:
        raise ValueError('Invalid provider authorization.')
    return min(int(value),maximum)


def seal(user,token):
    access=token.get('access_token')
    if not valid_token(access):
        raise ValueError('Invalid provider authorization.')
    now=int(time())
    value={'uid':user.id,'gid':user.github_id,'token':access,
           'expires':now+lifetime(token.get('expires_in',MAX_ACCESS_TTL),MAX_ACCESS_TTL),
           'app':str(current_app.config['GITHUB_APP_ID'])}
    refresh=token.get('refresh_token')
    if refresh is not None:
        if not valid_token(refresh): raise ValueError('Invalid refresh authorization.')
        value['refresh']=refresh
        value['refresh_expires']=now+lifetime(token.get('refresh_token_expires_in'),MAX_REFRESH_TTL)
    return cipher().encrypt(json.dumps(value,separators=(',',':')).encode()).decode()


def credential(user):
    if not user or not user.github_id or not user.github_app_authorization: return None
    try:
        value=json.loads(cipher().decrypt(user.github_app_authorization.encode(),ttl=MAX_REFRESH_TTL))
        if value['uid']!=user.id or value['gid']!=user.github_id or value['app']!=str(current_app.config.get('GITHUB_APP_ID')):
            return None
        if not valid_token(value['token']) or type(value['expires']) is not int: return None
        return value
    except (InvalidToken,ValueError,KeyError,TypeError,AttributeError):
        return None


def authorization(user):
    value=credential(user)
    return value['token'] if value and value['expires']>time() else None


def refreshable(value):
    return bool(value and valid_token(value.get('refresh')) and type(value.get('refresh_expires')) is int
                and value['refresh_expires']>time())


def can_authorize(user):
    return bool(authorization(user) or refreshable(credential(user)))


def rotate(refresh):
    try:
        response=requests.post('https://github.com/login/oauth/access_token',
            headers={'Accept':'application/json'},
            data={'client_id':current_app.config['GITHUB_APP_CLIENT_ID'],
                  'client_secret':current_app.config['GITHUB_APP_CLIENT_SECRET'],
                  'grant_type':'refresh_token','refresh_token':refresh},
            timeout=(3,8),allow_redirects=False)
        value=response.json()
        if isinstance(value,dict) and value.get('error') in ('bad_refresh_token','invalid_grant','expired_token'):
            return None
        if not 200<=response.status_code<300 or not isinstance(value,dict) or value.get('error'):
            raise GitHubAppError('GitHub authorization renewal is unavailable. Try again or renew access.')
        if not valid_token(value.get('refresh_token')):
            raise GitHubAppError('GitHub did not return renewed authorization. Renew access.')
        return value
    except (requests.RequestException,ValueError,TypeError):
        raise GitHubAppError('GitHub authorization renewal is unavailable. Try again or renew access.') from None


def renew_authorization(user):
    """Rotate an expired account token under a user-row lock, never in browser storage."""
    if not user: return None
    access=authorization(user)
    if access: return access
    if not refreshable(credential(user)): return None
    uid=user.id
    # No writes have occurred in callers before selection. Release read locks before
    # taking the account lock, then re-read in case another device already rotated.
    db.session.rollback()
    try:
        user=db.session.get(User,uid,with_for_update=True,populate_existing=True)
        if not user or user.id!=session.get('user_id') or user.session_version!=session.get('version',0):
            db.session.rollback()
            return None
        access=authorization(user)
        if access:
            db.session.rollback()
            return access
        value=credential(user)
        if not refreshable(value):
            db.session.rollback()
            return None
        token=rotate(value['refresh'])
        if token is None:
            user.github_app_authorization=None
            db.session.commit()
            return None
        user.github_app_authorization=seal(user,token)
        access=authorization(user)
        db.session.commit()
        return access
    except (ValueError,TypeError,KeyError):
        db.session.rollback()
        raise GitHubAppError('GitHub authorization could not be renewed. Renew access.') from None
    except Exception:
        db.session.rollback()
        raise


def identity(profile):
    gid,login=profile.get('id'),profile.get('login')
    if not valid_id(gid) or not isinstance(login,str) or not 1<=len(login)<=39 or not login.isascii() or not login.replace('-','').isalnum():
        raise ValueError('Invalid GitHub identity.')
    return gid,login

def begin(user,room=None):
    previous=session.pop('github_app_flow',None)
    session.pop('github_app_selection',None)
    client=oauth.github_app
    if previous: client.framework.clear_state_data(session,previous['state'])
    uri=current_app.config['GITHUB_APP_REDIRECT_URI']
    auth=client.create_authorization_url(uri,scope='offline_access')
    client.save_authorize_data(redirect_uri=uri,**auth)
    session['github_app_flow']={'state':auth['state'],'uid':user.id,'version':user.session_version,
        'room':room,'started':int(time()),'identity':user.github_id,'credential':fingerprint(user)}
    return auth['url']
