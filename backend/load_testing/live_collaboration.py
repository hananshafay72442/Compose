"""Authorized low-volume live smoke test. Fixed host; no production user credentials."""
import concurrent.futures as futures
import subprocess
import socketio
from threading import Event
from uuid import uuid4
import json, math, os, secrets, time
from collections import Counter
from pathlib import Path
import requests

BASE='https://compose-lpcn.onrender.com'
RUN=secrets.token_hex(5)
PASSWORD=secrets.token_urlsafe(24)
rows=[]
accounts=[]
room=None
result={'run':RUN,'environment':'Live Render/TiDB','setup':[],'stages':[],'cleanup':[]}
def request(s,method,path,body=None):
    headers={'Referer':BASE+'/register','Origin':BASE}
    if method!='GET':
        token=s.get(BASE+'/api/auth/csrf',timeout=15,allow_redirects=False)
        token.raise_for_status()
        headers['X-CSRFToken']=token.json()['csrf_token']
    start=time.perf_counter()
    r=s.request(method,BASE+path,json=body,headers=headers,timeout=20,allow_redirects=False)
    return r,round((time.perf_counter()-start)*1000,2)
def check(s,method,path,body=None,status=200):
    r,ms=request(s,method,path,body)
    if r.status_code!=status:
        try:
            data=r.json()
            detail=data.get('error') or data.get('errors') or ''
            if not isinstance(detail,(str,dict,list)):detail=''
            detail=str(detail)[:180]
        except ValueError:detail='Non-JSON response'
        raise RuntimeError(f'{method} {path.split("?")[0]}: HTTP {r.status_code} ({detail})')
    return r.json(),ms
def stats(items):
    ms=sorted(r['ms'] for r in items if r['status']==200)
    q=lambda p:round(ms[max(0,math.ceil(p*len(ms))-1)],2) if ms else None
    return {'requests':len(items),'status_counts':dict(Counter(str(r['status']) for r in items)),'p50_ms':q(.5),'p95_ms':q(.95),'max_ms':q(1)}
def main():
    global room
    try:
        with requests.Session() as s:
            v,_=check(s,'GET','/api/auth/registration/verification')
            g,_=check(s,'GET','/api/auth/google/status')
            if v.get('loadTestMode') is not True or v.get('required') is not False or g.get('enabled') is not False:
                raise RuntimeError('Test auth mode not confirmed; no accounts created')
        result['test_auth_confirmed']=True
        for i in range(3):
            email=f'loadtest-{RUN}-{i}@example.com'
            s=requests.Session()
            name=f'Load test {RUN} {i}'
            _,ms=check(s,'POST','/api/auth/registration',{'name':name,'email':email,'password':PASSWORD,'confirm_password':PASSWORD},201)
            accounts.append((email,s))
            result['setup'].append({'operation':'registration','ms':ms})
            _,ms=check(s,'POST','/api/auth/login',{'email':email,'password':PASSWORD})
            result['setup'].append({'operation':'login','ms':ms})
            me,_=check(s,'GET','/api/auth/me')
            if me['user']['email']!=email:raise RuntimeError('Identity mismatch')
            time.sleep(1.5)
        owner=accounts[0][1]
        name=f'Load test {RUN}'
        data,_=check(owner,'POST','/api/room',{'roomName':name,'description':'Temporary isolated benchmark','preset':'project'},201)
        room=data['token']
        root='/api/room/'+room
        data,_=check(owner,'GET',root+'/workspace')
        if data['room']['roomName']!=name or not data['room']['isOwner']:raise RuntimeError('Room identity mismatch')
        invite=data['room']['inviteCode']
        for _,s in accounts[1:]:
            check(s,'POST','/api/room/join',{'token':invite})
            time.sleep(.7)
        data,_=check(owner,'GET',root+'/workspace')
        if data['room']['memberCount']!=3:raise RuntimeError('Room member count mismatch')
        # Three real WebSocket clients, one shared document, and isolated data only.
        doc,_=check(owner,'POST',root+'/documents',{'title':'Live collaboration regression'},201)
        docpath=root+'/documents/'+str(doc['id'])
        tickets=[check(s,'POST',docpath+'/collaboration-ticket',{})[0] for _,s in accounts]
        node=subprocess.run(['node','collaboration/live-document-test.mjs'],input=json.dumps(tickets),text=True,capture_output=True,timeout=45)
        try: result['document']=json.loads(node.stdout)
        except ValueError: result['document']={'passed':False,'error':'No structured document result'}
        if node.returncode==0:
            for attempt in range(10):
                saved,_=check(owner,'GET',docpath)
                text=' '.join(block['text'] for block in saved['blocks'])
                if all(f'peer-{i}-edit' in text for i in range(3)):
                    result['document']['persisted']=True
                    break
                time.sleep(1)
            else: result['document']['persisted']=False
        else: result['document']['persisted']=False
        result['document']['passed']=bool(result['document'].get('passed') and result['document']['persisted'])
        sockets=[]
        try:
            workspace,_=check(owner,'GET',root+'/workspace')
            room_id=workspace['room']['id']
            group_id=workspace['groups'][0]['id']
            arrivals=[Event() for _ in accounts]
            arrival_ms=[None]*len(accounts)
            started=[0]
            for i,(_,s) in enumerate(accounts):
                csrf=s.get(BASE+'/api/auth/csrf',timeout=15).json()['csrf_token']
                client=socketio.Client(http_session=s,reconnection=False,logger=False,engineio_logger=False)
                def changed(data,i=i):
                    if data.get('roomId')==room_id and data.get('groupId')==group_id and started[0]:
                        arrival_ms[i]=round((time.perf_counter()-started[0])*1000,2)
                        arrivals[i].set()
                client.on('msg:changed',changed)
                client.connect(BASE,auth={'csrfToken':csrf},transports=['websocket'],wait_timeout=10)
                sockets.append(client)
                ack=client.call('msg:join',{'roomId':room_id,'groupId':group_id},timeout=10)
                if not ack.get('ok'):raise RuntimeError('Message subscription rejected')
            started[0]=time.perf_counter()
            message_path=f'/api/rooms/{room_id}/groups/{group_id}/messages'
            message,_=check(owner,'POST',message_path,{'body':'Synthetic realtime test '+RUN,'clientId':str(uuid4())},201)
            delivered=all(event.wait(8) for event in arrivals)
            history,_=check(accounts[1][1],'GET',message_path)
            result['messaging']={'clients':len(sockets),'signal_latency_ms':arrival_ms,'persisted':any(m['id']==message['id'] for m in history['messages']),'passed':delivered and any(m['id']==message['id'] for m in history['messages'])}
            for client in sockets:
                ack=client.call('board:join',room,timeout=10)
                if not ack.get('ok'):raise RuntimeError('Whiteboard join rejected')
            keys=[str(uuid4()) for _ in sockets]
            def draw(i):
                start=time.perf_counter()
                ack=sockets[i].call('board:commit',{'key':keys[i],'element':{'tool':'line','color':'#6452eb','strokeWidth':2,'points':[{'x':10+i*20,'y':20},{'x':20+i*20,'y':40}]}},timeout=12)
                return {'ok':bool(ack.get('ok')),'ms':round((time.perf_counter()-start)*1000,2)}
            with futures.ThreadPoolExecutor(max_workers=3) as pool:
                commits=list(pool.map(draw,range(3)))
            snapshot=sockets[0].call('board:join',room,timeout=10)
            count=len(snapshot.get('board',{}).get('elements',[]))
            result['whiteboard']={'commits':commits,'persisted_elements':count,'passed':all(c['ok'] for c in commits) and count==3}
        except Exception as e:
            result['socket_error']=type(e).__name__+': '+str(e)[:160]
        finally:
            for client in sockets:
                try:client.disconnect()
                except Exception:pass
        result['passed']=all(result.get(name,{}).get('passed') for name in ('document','messaging','whiteboard'))
    except Exception as e:
        result['passed']=False
        result['error']=str(e)[:250]
    finally:
        # Only delete the uniquely named room and accounts created in this run.
        if room and accounts:
            try:
                s=accounts[0][1]
                data,_=check(s,'GET','/api/room/'+room)
                if data.get('roomName')!=f'Load test {RUN}' or not data.get('isOwner'):raise RuntimeError('Room identity mismatch')
                check(s,'DELETE','/api/room/'+room,{'confirmation':'DELETE'})
                result['cleanup'].append({'room':'deleted'})
            except Exception as e:result['cleanup'].append({'room':'failed','error':str(e)[:150]})
        for email,s in reversed(accounts):
            try:
                check(s,'POST','/api/auth/login',{'email':email,'password':PASSWORD})
                me,_=check(s,'GET','/api/auth/me')
                if me['user']['email']!=email:raise RuntimeError('Identity mismatch')
                check(s,'DELETE','/api/account',{'confirmation':'DELETE'})
                result['cleanup'].append({'account':email,'status':'deleted'})
            except Exception as e:result['cleanup'].append({'account':email,'status':'failed','error':str(e)[:150]})
            s.close()
            time.sleep(1)
        Path('live-smoke-results.json').write_text(json.dumps(result,indent=2))
        print(json.dumps(result,indent=2))
    if not result['passed'] or any(x.get('status')=='failed' or x.get('room')=='failed' for x in result['cleanup']):raise SystemExit(1)
if __name__=='__main__':main()
