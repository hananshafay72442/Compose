"""Isolated integration check using only loopback and disposable fixtures."""
import json,subprocess,time
from pathlib import Path
import requests
BASE='http://127.0.0.1:5099'
ROOT='/api/room/123456'
def post(s,path,data):
    csrf=s.get(BASE+'/api/auth/csrf',timeout=10).json()['csrf_token']
    r=s.post(BASE+path,json=data,headers={'X-CSRFToken':csrf},timeout=15)
    r.raise_for_status()
    return r.json()
for attempt in range(60):
    try:
        if requests.get(BASE+'/benchmark-health',timeout=1).ok:break
    except requests.RequestException:pass
    time.sleep(1)
else:raise RuntimeError('Fixture server did not start')
users=[]
for i in range(10):
    s=requests.Session()
    post(s,'/api/auth/login',{'email':f'loadtest-{i}@example.com','password':'compose-local-test-password'})
    users.append(s)
doc=post(users[0],ROOT+'/documents',{'title':'Isolated collaboration benchmark'})
path=ROOT+'/documents/'+str(doc['id'])
tickets=[post(s,path+'/collaboration-ticket',{}) for s in users]
result=subprocess.run(['node','../collaboration/isolated-document-test.mjs'],input=json.dumps(tickets),capture_output=True,text=True,timeout=90)
try: report=json.loads(result.stdout)
except ValueError: report={'passed':False,'error':'Node did not return a report'}
report['environment']='Isolated GitHub Actions runner, SQLite, one Flask worker/eight threads, local Hocuspocus; not Render'
saved=users[0].get(BASE+path,timeout=15)
saved.raise_for_status()
body=' '.join(b['text'] for b in saved.json()['blocks'])
report['persisted']=all(f'peer-{i}-round-{r}-edit' in body for r in range(5) for i in range(5 if r==0 else 10))
report['passed']=bool(report.get('passed') and report['persisted'])
Path('isolated-collaboration-results.json').write_text(json.dumps(report,indent=2))
print(json.dumps(report,indent=2))
for s in users:s.close()
if not report['passed']:raise SystemExit(1)
