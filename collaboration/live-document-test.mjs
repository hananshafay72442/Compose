import {HocuspocusProvider} from '@hocuspocus/provider';
import * as Y from 'yjs';
import {performance} from 'node:perf_hooks';
const chunks=[];for await(const c of process.stdin)chunks.push(c);
const tickets=JSON.parse(Buffer.concat(chunks).toString());
const clients=[];
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const limit=async(fn,ms)=>{const end=performance.now()+ms;while(performance.now()<end){if(fn())return;await sleep(50);}throw Error('Synchronization timed out');};
const report={clients:tickets.length,passed:false};
try{
  const start=performance.now();
  for(const ticket of tickets){
    const doc=new Y.Doc();
    const c={doc,synced:false,denied:false};
    c.provider=new HocuspocusProvider({url:'wss://compose-lpcn.onrender.com/collab',name:ticket.name,token:ticket.token,document:doc,
      onSynced:({state})=>{c.synced=state!==false;},onAuthenticationFailed:()=>{c.denied=true;}});
    clients.push(c);
  }
  await limit(()=>clients.every(c=>c.synced&&c.doc.getArray('blocks').length>0),15000);
  report.initial_sync_ms=Math.round(performance.now()-start);
  const begin=performance.now();
  for(const [i,c] of clients.entries()){
    const t=c.doc.getArray('blocks').get(0).get('text');
    t.insert(t.length,' peer-'+i+'-edit ');
  }
  const values=()=>clients.map(c=>c.doc.getArray('blocks').get(0).get('text').toString());
  await limit(()=>{const v=values();return v.every(x=>x===v[0]&&tickets.every((_,i)=>x.includes('peer-'+i+'-edit')));},12000);
  report.convergence_ms=Math.round(performance.now()-begin);
  report.passed=true;
  await sleep(3000);
}catch(e){report.error=e.message;report.synced=clients.map(c=>c.synced);report.denied=clients.map(c=>c.denied);}
finally{for(const c of clients){c.provider.destroy();c.doc.destroy();}}
console.log(JSON.stringify(report));process.exit(report.passed?0:1);
