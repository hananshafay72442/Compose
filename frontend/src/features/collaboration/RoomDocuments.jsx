import {useEffect,useState,useRef,useCallback} from 'react';
import {useSearchParams} from 'react-router';
import {api} from '../../api';
import Modal from '../../components/Modal';
import styles from './Collaboration.module.css';

const types=[['paragraph','Paragraph'],['heading','Heading'],['list','List'],['table','Table'],['link','Link']];
const templates=[['blank','Blank'],['proposal','Project proposal'],['minutes','Meeting minutes'],['study','Study notes'],['report','Report']];
const safeLink=text=>{try{const u=new URL(text.trim());return ['http:','https:'].includes(u.protocol)?u.href:null;}catch{return null;}};
function RenderBlock({block}){
    if(block.kind==='heading')return <h2>{block.text}</h2>;
    if(block.kind==='list')return <ul>{block.text.split('\n').filter(Boolean).map((t,i)=><li key={i}>{t}</li>)}</ul>;
    if(block.kind==='table')return <div className={styles.tableWrap}><table><tbody>{block.text.split('\n').map((row,i)=><tr key={i}>{row.split('|').map((cell,j)=>i===0?<th key={j}>{cell.trim()}</th>:<td key={j}>{cell.trim()}</td>)}</tr>)}</tbody></table></div>;
    if(block.kind==='link'){const url=safeLink(block.text);return url?<a href={url} target="_blank" rel="noreferrer">{block.text}</a>:<p>{block.text}</p>;}
    return <p>{block.text}</p>;
}
function EditableBlock({block,readOnly,change,remove,comment}){
    const ref=useRef(null),[editing,setEditing]=useState(false);
    return <article className={styles.block}>
        {!readOnly&&<div className={styles.blockTools}><select aria-label="Block type" value={block.kind} onChange={e=>change(block.id,{kind:e.target.value})}>{types.map(([id,label])=><option key={id} value={id}>{label}</option>)}</select><button onClick={()=>setEditing(v=>!v)}>{editing?'Preview':'Edit'}</button><button onClick={()=>{const el=ref.current;comment(block.id,el?el.value.slice(el.selectionStart,el.selectionEnd).slice(0,500):'');}}>Comment</button><button onClick={()=>remove(block)}>Remove</button></div>}
        {editing&&!readOnly?<textarea ref={ref} aria-label="Block content" value={block.text} maxLength={12000} rows={block.kind==='heading'?2:5} onChange={e=>change(block.id,{text:e.target.value,previous:block.text})}/>:<div className={styles.preview} onDoubleClick={()=>!readOnly&&setEditing(true)}>{block.text?<RenderBlock block={block}/>:<p className={styles.muted}>Empty block</p>}</div>}
    </article>;
}
function useCollaboration(endpoint,id){
    const live=useRef(null);
    const [state,setState]=useState({ready:false,initialized:false,blocks:[],people:[],status:'Connecting',pending:false});
    useEffect(()=>{
        if(!id)return;
        let cancelled=false,provider,doc;
        setState({ready:false,initialized:false,blocks:[],people:[],status:'Connecting',pending:false});
        async function connect(){
            try{
                const lib=await import(/* @vite-ignore */ '/compose-collaboration.js');
                if(cancelled)return;
                const ticket=await api(endpoint+'/collaboration-ticket',{method:'POST',body:{}});
                if(cancelled)return;
                doc=new lib.Y.Doc();
                const array=doc.getArray('blocks');
                const refresh=()=>{
                    if(cancelled)return;
                    const blocks=array.toArray().map(m=>({id:m.get('id'),kind:m.get('kind'),text:m.get('text').toString()}));
                    const people=[...new Map([...(provider?.awareness?.getStates().values()||[])].filter(s=>s.user).map(s=>[s.user.id,s.user])).values()];
                    setState(old=>({...old,blocks,people,pending:Boolean(provider?.hasUnsyncedChanges)}));
                };
                array.observeDeep(refresh);
                const url=(location.protocol==='https:'?'wss:':'ws:')+'//'+location.host+'/collab';
                provider=new lib.HocuspocusProvider({url,name:ticket.name,document:doc,
                    token:async()=>(await api(endpoint+'/collaboration-ticket',{method:'POST',body:{}})).token,
                    onSynced:({state:synced})=>{if(!cancelled){setState(old=>({...old,ready:synced!==false,initialized:synced!==false||old.initialized,status:'Connected'}));refresh();}},
                    onStatus:({status})=>{if(!cancelled)setState(old=>({...old,status,ready:status==='connected'?old.ready:false}));},
                    onAuthenticationFailed:()=>{if(!cancelled)setState(old=>({...old,ready:false,status:'Access denied'}));},
                    onAwarenessUpdate:refresh,onUnsyncedChanges:refresh});
                provider.setAwarenessField('user',ticket.user);
                live.current={doc,array,Y:lib.Y,provider};
            }catch(e){if(!cancelled)setState(old=>({...old,status:e.message,ready:false}));}
        }
        connect();
        return()=>{cancelled=true;live.current=null;provider?.destroy();doc?.destroy();};
    },[endpoint,id]);
    function make(item){const {Y}=live.current;const m=new Y.Map(),text=new Y.Text();m.set('id',item.id);m.set('kind',item.kind);m.set('text',text);if(item.text)text.insert(0,item.text);return m;}
    function add(kind){const l=live.current;if(!l)return;l.array.push([make({id:crypto.randomUUID(),kind,text:''})]);}
    function remove(id){const l=live.current;if(!l)return;const index=l.array.toArray().findIndex(m=>m.get('id')===id);if(index>=0)l.array.delete(index,1);}
    function replace(blocks){const l=live.current;if(!l)return;l.doc.transact(()=>{l.array.delete(0,l.array.length);l.array.push(blocks.map(make));});}
    function change(id,patch){
        const l=live.current;if(!l)return;const m=l.array.toArray().find(b=>b.get('id')===id);if(!m)return;
        l.doc.transact(()=>{if(patch.kind)m.set('kind',patch.kind);if(patch.text!==undefined){
            const t=m.get('text'),old=t.toString(),next=patch.text;
            // Never replace an entire shared block for one keystroke.
            if(patch.previous!==old)return;
            let a=0,b=0;while(a<old.length&&a<next.length&&old[a]===next[a])a++;
            while(b<old.length-a&&b<next.length-a&&old[old.length-1-b]===next[next.length-1-b])b++;
            if(old.length-a-b)t.delete(a,old.length-a-b);
            if(next.length-a-b)t.insert(a,next.slice(a,next.length-b));
        }});
    }
    return {...state,add,remove,replace,change};
}

export default function RoomDocuments({room,revision}){
    const [params,setParams]=useSearchParams();
    const id=Number(params.get('document'));
    const root='/room/'+encodeURIComponent(room.token)+'/documents';
    const [list,setList]=useState([]),[data,setData]=useState(null),[error,setError]=useState(''),[dialog,setDialog]=useState(null),[busy,setBusy]=useState(false),[dirty,setDirty]=useState({});
    const [online,setOnline]=useState(navigator.onLine);
    const dirtyRef=useRef({});
    const route=useRef(id);route.current=id;
    const readOnly=Boolean(room.archived);
    const endpoint=root+'/'+id;
    const collab=useCollaboration(endpoint,id);
    const persisted=Boolean(data&&data.id===id&&JSON.stringify(data.blocks.map(({id,kind,text})=>({id,kind,text})))===JSON.stringify(collab.blocks));
    const update=useCallback(result=>{if(route.current===result.id)setData(old=>!old||old.id!==result.id||old.revision<=result.revision?result:old);},[]);
    const mark=useCallback((key,value)=>setDirty(old=>{if(Boolean(old[key])===value)return old;const next={...old};if(value)next[key]=true;else delete next[key];return next;}),[]);
    const unsaved=Boolean(id&&(collab.pending||collab.initialized&&!persisted));
    dirtyRef.current=unsaved?{pending:true}:{};
    useEffect(()=>{const before=e=>{if(Object.keys(dirtyRef.current).length){e.preventDefault();e.returnValue='';}};const change=()=>setOnline(navigator.onLine);window.addEventListener('beforeunload',before);window.addEventListener('online',change);window.addEventListener('offline',change);return()=>{window.removeEventListener('beforeunload',before);window.removeEventListener('online',change);window.removeEventListener('offline',change);};},[]);
    const loadList=useCallback(async()=>{try{const r=await api(root);setList(r.documents);}catch(e){setError(e.message);}},[root]);
    useEffect(()=>{loadList();},[loadList,revision]);
    useEffect(()=>{
        if(!id)return;
        const c=new AbortController();
        let inFlight=false,last=0;
        async function poll(force=false){
            if(inFlight||c.signal.aborted||document.hidden)return;
            const interval=Object.keys(dirtyRef.current).length?2500:15000;
            if(!force&&Date.now()-last<interval)return;
            inFlight=true;last=Date.now();
            try{const result=await api(endpoint,{signal:c.signal});if(!c.signal.aborted){update(result);setOnline(true);setError('');}}
            catch(e){if(!c.signal.aborted){setOnline(false);setError(e.message);if(e.status===404||e.status===401)setData(null);}}
            finally{inFlight=false;}
        }
        poll(true);const timer=setInterval(poll,2500);
        const visible=()=>{if(!document.hidden)poll(true);};
        document.addEventListener('visibilitychange',visible);
        return()=>{c.abort();clearInterval(timer);document.removeEventListener('visibilitychange',visible);};
    },[id,endpoint,revision,update]);
    const save=useCallback(async body=>{const r=await api(endpoint,{method:'PATCH',body});update(r);return r;},[endpoint,update]);
    function open(next){if(unsaved&&!window.confirm('Leave unsaved changes?'))return;setData(null);setDirty({});setDialog(null);setError('');const p=new URLSearchParams(params);if(next)p.set('document',next);else p.delete('document');setParams(p);}
    async function action(fn){setBusy(true);setError('');try{const r=await fn();if(r?.blocks)update(r);setDialog(null);return r;}catch(e){setError(e.message);return null;}finally{setBusy(false);}}
    async function add(kind){if(collab.ready&&!readOnly)collab.add(kind);}
    const current=data?.id===id?data:null;
    const canRestore=current&&(room.role==='owner'||room.role==='admin'||current.authorId===room.userId);
    async function submit(e){e.preventDefault();const d=dialog;
        if(d.type==='create'){const r=await action(()=>api(root,{method:'POST',body:{title:d.title,topic:d.topic,template:d.template}}));if(r){open(r.id);update(r);loadList();}}
        if(d.type==='checkpoint')await action(()=>api(endpoint+'/checkpoints',{method:'POST',body:{name:d.name,revision:current.revision}}));
        if(d.type==='comment')await action(()=>api(endpoint+'/comments',{method:'POST',body:{blockId:d.blockId,quote:d.quote,parentId:d.parentId,body:d.body}}));
        if(d.type==='metadata')await action(()=>save({action:'metadata',title:d.title,topic:d.topic,revision:d.revision}));
    }
    function print(){const w=window.open('','_blank');if(!w){setError('Allow popups to print this document.');return;}w.opener=null;const d=w.document;d.title=current.title;const style=d.createElement('style');style.textContent='body{font:12pt system-ui,sans-serif;max-width:760px;margin:40px auto;padding:20px;color:#111}h1{font-size:24pt}p,li{white-space:pre-wrap}table{border-collapse:collapse;width:100%}td,th{border:1px solid #999;padding:8px}@media print{body{margin:0;padding:0}}';d.head.append(style);
        const h=d.createElement('h1');h.textContent=current.title;d.body.append(h);
        for(const b of (collab.initialized?collab.blocks:current.blocks)){if(b.kind==='table'){const t=d.createElement('table');b.text.split('\n').forEach((line,i)=>{const row=t.insertRow();line.split('|').forEach(c=>{const cell=d.createElement(i?'td':'th');cell.textContent=c.trim();row.append(cell);});});d.body.append(t);}else if(b.kind==='list'){const ul=d.createElement('ul');for(const line of b.text.split('\n').filter(Boolean)){const li=d.createElement('li');li.textContent=line;ul.append(li);}d.body.append(ul);}else{const el=d.createElement(b.kind==='heading'?'h2':'p');el.textContent=b.text;d.body.append(el);}}w.focus();w.print();}
    return <section className={styles.page}><header className={styles.header}><div><h1>{current?current.title:'Documents'}</h1><p>{current?current.topic||'Shared room document':'Write and review together.'}</p></div><div className={styles.actions}>{id?<button onClick={()=>open(0)}>All documents</button>:!readOnly&&<button className={styles.primary} onClick={()=>setDialog({type:'create',title:'',topic:'',template:'blank'})}>+ Document</button>}</div></header>
        {error&&!dialog&&<p className={styles.error} role="alert">{error}</p>}
        {!id&&<div className={styles.cards}>{list.map(d=><button className={styles.card} key={d.id} onClick={()=>open(d.id)}><strong>{d.title}</strong><small>{d.topic||'No topic'} · Revision {d.revision}</small></button>)}{!list.length&&<p>No shared documents yet.</p>}</div>}
        {id&&!current&&!error&&<p role="status">Loading document…</p>}
        {current&&<><div className={styles.actions}><span role="status">{!collab.ready?'Collaboration: '+collab.status:unsaved?'Syncing / saving…':'Synced and saved'} · Rev {current.revision}</span><span className={styles.muted}>Active: {collab.people.map(p=>p.name).join(', ')||'No active participants'}</span></div>
            <div className={styles.actions}>{!readOnly&&<><button onClick={()=>setDialog({type:'metadata',title:current.title,topic:current.topic,revision:current.revision})}>Rename / topic</button><button disabled={!collab.ready||unsaved||busy} onClick={()=>setDialog({type:'checkpoint',name:''})}>Save checkpoint</button></>}<button disabled={unsaved} onClick={print}>Print / Save PDF</button></div>
            <div className={styles.editor}>{(collab.initialized?collab.blocks:current.blocks).map(b=><EditableBlock key={b.id} block={b} readOnly={readOnly||!collab.ready} change={collab.change} remove={row=>{if(window.confirm('Remove this block?'))collab.remove(row.id);}} comment={(blockId,quote)=>setDialog({type:'comment',blockId,quote,body:''})}/>)}</div>
            {!readOnly&&<div className={styles.actions}>{types.map(([kind,label])=><button disabled={busy||!collab.ready} key={kind} onClick={()=>add(kind)}>+ {label}</button>)}</div>}
            <h2>Review comments</h2>{current.comments.filter(c=>!c.parentId).map(c=><article className={styles.card} key={c.id}><strong>{c.author} · {c.resolved?'Resolved':'Open'}</strong>{c.quote&&<blockquote>{c.quote}</blockquote>}<p>{c.body}</p>{!current.blocks.some(b=>b.id===c.blockId)&&<small>Original block removed</small>}{current.comments.filter(r=>r.parentId===c.id).map(r=><p key={r.id}><strong>{r.author}:</strong> {r.body}</p>)}
                {!readOnly&&<div className={styles.actions}>{!c.resolved&&<button onClick={()=>setDialog({type:'comment',parentId:c.id,body:''})}>Reply</button>}{(canRestore||c.authorId===room.userId)&&<button onClick={()=>action(()=>api(endpoint+'/comments/'+c.id,{method:'PATCH',body:{resolved:!c.resolved}}))}>{c.resolved?'Reopen':'Resolve'}</button>}</div>}</article>)}
            <h2>Named checkpoints</h2>{current.checkpoints.map(c=><article className={styles.card} key={c.id}><strong>{c.name}</strong><small>{new Date(c.createdAt).toLocaleString()}</small>{canRestore&&!readOnly&&<button disabled={!collab.ready||unsaved||busy} onClick={()=>{if(window.confirm('Restore this checkpoint? The current state will be saved as a recovery checkpoint.'))action(async()=>{const result=await api(endpoint+'/checkpoints/'+c.id+'/restore',{method:'POST',body:{revision:current.revision}});if(result.restoreBlocks)collab.replace(result.restoreBlocks);return result;});}}>Restore</button>}</article>)}</>}
        {dialog&&<Modal title={{create:'Create document',metadata:'Document details',checkpoint:'Named checkpoint',comment:'Review comment'}[dialog.type]} busy={busy} onClose={()=>{setDialog(null);setError('');}}><form className={styles.form} onSubmit={submit}>
            {['create','metadata'].includes(dialog.type)&&<><label>Title<input required maxLength={150} value={dialog.title} onChange={e=>setDialog({...dialog,title:e.target.value})}/></label><label>Topic<input maxLength={100} value={dialog.topic} onChange={e=>setDialog({...dialog,topic:e.target.value})}/></label></>}
            {dialog.type==='create'&&<label>Template<select value={dialog.template} onChange={e=>setDialog({...dialog,template:e.target.value})}>{templates.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>}
            {dialog.type==='checkpoint'&&<label>Checkpoint name<input required maxLength={100} value={dialog.name} onChange={e=>setDialog({...dialog,name:e.target.value})}/></label>}
            {dialog.type==='comment'&&<>{dialog.quote&&<blockquote>{dialog.quote}</blockquote>}<label>Comment<textarea required maxLength={3000} value={dialog.body} onChange={e=>setDialog({...dialog,body:e.target.value})}/></label></>}
            {error&&<p role="alert" className={styles.error}>{error}</p>}<button className={styles.primary} disabled={busy}>{busy?'Saving…':'Save'}</button></form></Modal>}
    </section>;
}
