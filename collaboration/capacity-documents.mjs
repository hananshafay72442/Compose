// Sustained authenticated Yjs editing, convergence latency, and finite traffic budget.
import {HocuspocusProvider} from '@hocuspocus/provider';
import * as Y from 'yjs';
import {performance} from 'node:perf_hooks';
const chunks=[]; for await (const c of process.stdin) chunks.push(c);
const {tickets,seconds,run}=JSON.parse(Buffer.concat(chunks).toString());
const clients=[],markers=[],latencies=[];
const report={passed:false,users:tickets.length,edits:0,disconnects:0};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn,ms){const end=performance.now()+ms;while(performance.now()<end){if(fn())return;await sleep(20);}throw Error('Convergence deadline exceeded');}
try {
  for(const ticket of tickets){
    const doc=new Y.Doc(), c={doc,synced:false};
    c.provider=new HocuspocusProvider({url:'wss://createcompose.com/collab',name:ticket.name,
      token:ticket.token,document:doc,onSynced:({state})=>{c.synced=state!==false;},
      onDisconnect:()=>{report.disconnects++;},onAuthenticationFailed:()=>{report.authentication_failed=true;}});
    clients.push(c);
  }
  const syncStart=performance.now();
  await until(()=>clients.every(c=>c.synced && c.doc.getArray('blocks').length),15000);
  report.initial_sync_ms=Math.round(performance.now()-syncStart);
  const end=performance.now()+seconds*1000;
  let round=0;
  while(performance.now()<end){
    const start=performance.now(), batch=[];
    for(const [i,c] of clients.entries()){
      const marker=` ${run}-${tickets.length}-${round}-${i} `;
      batch.push(marker);markers.push(marker);
      const blocks=c.doc.getArray('blocks');
      const text=blocks.get(i%blocks.length).get('text');
      text.insert(text.length,marker);report.edits++;
    }
    await until(()=>{
      const values=clients.map(c=>c.doc.getArray('blocks').toArray().map(b=>b.get('text').toString()).join('\n'));
      return values.every(v=>v===values[0] && batch.every(m=>v.includes(m)));
    },5000);
    latencies.push(Math.round(performance.now()-start));
    if(latencies.length>=3 && latencies.slice(-3).every(x=>x>1000))throw Error('Three edit waves exceeded 1 second');
    round++;
    await sleep(Math.max(0,5000-(performance.now()-start)));
  }
  report.passed=!report.authentication_failed && report.disconnects===0;
} catch(e){report.error=e.message;}
finally {
  latencies.sort((a,b)=>a-b);
  report.p50_ms=tickets.length>1 ? latencies[Math.max(0,Math.ceil(latencies.length*.5)-1)]??null : null;
  report.p95_ms=tickets.length>1 ? latencies[Math.max(0,Math.ceil(latencies.length*.95)-1)]??null : null;
  report.waves=latencies.length;report.markers=markers;
  for(const c of clients){c.provider.destroy();c.doc.destroy();}
}
console.log(JSON.stringify(report));
process.exit(report.passed?0:1);
