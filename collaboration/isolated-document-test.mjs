import {HocuspocusProvider} from '@hocuspocus/provider';
import * as Y from 'yjs';
import {performance} from 'node:perf_hooks';
const chunks=[];for await(const c of process.stdin)chunks.push(c);
const tickets=JSON.parse(Buffer.concat(chunks).toString());
const clients=[],markers=[],report={stages:[],rounds:[],passed:false};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const until=async(fn,ms=12000)=>{const end=performance.now()+ms;while(performance.now()<end){if(fn())return;await sleep(50);}throw Error('Sync timeout');};
async function add(n){
 const start=performance.now();
 for(const ticket of tickets.slice(clients.length,n)){
   const doc=new Y.Doc(),c={doc,synced:false};
   c.provider=new HocuspocusProvider({url:'ws://127.0.0.1:1234',name:ticket.name,token:ticket.token,document:doc,onSynced:({state})=>{c.synced=state!==false;}});
   clients.push(c);
 }
 await until(()=>clients.every(c=>c.synced&&c.doc.getArray('blocks').length>0));
 report.stages.push({clients:n,sync_ms:Math.round(performance.now()-start)});
}
async function edit(r){
 const start=performance.now();
 for(const [i,c] of clients.entries()){
   const t=c.doc.getArray('blocks').get(0).get('text'),marker='peer-'+i+'-round-'+r+'-edit';
   markers.push(marker);t.insert(t.length,' '+marker+' ');
 }
 await until(()=>{const v=clients.map(c=>c.doc.getArray('blocks').get(0).get('text').toString());return v.every(x=>x===v[0]&&markers.every(m=>x.includes(m)));});
 report.rounds.push({clients:clients.length,round:r,convergence_ms:Math.round(performance.now()-start),edits:markers.length});
}
const begin=performance.now();
try{
 await add(5);await edit(0);await sleep(1500);
 await add(10);
 for(let r=1;r<=4;r++){await edit(r);if(r<4)await sleep(4000);}
 await sleep(3000);report.passed=true;
}catch(e){report.error=e.message;}
finally{report.elapsed_s=Math.round((performance.now()-begin)/100)/10;for(const c of clients){c.provider.destroy();c.doc.destroy();}}
console.log(JSON.stringify(report));process.exit(report.passed?0:1);
