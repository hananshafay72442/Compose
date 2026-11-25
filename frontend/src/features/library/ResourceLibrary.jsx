import {useCallback,useEffect,useState} from 'react';
import {Link,useSearchParams} from 'react-router';
import {api} from '../../api';
import Modal from '../../components/Modal';
import WorkSourcePicker from '../rooms/WorkSourcePicker';
import styles from './Library.module.css';

const blank={title:'',description:'',kind:'note',content:'',folderId:'',tags:'',version:'1',source:null};
const statusLabels={published:'Published',pending:'Awaiting approval',rejected:'Rejected'};
export default function ResourceLibrary({room,revision}) {
    const [params]=useSearchParams();
    const focus=Number(params.get('resource'));
    const [data,setData]=useState(null),[focused,setFocused]=useState(null),[error,setError]=useState('');
    const [query,setQuery]=useState(''),[folder,setFolder]=useState(''),[filter,setFilter]=useState(params.get('review')==='pending'?'pending':'all');
    const [editor,setEditor]=useState(null),[folderEditor,setFolderEditor]=useState(null),[review,setReview]=useState(null);
    const [busy,setBusy]=useState(false),[more,setMore]=useState(false);
    const root='/room/'+encodeURIComponent(room.token);
    const load=useCallback(async(signal)=>{
        try {const result=await api(root+'/resources',{signal}); if(!signal?.aborted){setData(result);setError('');}}
        catch(e){if(!signal?.aborted)setError(e.message);}
    },[root]);
    useEffect(()=>{const c=new AbortController();load(c.signal);return()=>c.abort();},[load,revision]);
    useEffect(()=>{if(!focus)return;const c=new AbortController();api(root+'/resources/'+focus,{signal:c.signal}).then(r=>{if(!c.signal.aborted)setFocused(r);}).catch(e=>{if(!c.signal.aborted)setError(e.message);});return()=>c.abort();},[root,focus,revision]);
    async function perform(action) {
        setBusy(true);setError('');
        try {await action();setEditor(null);setFolderEditor(null);setReview(null);setFocused(null);await load();}
        catch(e){setError(e.message);}finally{setBusy(false);}
    }
    async function save(e) {
        e.preventDefault();
        await perform(async()=>{
            const fields={title:editor.title,description:editor.description,kind:editor.kind,content:editor.content,version:editor.version,folderId:editor.folderId?Number(editor.folderId):null,tags:editor.tags.split(',').map(t=>t.trim()).filter(Boolean),source:editor.source?{kind:editor.source.kind,id:editor.source.id}:null};
            let body=fields;
            if(!editor.id&&editor.kind==='file'){body=new FormData();body.append('metadata',JSON.stringify(fields));body.append('file',editor.file);}
            await api(root+'/resources'+(editor.id?'/'+editor.id:''),{method:editor.id?'PATCH':'POST',body});
        });
    }
    async function next(){
        setMore(true);try{const result=await api(root+'/resources?offset='+data.nextOffset);setData(old=>({...result,resources:[...old.resources,...result.resources.filter(r=>!old.resources.some(x=>x.id===r.id))]}));}catch(e){setError(e.message);}finally{setMore(false);}
    }
    const rows=data?.resources||[];
    const visible=(focused?[focused,...rows.filter(r=>r.id!==focused.id)]:rows).filter(r=>(!folder||r.folderId===Number(folder))&&(filter==='all'||(filter==='saved'?r.bookmarked:r.status===filter))&&[r.title,r.description,r.content,r.fileName,...r.tags].join(' ').toLowerCase().includes(query.toLowerCase()));
    const change=(name,value)=>setEditor(old=>({...old,[name]:value}));
    const openEdit=r=>setEditor({...r,folderId:r.folderId||'',tags:r.tags.join(', ')});
    return <section className={styles.page}>
        <header className={styles.header}><div><h1>Resource Library</h1><p>Organize and share room material.</p></div><div className={styles.actions}>
            {!room.archived&&<><button type="button" onClick={()=>setFolderEditor({name:'',description:''})}>+ Folder</button><button type="button" className={styles.primary} onClick={()=>setEditor({...blank,folderId:folder})}>+ Resource</button></>}
        </div></header>
        <div className={styles.filters}><label>Search<input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Title, note or tag"/></label>
        <label>Topic folder<select value={folder} onChange={e=>setFolder(e.target.value)}><option value="">All folders</option>{data?.folders.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
        <label>Show<select value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">All visible</option><option value="saved">Bookmarks</option><option value="published">Published</option><option value="pending">Pending</option><option value="rejected">Rejected</option></select></label></div>
        {folder&&data?.folders.find(x=>x.id===Number(folder))?.description&&<p className={styles.muted}>{data.folders.find(x=>x.id===Number(folder)).description}</p>}
        {error&&!editor&&!review&&!folderEditor&&<p role="alert" className={styles.error}>{error} <button onClick={()=>load()}>Retry</button></p>}
        {!data&&!error&&<p role="status">Loading resources…</p>}
        {data&&!visible.length&&<p>No matching resources in this page.</p>}
        <div className={styles.cards}>{visible.map(r=><article key={r.id} className={styles.card}>
            <div className={styles.meta}>{r.kind} · Version {r.version} · {statusLabels[r.status]}{r.pinned?' · Pinned':''}</div>
            <h2>{r.title}</h2><p className={styles.muted}>{r.author} · {new Date(r.createdAt).toLocaleDateString()}</p>
            {r.description&&<p>{r.description}</p>}{r.tags.length>0&&<div className={styles.tags}>{r.tags.map(t=><span key={t}>{t}</span>)}</div>}
            {r.kind==='note'&&<p className={styles.note}>{r.content}</p>}
            {r.kind==='link'&&<a href={r.content} target="_blank" rel="noreferrer">Open link ↗</a>}
            {r.downloadUrl&&<a href={r.downloadUrl}>{r.fileName} · Download</a>}
            {r.source&&<Link to={r.source.url}>Related: {r.source.title}</Link>}
            {r.reason&&<p className={styles.muted}>Review: {r.reason}</p>}
            <div className={styles.actions}>
                {r.status==='published'&&<button disabled={busy} onClick={()=>perform(()=>api(root+'/resources/'+r.id+'/bookmark',{method:'PUT',body:{bookmarked:!r.bookmarked}}))}>{r.bookmarked?'Remove bookmark':'Bookmark'}</button>}
                {r.canEdit&&<><button disabled={busy} onClick={()=>openEdit(r)}>Edit</button><button disabled={busy} onClick={()=>{if(window.confirm('Remove this resource?'))perform(()=>api(root+'/resources/'+r.id,{method:'DELETE',body:{reason:'Removed from library.'}}));}}>Remove</button></>}
                {data?.admin&&!room.archived&&r.status==='published'&&<button disabled={busy} onClick={()=>perform(()=>api(root+'/resources/'+r.id,{method:'PATCH',body:{pinned:!r.pinned}}))}>{r.pinned?'Unpin':'Pin'}</button>}
                {data?.admin&&!room.archived&&r.status==='pending'&&<><button onClick={()=>setReview({id:r.id,decision:'approve',reason:''})}>Approve</button><button onClick={()=>setReview({id:r.id,decision:'reject',reason:''})}>Reject</button></>}
            </div></article>)}</div>
        {data?.nextOffset!=null&&<button type="button" disabled={more} onClick={next}>{more?'Loading…':'Load more resources'}</button>}
        {editor&&<Modal title={editor.id?'Edit resource':'New resource'} busy={busy} onClose={()=>{setEditor(null);setError('');}}>
            <form className={styles.form} onSubmit={save}>
                {!editor.id&&<label>Type<select value={editor.kind} onChange={e=>change('kind',e.target.value)}><option value="note">Shared note</option><option value="link">External link</option><option value="file">Upload file</option></select></label>}
                <label>Title<input required maxLength={150} value={editor.title} onChange={e=>change('title',e.target.value)}/></label>
                <label>Description<textarea maxLength={3000} value={editor.description} onChange={e=>change('description',e.target.value)}/></label>
                <label>Folder<select value={editor.folderId} onChange={e=>change('folderId',e.target.value)}><option value="">No folder</option>{data?.folders.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
                <label>Tags (comma separated)<input value={editor.tags} onChange={e=>change('tags',e.target.value)}/></label>
                <label>Version label<input required maxLength={40} value={editor.version} onChange={e=>change('version',e.target.value)}/></label>
                {editor.kind==='note'&&<label>Note<textarea required rows={6} maxLength={12000} value={editor.content} onChange={e=>change('content',e.target.value)}/></label>}
                {editor.kind==='link'&&<label>URL<input type="url" required value={editor.content} onChange={e=>change('content',e.target.value)}/></label>}
                {editor.kind==='file'&&!editor.id&&<label>File (up to 10 MB)<input type="file" required accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.csv,.png,.jpg,.jpeg" onChange={e=>change('file',e.target.files[0])}/></label>}
                <WorkSourcePicker token={room.token} value={editor.source} onChange={v=>change('source',v)} kinds={['document','message','file','pin','video-note','task','deadline','announcement']}/>
                {error&&<p role="alert" className={styles.error}>{error}</p>}<button className={styles.primary} disabled={busy}>{busy?'Saving…':'Save resource'}</button>
            </form></Modal>}
        {folderEditor&&<Modal title="New topic folder" busy={busy} onClose={()=>setFolderEditor(null)}><form className={styles.form} onSubmit={e=>{e.preventDefault();perform(()=>api(root+'/resource-folders',{method:'POST',body:folderEditor}));}}>
            <label>Name<input required maxLength={100} value={folderEditor.name} onChange={e=>setFolderEditor({...folderEditor,name:e.target.value})}/></label>
            <label>Description<textarea maxLength={1000} value={folderEditor.description} onChange={e=>setFolderEditor({...folderEditor,description:e.target.value})}/></label>
            {error&&<p role="alert" className={styles.error}>{error}</p>}<button className={styles.primary} disabled={busy}>Create folder</button></form></Modal>}
        {review&&<Modal title={review.decision==='approve'?'Approve resource':'Reject resource'} busy={busy} onClose={()=>setReview(null)}><form className={styles.form} onSubmit={e=>{e.preventDefault();perform(()=>api(root+'/resources/'+review.id+'/review',{method:'PATCH',body:{decision:review.decision,reason:review.reason.trim()||(review.decision==='approve'?'Approved for the room.':'')}}));}}>
            <label>Reason<textarea required={review.decision==='reject'} maxLength={500} value={review.reason} onChange={e=>setReview({...review,reason:e.target.value})}/></label>
            {error&&<p role="alert" className={styles.error}>{error}</p>}<button className={styles.primary} disabled={busy}>Confirm decision</button></form></Modal>}
    </section>;
}
