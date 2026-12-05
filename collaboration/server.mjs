import {Server} from '@hocuspocus/server';
import * as Y from 'yjs';
import {newBlock,project} from './schema.mjs';

const secret=process.env.COLLAB_INTERNAL_SECRET;
if(!secret||secret.length<32)throw Error('Set COLLAB_INTERNAL_SECRET (at least 32 characters)');
const origin=process.env.COLLAB_FLASK_URL||'http://127.0.0.1:5000';
const actors=new Map(),stores=new Map();
const budgets=new WeakMap();
function take(connection){
    const now=performance.now();
    const bucket=budgets.get(connection)||{tokens:120,at:now};
    bucket.tokens=Math.min(120,bucket.tokens+(now-bucket.at)*0.06);bucket.at=now;
    if(bucket.tokens<1){budgets.set(connection,bucket);return false;}
    bucket.tokens-=1;budgets.set(connection,bucket);return true;
}
const bridge=async(path,body)=>{
    const response=await fetch(origin+'/internal/collaboration/'+path,{method:'POST',headers:{'Content-Type':'application/json','X-Collaboration-Secret':secret},body:JSON.stringify(body),signal:AbortSignal.timeout(10000)});
    if(!response.ok)throw Error('Collaboration request failed: '+response.status);
    return response.json();
};
const check=async(documentName,context)=>bridge('authorize',{document:documentName,uid:context.uid,version:context.version});
const persist=async(documentName,document,seed=false)=>{
    const state=Buffer.from(Y.encodeStateAsUpdate(document));
    if(state.length>2*1024*1024)throw Error('Document state limit reached');
    const blocks=project(document);
    const pending=actors.get(documentName)||new Set();
    actors.set(documentName,new Set());
    const previous=stores.get(documentName)||Promise.resolve();
    const task=previous.catch(()=>{}).then(()=>bridge('store',{document:documentName,state:state.toString('base64'),blocks,contributors:[...pending],seed}));
    stores.set(documentName,task);
    try{await task;}catch(e){const current=actors.get(documentName)||new Set();pending.forEach(x=>current.add(x));actors.set(documentName,current);throw e;}
    finally{if(stores.get(documentName)===task)stores.delete(documentName);}
};
const server=new Server({
    port:Number(process.env.COLLAB_PORT||1234),address:'127.0.0.1',
    debounce:750,maxDebounce:2500,websocketOptions:{maxPayload:2*1024*1024},
    async onAuthenticate({documentName,token,connectionConfig,connection}){
        const identity=await bridge('authenticate',{document:documentName,token});
        (connectionConfig||connection).readOnly=identity.readOnly;
        return identity;
    },
    async onLoadDocument({documentName,context,document}){
        const stored=await bridge('load',{document:documentName,uid:context.uid,version:context.version});
        if(stored.state){Y.applyUpdate(document,Buffer.from(stored.state,'base64'));}
        else{
            document.getArray('blocks').push(stored.blocks.map(b=>newBlock(b.id,b.kind,b.text,b.runs,b.align)));
            await persist(documentName,document,true);
        }
        return document;
    },
    async beforeHandleMessage({documentName,context,connection,update}){
        if(update.byteLength>2*1024*1024||!take(connection)){
            connection.close();throw Error('Collaboration traffic limit exceeded');
        }
        const identity=await check(documentName,context);
        connection.readOnly=identity.readOnly;
    },
    async beforeSync({document,type,payload,connection}){
        if((type!==1&&type!==2)||connection.readOnly)return;
        const trial=new Y.Doc();
        try{
            Y.applyUpdate(trial,Y.encodeStateAsUpdate(document));
            Y.applyUpdate(trial,payload);
            project(trial);
            if(Y.encodeStateAsUpdate(trial).byteLength>2*1024*1024)throw Error('State too large');
        }finally{trial.destroy();}
    },
    async connected({documentName,context,connection}){
        if(!connection)return;
        const timer=setInterval(async()=>{
            try{const identity=await check(documentName,context);connection.readOnly=identity.readOnly;}
            catch{clearInterval(timer);connection.close();}
        },10000);
        timer.unref();
        connection.onClose(()=>clearInterval(timer));
    },
    async onChange({documentName,context}){
        if(context?.uid&&!context.readOnly){
            const set=actors.get(documentName)||new Set();set.add(context.uid);actors.set(documentName,set);
        }
    },
    async onStoreDocument({documentName,document}){await persist(documentName,document);},
    async afterUnloadDocument({documentName}){actors.delete(documentName);}
});
await server.listen();
const shutdown=async()=>{try{await server.destroy();}finally{process.exit(0);}};
process.once('SIGTERM',shutdown);process.once('SIGINT',shutdown);
