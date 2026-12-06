"""GitHub App API client. User tokens prove access; app tokens read commits."""
import base64
import json
import re
from time import time
import requests
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import padding
from flask import current_app

KEYS = ('GITHUB_APP_ID','GITHUB_APP_SLUG','GITHUB_APP_CLIENT_ID','GITHUB_APP_CLIENT_SECRET',
        'GITHUB_APP_PRIVATE_KEY','GITHUB_APP_WEBHOOK_SECRET','GITHUB_APP_REDIRECT_URI')
REPO = re.compile(r'[A-Za-z0-9-]{1,39}/[A-Za-z0-9_.-]{1,100}')


class GitHubAppError(Exception):
    pass


def valid_id(value):
    return type(value) is int and 0 < value < 2**63


def enabled():
    config = current_app.config
    return (all(config.get(key) for key in KEYS)
            and str(config['GITHUB_APP_ID']).isdigit()
            and bool(re.fullmatch(r'[a-z0-9-]{1,100}', config['GITHUB_APP_SLUG']))
            and len(config['GITHUB_APP_WEBHOOK_SECRET']) >= 32)


def b64(value):
    return base64.urlsafe_b64encode(value).rstrip(b'=').decode('ascii')


def app_jwt():
    try:
        key = serialization.load_pem_private_key(
            current_app.config['GITHUB_APP_PRIVATE_KEY'].replace('\\n','\n').encode(), password=None)
        now = int(time())
        payload = {'iat':now-60,'exp':now+480,'iss':str(current_app.config['GITHUB_APP_ID'])}
        body = (b64(b'{"alg":"RS256","typ":"JWT"}')+'.'+b64(json.dumps(payload).encode())).encode()
        return body.decode()+'.'+b64(key.sign(body,padding.PKCS1v15(),hashes.SHA256()))
    except (ValueError,TypeError,AttributeError,KeyError):
        raise GitHubAppError('GitHub App credentials are invalid.') from None


def github(path, token, method='GET', body=None):
    try:
        response = requests.request(method,'https://api.github.com'+path,
            headers={'Accept':'application/vnd.github+json','Authorization':'Bearer '+token,
                     'X-GitHub-Api-Version':'2022-11-28'},
            json=body, timeout=(3,8), allow_redirects=False)
        response.raise_for_status()
        if not 200<=response.status_code<300:
            raise GitHubAppError('GitHub did not authorize this request.')
        value=response.json()
        if not isinstance(value,dict):
            raise GitHubAppError('Unexpected GitHub response.')
        return value
    except (requests.RequestException,ValueError,TypeError):
        raise GitHubAppError('GitHub access is unavailable. Reconnect and try again.') from None


def installations(token, page=1):
    data=github('/user/installations?per_page=100&page='+str(page),token)
    rows=data.get('installations',[])
    if not isinstance(rows,list): raise GitHubAppError('Invalid installation list.')
    return [r for r in rows if isinstance(r,dict) and valid_id(r.get('id'))
            and str(r.get('app_id'))==str(current_app.config['GITHUB_APP_ID']) and not r.get('suspended_at')]


def accessible_installation(token, installation_id):
    # Limit discovery work. A user can narrow the installation list in GitHub.
    for page in range(1,6):
        rows=installations(token,page)
        if any(r['id']==installation_id for r in rows): return True
        if not rows: break
    return False


def repositories(token, installation_id, page=1):
    if not valid_id(installation_id): raise GitHubAppError('Choose an installation.')
    data=github(f'/user/installations/{installation_id}/repositories?per_page=100&page={page}',token)
    rows=data.get('repositories',[])
    if not isinstance(rows,list): raise GitHubAppError('Invalid repository list.')
    return rows


def repo_allowed(row):
    return (isinstance(row,dict) and valid_id(row.get('id')) and isinstance(row.get('full_name'),str)
            and REPO.fullmatch(row['full_name']) and row['full_name'].split('/')[1] not in ('.','..')
            and isinstance(row.get('permissions'),dict) and row['permissions'].get('admin') is True
            and not row.get('archived') and not row.get('disabled'))


def installation_token(installation_id, repository_id):
    if not valid_id(installation_id) or not valid_id(repository_id):
        raise GitHubAppError('Invalid repository binding.')
    data=github(f'/app/installations/{installation_id}/access_tokens',app_jwt(),'POST',
                {'repository_ids':[repository_id],'permissions':{'contents':'read','metadata':'read'}})
    token=data.get('token')
    if not isinstance(token,str) or not token: raise GitHubAppError('GitHub installation unavailable.')
    return token
