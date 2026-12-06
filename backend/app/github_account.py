"""Account-owned, encrypted, expiring provider authorization."""
import base64
import hashlib
import hmac
import json
from time import time
from flask import current_app, session
from cryptography.fernet import Fernet, InvalidToken
from .auth.google import oauth
from .github_app_client import valid_id

FLOW_TTL=600
MAX_ACCESS_TTL=8*60*60

def cipher():
    key=current_app.secret_key
    if isinstance(key,str): key=key.encode()
    return Fernet(base64.urlsafe_b64encode(hmac.new(key,b'compose-github-app-account-v1',hashlib.sha256).digest()))

def fingerprint(user):
    return hashlib.sha256((user.github_app_authorization or '').encode()).hexdigest()

def seal(user,token):
    access=token.get('access_token')
    expires=token.get('expires_in',MAX_ACCESS_TTL)
    if not isinstance(access,str) or not 1<=len(access)<=512 or type(expires) not in (int,float) or not 0<expires<=365*86400:
        raise ValueError('Invalid provider authorization.')
    value={'uid':user.id,'gid':user.github_id,'token':access,'expires':int(time())+min(int(expires),MAX_ACCESS_TTL),
           'app':str(current_app.config['GITHUB_APP_ID'])}
    return cipher().encrypt(json.dumps(value,separators=(',',':')).encode()).decode()

def authorization(user):
    if not user or not user.github_id or not user.github_app_authorization: return None
    try:
        value=json.loads(cipher().decrypt(user.github_app_authorization.encode(),ttl=MAX_ACCESS_TTL))
        if value['uid']!=user.id or value['gid']!=user.github_id or value['expires']<=time() or value['app']!=str(current_app.config.get('GITHUB_APP_ID')):
            return None
        return value['token']
    except (InvalidToken,ValueError,KeyError,TypeError,AttributeError):
        return None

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
    auth=client.create_authorization_url(uri)
    client.save_authorize_data(redirect_uri=uri,**auth)
    session['github_app_flow']={'state':auth['state'],'uid':user.id,'version':user.session_version,
        'room':room,'started':int(time()),'identity':user.github_id,'credential':fingerprint(user)}
    return auth['url']
