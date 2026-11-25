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
function EditableBlock({block,readOnly,save,remove,comment,onDirty}){
    const [draft,setDraft]=useState(block.text),[kind,setKind]=useState(block.kind),[status,setStatus]=useState('Saved'),[base,setBase]=useState(block.version),[editing,setEditing]=useState(false);
    const ref=useRef(null),pending=useRef(false),latest=useRef({draft,kind,base}),mounted=useRef(true);
    latest.current={draft,kind,base};
    const dirty=draft!==block.text||kind!==block.kind;
    useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
    useEffect(()=>{onDirty(block.id,dirty);return()=>onDirty(block.id,false);},[block.id,dirty,onDirty]);
    useEffect(()=>{if(!dirty&&!pending.current){setBase(block.version);setStatus('Saved');}else if(block.version!==base&&!pending.current){setStatus('Conflict — compare latest text');}},[block.version,base,dirty]);
    // Adopt remote updates only when local fields match the last known version.
    const known=useRef(block);
    useEffect(()=>{const old=known.current;known.current=block;
        if(!pending.current && draft===old.text&&kind===old.kind){setDraft(block.text);setKind(block.kind);setBase(block.version);setStatus('Saved');}
    },[block.version,block.text,block.kind,draft,kind]);
    const send=useCallback(async()=>{
        if(readOnly||pending.current)return;
        const value=latest.current;
        if(value.base!==block.version){setStatus('Conflict — compare latest text');return;}
        if(value.draft===block.text&&value.kind===block.kind)return;
        pending.current=true;setStatus('Saving…');
        try{const result=await save({action:'edit',blockId:block.id,version:value.base,text:value.draft,kind:value.kind});
            const saved=result.blocks.find(b=>b.id===block.id);
            if(mounted.current&&saved){setBase(saved.version);setStatus('Saved');}
        }catch(e){if(mounted.current)setStatus(e.status===409?'Conflict — compare latest text':'Waiting to reconnect — retry save');}
        finally{pending.current=false;}
    },[save,block.id,block.version,block.text,block.kind,readOnly]);
    useEffect(()=>{if(!dirty||readOnly||base!==block.version||status.startsWith('Waiting'))return;const timer=setTimeout(send,850);return()=>clearTimeout(timer);},[dirty,draft,kind,base,block.version,send,readOnly,status]);
    const quote=()=>{const el=ref.current;return el?el.value.slice(el.selectionStart,el.selectionEnd).slice(0,500):'';};
    return <article className={styles.block}>
        {!readOnly&&<div className={styles.blockTools}><select aria-label="Block type" value={kind} onChange={e=>{setKind(e.target.value);setEditing(true);}}>{types.map(([id,label])=><option key={id} value={id}>{label}</option>)}</select>
            <span className={styles.muted} role="status">{dirty&&status==='Saved'?'Unsaved':status}</span>
            <button type="button" onClick={()=>setEditing(v=>!v)}>{editing?'Preview':'Edit'}</button>
            <button type="button" onClick={()=>comment(block.id,quote())}>Comment</button>
            <button type="button" disabled={dirty||pending.current} onClick={()=>remove(block)}>Remove</button></div>}
        {editing&&!readOnly?<textarea ref={ref} aria-label="Block content" maxLength={12000} rows={kind==='heading'||kind==='link'?2:5} value={draft} onChange={e=>{setDraft(e.target.value);setStatus('Unsaved');}} placeholder={kind==='table'?'Heading | Heading\nValue | Value':kind==='list'?'One item per line':'Write here…'}/>:<div className={styles.preview} onDoubleClick={()=>!readOnly&&setEditing(true)}>{draft?<RenderBlock block={{kind,text:draft}}/>:<p className={styles.muted}>Empty block</p>}</div>}
        {dirty&&base!==block.version&&<div className={styles.conflict}><strong>Latest saved text</strong><p>{block.text}</p><p>Your draft is preserved above. Compare before choosing.</p><button onClick={()=>{setDraft(block.text);setKind(block.kind);setBase(block.version);setStatus('Saved');}}>Use latest</button><button onClick={()=>{setBase(block.version);setStatus('Unsaved');}}>Keep my draft and save</button></div>}
        {dirty&&base===block.version&&<button type="button" onClick={send}>Save now / retry</button>}
    </article>;
}

export default function RoomDocuments({room,revision}){
    const [params,setParams]=useSearchParams();
    const id=Number(params.get('document'));
    const root='/room/'+encodeURIComponent(room.token)+'/documents';
    const [list,setList]=useState([]),[data,setData]=useState(null),[error,setError]=useState(''),[dialog,setDialog]=useState(null),[busy,setBusy]=useState(false),[dirty,setDirty]=useState({});
    const [online,setOnline]=useState(navigator.onLine);
    const dirtyRef=useRef({});dirtyRef.current=dirty;
    const route=useRef(id);route.current=id;
    const readOnly=Boolean(room.archived);
    const endpoint=root+'/'+id;
    const update=useCallback(result=>{if(route.current===result.id)setData(old=>!old||old.id!==result.id||old.revision<=result.revision?result:old);},[]);
    const mark=useCallback((key,value)=>setDirty(old=>{if(Boolean(old[key])===value)return old;const next={...old};if(value)next[key]=true;else delete next[key];return next;}),[]);
    const unsaved=Object.keys(dirty).length>0;
    useEffect(()=>{const before=e=>{if(Object.keys(dirtyRef.current).length){e.preventDefault();e.returnValue='';}};const change=()=>setOnline(navigator.onLine);window.addEventListener('beforeunload',before);window.addEventListener('online',change);window.addEventListener('offline',change);return()=>{window.removeEventListener('beforeunload',before);window.removeEventListener('online',change);window.removeEventListener('offline',change);};},[]);
    const loadList=useCallback(async()=>{try{const r=await api(root);setList(r.documents);}catch(e){setError(e.message);}},[root]);
    useEffect(()=>{loadList();},[loadList,revision]);
    useEffect(()=>{if(!id)return;const c=new AbortController();let inFlight=false;async function poll(){if(inFlight||c.signal.aborted)return;inFlight=true;try{const result=await api(endpoint,{signal:c.signal});if(!c.signal.aborted){update(result);setOnline(true);setError('');}}catch(e){if(!c.signal.aborted){setOnline(false);setError(e.message);if(e.status===404||e.status===401)setData(null);}}finally{inFlight=false;}}
        poll();const timer=setInterval(poll,2200);return()=>{c.abort();clearInterval(timer);};},[id,endpoint,revision,update]);
    useEffect(()=>{if(!id)return;const c=new AbortController();const heartbeat=()=>{if(!document.hidden)api(endpoint+'/presence',{method:'POST',body:{},signal:c.signal}).catch(()=>{});};heartbeat();const timer=setInterval(heartbeat,15000);return()=>{c.abort();clearInterval(timer);};},[id,endpoint]);
    const save=useCallback(async body=>{const r=await api(endpoint,{method:'PATCH',body});update(r);return r;},[endpoint,update]);
    function open(next){if(unsaved&&!window.confirm('Leave unsaved changes?'))return;setData(null);setDirty({});setDialog(null);setError('');const p=new URLSearchParams(params);if(next)p.set('document',next);else p.delete('document');setParams(p);}
    async function action(fn){setBusy(true);setError('');try{const r=await fn();if(r?.blocks)update(r);setDialog(null);return r;}catch(e){setError(e.message);return null;}finally{setBusy(false);}}
    async function add(kind){await action(()=>save({action:'add',kind,newId:crypto.randomUUID(),text:''}));}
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
        for(const b of current.blocks){if(b.kind==='table'){const t=d.createElement('table');b.text.split('\n').forEach((line,i)=>{const row=t.insertRow();line.split('|').forEach(c=>{const cell=d.createElement(i?'td':'th');cell.textContent=c.trim();row.append(cell);});});d.body.append(t);}else if(b.kind==='list'){const ul=d.createElement('ul');for(const line of b.text.split('\n').filter(Boolean)){const li=d.createElement('li');li.textContent=line;ul.append(li);}d.body.append(ul);}else{const el=d.createElement(b.kind==='heading'?'h2':'p');el.textContent=b.text;d.body.append(el);}}w.focus();w.print();}
    return <section className={styles.page}><header className={styles.header}><div><h1>{current?current.title:'Documents'}</h1><p>{current?current.topic||'Shared room document':'Write and review together.'}</p></div><div className={styles.actions}>{id?<button onClick={()=>open(0)}>All documents</button>:!readOnly&&<button className={styles.primary} onClick={()=>setDialog({type:'create',title:'',topic:'',template:'blank'})}>+ Document</button>}</div></header>
        {error&&!dialog&&<p className={styles.error} role="alert">{error}</p>}
        {!id&&<div className={styles.cards}>{list.map(d=><button className={styles.card} key={d.id} onClick={()=>open(d.id)}><strong>{d.title}</strong><small>{d.topic||'No topic'} · Revision {d.revision}</small></button>)}{!list.length&&<p>No shared documents yet.</p>}</div>}
        {id&&!current&&!error&&<p role="status">Loading document…</p>}
        {current&&<><div className={styles.actions}><span role="status">{!online?'Disconnected — drafts kept in this tab':unsaved?'Unsaved changes':'All changes saved'} · Rev {current.revision}</span><span className={styles.muted}>Active: {current.people.map(p=>p.name).join(', ')||'No active participants'}</span></div>
            <div className={styles.actions}>{!readOnly&&<><button onClick={()=>setDialog({type:'metadata',title:current.title,topic:current.topic,revision:current.revision})}>Rename / topic</button><button disabled={unsaved||busy} onClick={()=>setDialog({type:'checkpoint',name:''})}>Save checkpoint</button></>}<button disabled={unsaved} onClick={print}>Print / Save PDF</button></div>
            <div className={styles.editor}>{current.blocks.map(b=><EditableBlock key={b.id} block={b} readOnly={readOnly} save={save} onDirty={mark} remove={row=>{if(window.confirm('Remove this block?'))action(()=>save({action:'remove',blockId:row.id,version:row.version}));}} comment={(blockId,quote)=>setDialog({type:'comment',blockId,quote,body:''})}/>)}</div>
            {!readOnly&&<div className={styles.actions}>{types.map(([kind,label])=><button disabled={busy} key={kind} onClick={()=>add(kind)}>+ {label}</button>)}</div>}
            <h2>Review comments</h2>{current.comments.filter(c=>!c.parentId).map(c=><article className={styles.card} key={c.id}><strong>{c.author} · {c.resolved?'Resolved':'Open'}</strong>{c.quote&&<blockquote>{c.quote}</blockquote>}<p>{c.body}</p>{!current.blocks.some(b=>b.id===c.blockId)&&<small>Original block removed</small>}{current.comments.filter(r=>r.parentId===c.id).map(r=><p key={r.id}><strong>{r.author}:</strong> {r.body}</p>)}
                {!readOnly&&<div className={styles.actions}>{!c.resolved&&<button onClick={()=>setDialog({type:'comment',parentId:c.id,body:''})}>Reply</button>}{(canRestore||c.authorId===room.userId)&&<button onClick={()=>action(()=>api(endpoint+'/comments/'+c.id,{method:'PATCH',body:{resolved:!c.resolved}}))}>{c.resolved?'Reopen':'Resolve'}</button>}</div>}</article>)}
            <h2>Named checkpoints</h2>{current.checkpoints.map(c=><article className={styles.card} key={c.id}><strong>{c.name}</strong><small>{new Date(c.createdAt).toLocaleString()}</small>{canRestore&&!readOnly&&<button disabled={unsaved||busy} onClick={()=>{if(window.confirm('Restore this checkpoint? The current state will be saved as a recovery checkpoint.'))action(()=>api(endpoint+'/checkpoints/'+c.id+'/restore',{method:'POST',body:{revision:current.revision}}));}}>Restore</button>}</article>)}</>}
        {dialog&&<Modal title={{create:'Create document',metadata:'Document details',checkpoint:'Named checkpoint',comment:'Review comment'}[dialog.type]} busy={busy} onClose={()=>{setDialog(null);setError('');}}><form className={styles.form} onSubmit={submit}>
            {['create','metadata'].includes(dialog.type)&&<><label>Title<input required maxLength={150} value={dialog.title} onChange={e=>setDialog({...dialog,title:e.target.value})}/></label><label>Topic<input maxLength={100} value={dialog.topic} onChange={e=>setDialog({...dialog,topic:e.target.value})}/></label></>}
            {dialog.type==='create'&&<label>Template<select value={dialog.template} onChange={e=>setDialog({...dialog,template:e.target.value})}>{templates.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>}
            {dialog.type==='checkpoint'&&<label>Checkpoint name<input required maxLength={100} value={dialog.name} onChange={e=>setDialog({...dialog,name:e.target.value})}/></label>}
            {dialog.type==='comment'&&<>{dialog.quote&&<blockquote>{dialog.quote}</blockquote>}<label>Comment<textarea required maxLength={3000} value={dialog.body} onChange={e=>setDialog({...dialog,body:e.target.value})}/></label></>}
            {error&&<p role="alert" className={styles.error}>{error}</p>}<button className={styles.primary} disabled={busy}>{busy?'Saving…':'Save'}</button></form></Modal>}
    </section>;
}
