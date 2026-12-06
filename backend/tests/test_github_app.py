import hashlib
import hmac
import json
import unittest
from unittest.mock import patch
from app.extensions import db
from app.models import User, PulseSettings, Contribution
from app.rooms.github_app import cipher
from sqlalchemy import select
import test_messaging as fixtures


class GithubAppTest(unittest.TestCase):
    setUp=fixtures.MessagingTest.setUp
    tearDown=fixtures.MessagingTest.tearDown
    sign_in=fixtures.MessagingTest.sign_in
    headers=fixtures.MessagingTest.headers
    write=fixtures.MessagingTest.write

    def configure(self):
        self.app.config.update(GITHUB_APP_ID='42',GITHUB_APP_SLUG='compose-test',
            GITHUB_APP_CLIENT_ID='test',GITHUB_APP_CLIENT_SECRET='test',
            GITHUB_APP_PRIVATE_KEY='test',GITHUB_APP_WEBHOOK_SECRET='s'*64,
            GITHUB_APP_REDIRECT_URI='https://example.com/api/github-app/callback')

    def selection(self):
        with self.client.session_transaction() as session:
            session['github_app_selection']={'room':self.token,'uid':1,'version':0,
                'encrypted':cipher().encrypt(b'user-access-token').decode()}

    def deliver(self,event,body,signed=True):
        raw=json.dumps(body).encode()
        signature=hmac.new(b's'*64,raw,hashlib.sha256).hexdigest() if signed else '0'*64
        return self.client.post('/api/github-app/webhook',data=raw,content_type='application/json',
            headers={'X-Hub-Signature-256':'sha256='+signature,'X-GitHub-Event':event})

    def test_selection_requires_room_admin_and_authorized_installation(self):
        self.configure()
        root=self.base+'/pulse/github'
        self.assertEqual(self.client.get(root+'/installations').status_code,403)
        self.selection()
        body={'installation':'8','repository':'99','consent':True}
        with patch('app.rooms.github_app.accessible_installation',return_value=False):
            self.assertEqual(self.write(root+'/connect',body).status_code,403)
        self.sign_in(2)
        self.assertEqual(self.client.get(root+'/info').status_code,403)
        self.sign_in(3)
        self.assertEqual(self.client.get(root+'/info').status_code,404)

    def test_connect_requires_admin_permission_and_preserves_manual_history(self):
        self.configure()
        self.selection()
        self.write(self.base+'/pulse/settings',{'repository':'owner/project'},'PUT')
        # A prior manual delivery must not be counted again after migration to the app.
        sha='a'*40
        key='commit:'+hashlib.sha256(f'commit:owner/project:{sha}'.encode()).hexdigest()
        db.session.add(Contribution(room_id=self.room_id,user_id=1,kind='commit',title='Existing',credit_key=key))
        db.session.commit()
        root=self.base+'/pulse/github'
        body={'installation':'8','repository':'99','consent':True}
        repo={'id':99,'full_name':'owner/project','permissions':{'admin':True}}
        def provider(path,token):
            return {'id':4321,'login':'owner'} if path=='/user' else repo
        with patch('app.rooms.github_app.accessible_installation',return_value=True),              patch('app.rooms.github_app.github',side_effect=provider),              patch('app.rooms.github_app.installation_token',return_value='scoped') as scoped:
            self.assertEqual(self.write(root+'/connect',{**body,'consent':False}).status_code,400)
            repo['permissions']['admin']=False
            self.assertEqual(self.write(root+'/connect',body).status_code,403)
            scoped.assert_not_called()
            repo['permissions']['admin']=True
            response=self.write(root+'/connect',body)
            self.assertEqual(response.status_code,200,response.json)
            scoped.assert_called_once_with(8,99)
        row=db.session.get(PulseSettings,self.room_id)
        self.assertEqual((row.github_installation_id,row.github_repository_id,row.repository),(8,99,'owner/project'))
        self.assertIsNone(row.webhook_secret)
        self.assertEqual(db.session.get(User,1).github_id,4321)
        self.assertEqual(self.client.get(self.base+'/pulse').json['githubConnection'],'app')
        event={'installation':{'id':8},'repository':{'id':99,'full_name':'owner/project'},
               'ref':'refs/heads/main','commits':[{'id':sha},{'id':'b'*40}]}
        def commit(path,token):
            return {'sha':path.rsplit('/',1)[1],'author':{'id':4321,'type':'User','login':'owner'},
                    'commit':{'author':{'date':'2026-01-01T00:00:00Z'},'message':'Verified'}}
        with patch('app.github_app.installation_token',return_value='scoped'),patch('app.github_app.github',side_effect=commit):
            self.assertEqual(self.deliver('push',event,False).status_code,403)
            self.assertEqual(self.deliver('push',{**event,'installation':{'id':9}}).json['credited'],0)
            self.assertEqual(self.deliver('push',event).json['credited'],1)
            self.assertEqual(self.deliver('push',event).json['credited'],0)
        self.assertEqual(len(db.session.scalars(select(Contribution).where(Contribution.room_id==self.room_id)).all()),2)
        self.assertEqual(self.deliver('installation_repositories',{'installation':{'id':8},'action':'removed',
            'repositories_removed':[{'id':99}]}).status_code,200)
        self.assertIsNone(db.session.get(PulseSettings,self.room_id).repository)
        self.assertEqual(len(db.session.scalars(select(Contribution).where(Contribution.room_id==self.room_id)).all()),2)

    def test_disabled_configuration_keeps_manual_connections(self):
        result=self.client.get(self.base+'/pulse')
        self.assertFalse(result.json['githubAppEnabled'])
        self.assertEqual(self.write(self.base+'/pulse/github/start',{}).status_code,503)
        self.assertEqual(self.write(self.base+'/pulse/settings',{'repository':'owner/project'},'PUT').status_code,200)
        self.assertEqual(self.client.get(self.base+'/pulse').json['githubConnection'],'manual')
