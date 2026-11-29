"""Authorized low-volume live smoke test. Fixed host; no production user credentials."""
import concurrent.futures as futures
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
        for i in range(10):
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
        if data['room']['memberCount']!=10:raise RuntimeError('Room member count mismatch')
        endpoints=[('workspace',root+'/workspace'),('search',root+'/search?q=benchmark'),('library',root+'/resources'),('pulse',root+'/pulse')]
        # 64 measured reads maximum, in spaced waves; no concurrent authentication.
        for n in (1,5,10):
            stage=[]
            for label,path in endpoints:
                def read(s):
                    try:
                        r,ms=request(s,'GET',path)
                        return {'endpoint':label,'status':r.status_code,'ms':ms}
                    except requests.RequestException:
                        return {'endpoint':label,'status':'network_error','ms':20000}
                with futures.ThreadPoolExecutor(max_workers=n) as p:
                    batch=list(p.map(read,[s for _,s in accounts[:n]]))
                stage.extend(batch)
                if any(r['status']!=200 or r['ms']>5000 for r in batch):
                    result['stages'].append({'users':n,**stats(stage),'samples':stage})
                    raise RuntimeError('Stopped at error or latency above 5 seconds')
                time.sleep(2)
            result['stages'].append({'users':n,**stats(stage),'samples':stage})
        # Use one account and a small, bounded sequence to verify live throttling.
        # Stop immediately after the first 429; never drive an unbounded request loop.
        path=root+'/search?q=benchmark'
        s=accounts[0][1]
        burst=[]
        for _ in range(16):
            r,ms=request(s,'GET',path)
            burst.append({'status':r.status_code,'ms':ms,'retry_after':r.headers.get('Retry-After')})
            if r.status_code==429:break
            if r.status_code!=200 or ms>5000:raise RuntimeError('Stopped rate-limit check at error or slow response')
            time.sleep(.1)
        other,other_ms=request(accounts[1][1],'GET',path)
        time.sleep(6)
        recovery,recovery_ms=request(s,'GET',path)
        result['live_rate_limit']={'burst':burst,'other_account':{'status':other.status_code,'ms':other_ms},'recovery':{'status':recovery.status_code,'ms':recovery_ms}}
        result['live_rate_limit']['passed']=burst[-1]['status']==429 and other.status_code==200 and recovery.status_code==200
        result['passed']=all(x['status']==200 for stage in result['stages'] for x in stage['samples']) and result['live_rate_limit']['passed']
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
