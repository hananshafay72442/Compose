import hashlib
import hmac
import json
import unittest
from unittest.mock import patch
from app.extensions import db
from app.models import User, PulseSettings, Contribution, Room, RoomMember
from app.github_account import seal, authorization, can_authorize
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
        user=db.session.get(User,1)
        user.github_id,user.github_login=4321,'owner'
        user.github_app_authorization=seal(user,{'access_token':'user-access-token','expires_in':3600})
        db.session.commit()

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

    def test_settings_overview_respects_membership_and_room_connections_are_independent(self):
        self.configure()
        self.selection()
        root='/api/github-app/account'
        status=self.client.get(root)
        self.assertEqual(status.json['login'],'owner')
        self.assertNotIn('user-access-token',status.get_data(as_text=True))
        self.assertTrue(status.json['repositoryAccess'])
        self.assertEqual(self.client.get(root+'/repositories?installation=8').status_code,404)
        second=Room(token='654321',room_name='Second project',owner_id=1)
        hidden=Room(token='654322',room_name='Private project',owner_id=3)
        db.session.add_all([second,hidden])
        db.session.flush()
        second_id,hidden_id=second.id,hidden.id
        db.session.add_all([RoomMember(room_id=second_id,user_id=1,role='owner'),
            RoomMember(room_id=hidden_id,user_id=3,role='owner'),
            PulseSettings(room_id=hidden_id,timezone='UTC',repository='private/hidden')])
        db.session.commit()
        self.assertEqual(self.client.get(root+'/rooms').json['items'],[])
        repo={'id':99,'full_name':'owner/project','permissions':{'admin':True}}
        def provider(path,token):
            return {'id':4321,'login':'owner'} if path=='/user' else repo
        body={'installation':'8','repository':'99','consent':True}
        with patch('app.rooms.github_app.accessible_installation',return_value=True), patch('app.rooms.github_app.github',side_effect=provider), patch('app.rooms.github_app.installation_token',return_value='scoped'):
            for room_path in (self.base,'/api/room/654321'):
                response=self.write(room_path+'/pulse/github/connect',body)
                self.assertEqual(response.status_code,200,response.json)
        response=self.client.get(root+'/rooms')
        self.assertEqual(response.status_code,200)
        self.assertEqual({item['token'] for item in response.json['items']},{self.token,'654321'})
        self.assertTrue(all(item['repository']=='owner/project' for item in response.json['items']))
        self.sign_in(2)
        self.assertEqual([item['token'] for item in self.client.get(root+'/rooms').json['items']],[self.token])
        self.assertFalse(self.client.get(root+'/rooms').json['items'][0]['canManage'])
        self.sign_in(3)
        self.assertEqual([item['token'] for item in self.client.get(root+'/rooms').json['items']],['654322'])
        self.sign_in(1)
        self.assertEqual(self.write(self.base+'/pulse/settings',{'repository':None},'PUT').status_code,200)
        self.assertEqual([item['token'] for item in self.client.get(root+'/rooms').json['items']],['654321'])
        self.assertEqual(db.session.get(User,1).github_id,4321)
        self.assertEqual(db.session.get(PulseSettings,second_id).repository,'owner/project')
        self.assertEqual(self.client.get(root+'/rooms?before=-1').status_code,400)
        self.sign_in(None)
        self.assertEqual(self.client.get(root+'/rooms').status_code,401)

    def test_account_credentials_are_encrypted_and_bound_to_identity(self):
        self.configure()
        self.selection()
        user=db.session.get(User,1)
        self.assertNotIn('user-access-token',user.github_app_authorization)
        self.assertEqual(authorization(user),'user-access-token')
        other=db.session.get(User,2)
        other.github_id=1234
        other.github_app_authorization=user.github_app_authorization
        self.assertIsNone(authorization(other))
        user.github_app_authorization='invalid'
        self.assertIsNone(authorization(user))
        db.session.rollback()


    def test_account_authorization_shared_across_independent_browser_sessions(self):
        self.configure()
        self.selection()
        mobile=self.app.test_client()
        with mobile.session_transaction() as session:
            session['user_id']=1
        root=self.base+'/pulse/github'
        self.assertEqual(mobile.get('/api/github-app/account').json['login'],'owner')
        self.assertTrue(mobile.get(root+'/info').json['authorized'])
        with patch('app.rooms.github_app.installations',return_value=[]) as provider:
            self.assertEqual(mobile.get(root+'/installations').status_code,200)
            provider.assert_called_once_with('user-access-token',1)
        with mobile.session_transaction() as session:
            session['user_id']=2
        self.assertIsNone(mobile.get('/api/github-app/account').json['login'])
        self.assertFalse(mobile.get('/api/github-app/account').json['repositoryAccess'])
        self.assertEqual(mobile.get(root+'/installations').status_code,403)

    def test_expired_access_is_rotated_once_for_all_devices(self):
        self.configure()
        user=db.session.get(User,1)
        user.github_id,user.github_login=4321,'owner'
        from time import time
        with patch('app.github_account.time',return_value=time()-120):
            user.github_app_authorization=seal(user,{'access_token':'expired-access','expires_in':60,
                'refresh_token':'old-refresh','refresh_token_expires_in':3600})
        db.session.commit()
        self.assertIsNone(authorization(user))
        self.assertTrue(can_authorize(user))
        self.assertNotIn('old-refresh',user.github_app_authorization)
        mobile=self.app.test_client()
        with mobile.session_transaction() as session:
            session['user_id']=1
        root=self.base+'/pulse/github'
        with patch('app.github_account.rotate',return_value={'access_token':'new-access','expires_in':3600,
             'refresh_token':'new-refresh','refresh_token_expires_in':7200}) as rotate, patch('app.rooms.github_app.installations',return_value=[]) as provider:
            self.assertEqual(mobile.get(root+'/installations').status_code,200)
            self.assertEqual(self.client.get(root+'/installations').status_code,200)
            rotate.assert_called_once_with('old-refresh')
            self.assertEqual(provider.call_count,2)
            self.assertTrue(all(call.args==('new-access',1) for call in provider.call_args_list))
        self.assertEqual(authorization(db.session.get(User,1)),'new-access')
        self.assertNotIn('new-refresh',db.session.get(User,1).github_app_authorization)

    def test_revoked_refresh_preserves_identity_and_requires_renewal(self):
        self.configure()
        user=db.session.get(User,1)
        user.github_id,user.github_login=4321,'owner'
        from time import time
        with patch('app.github_account.time',return_value=time()-120):
            user.github_app_authorization=seal(user,{'access_token':'expired','expires_in':60,
                'refresh_token':'revoked','refresh_token_expires_in':3600})
        db.session.commit()
        with patch('app.github_account.rotate',return_value=None):
            self.assertEqual(self.client.get(self.base+'/pulse/github/installations').status_code,403)
        result=self.client.get('/api/github-app/account').json
        self.assertEqual(result['login'],'owner')
        self.assertFalse(result['repositoryAccess'])
