"""Bounded localhost benchmark: no public targets, no destructive writes."""
import concurrent.futures as cf
import json
import math
from pathlib import Path
import time
import threading
from collections import Counter
import requests

BASE='http://127.0.0.1:5099'
ROOM='/api/room/123456'
PASSWORD='compose-local-test-password'
def req(s,path,**kw):
    return s.get(BASE+path,timeout=10,**kw)
def login(i):
    s=requests.Session()
    csrf=req(s,'/api/auth/csrf').json()['csrf_token']
    r=s.post(BASE+'/api/auth/login',json={'email':f'loadtest-{i}@example.com','password':PASSWORD},headers={'X-CSRFToken':csrf},timeout=15)
    r.raise_for_status()
    return s
def describe(rows):
    by=Counter(str(r['status']) for r in rows)
    times=sorted(r['ms'] for r in rows if r['status']==200)
    p=lambda q:round(times[max(0,math.ceil(len(times)*q)-1)],2) if times else None
    return {'requests':len(rows),'status_counts':dict(by),'p50_ms':p(.5),'p95_ms':p(.95),'max_ms':p(1),'errors':[r for r in rows if r['status'] not in (200,429)][:10]}
def timed(s,path):
    start=time.perf_counter()
    try:
        r=req(s,path)
        return {'path':path,'status':r.status_code,'ms':(time.perf_counter()-start)*1000}
    except requests.RequestException as e:
        return {'path':path,'status':'network_error','ms':(time.perf_counter()-start)*1000,'error':str(e)[:160]}
def main():
    for i in range(60):
        try:
            if requests.get(BASE+'/benchmark-health',timeout=1).ok:break
        except requests.RequestException:pass
        time.sleep(1)
    else: raise RuntimeError('Isolated server did not start')
    users=[]
    try:
        for i in range(27):
            if i:
                time.sleep(0.35)  # Leave time for the global sign-in budget to refill.
            users.append(login(i))
        # One endpoint burst, then verify account isolation and token refill.
        path=ROOM+'/search?q=Project'
        burst=[timed(users[0],path) for _ in range(15)]
        other=timed(users[1],path)
        time.sleep(2.3)
        recovery=timed(users[0],path)
        rate={'burst':describe(burst),'other_account':other,'after_refill':recovery}
        rate['passed']=any(r['status']==429 for r in burst) and all(r['status'] in (200,429) for r in burst) and other['status']==200 and recovery['status']==200
        stages=[]
        endpoints=[ROOM+'/workspace',ROOM+'/search?q=Project',ROOM+'/resources',ROOM+'/pulse']
        for n in (1,5,10,25):
            gate=threading.Barrier(n)
            def worker(s):
                gate.wait(timeout=15)
                return [timed(s,path) for _ in range(2) for path in endpoints]
            begin=time.perf_counter()
            with cf.ThreadPoolExecutor(max_workers=n) as pool:
                rows=[row for group in pool.map(worker,users[2:2+n]) for row in group]
            elapsed=time.perf_counter()-begin
            stages.append({'concurrent_users':n,'elapsed_s':round(elapsed,2),'requests_per_second':round(len(rows)/elapsed,2),**describe(rows),'endpoints':{path:describe([r for r in rows if r['path']==path]) for path in endpoints}})
        result={'environment':'localhost, synthetic test data','rate_limit':rate,'stages':stages}
        Path('load-testing-results.json').write_text(json.dumps(result,indent=2))
        print(json.dumps(result,indent=2))
        if not rate['passed'] or any(s['errors'] for s in stages):raise SystemExit(1)
    finally:
        for s in users:s.close()
if __name__=='__main__':main()
