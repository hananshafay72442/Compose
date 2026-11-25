import {useEffect,useState} from 'react';
import {Link} from 'react-router';
import {api} from '../../api';
import styles from './Library.module.css';
const types=[['all','All content'],['document','Documents'],['resource','Resources'],['message','Discussions'],['file','Files'],['task','Tasks'],['deadline','Deadlines'],['video-note','Video notes'],['announcement','Announcements']];
const initial={q:'',kind:'all',topic:'',author:'',from:'',to:''};
export default function RoomSearch({room,members}) {
    const [tab,setTab]=useState('search'),[form,setForm]=useState(initial),[filters,setFilters]=useState(initial),[data,setData]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[revision,setRevision]=useState(0);
    const root='/room/'+encodeURIComponent(room.token);
    const path=tab==='search'?root+'/search?'+new URLSearchParams(filters):root+'/activity';
    useEffect(()=>{const c=new AbortController();setData(null);setError('');api(path,{signal:c.signal}).then(r=>{if(!c.signal.aborted)setData(r);}).catch(e=>{if(!c.signal.aborted)setError(e.message);});return()=>c.abort();},[path,revision]);
    async function next(){setBusy(true);try{const suffix=tab==='search'?'&offset='+data.nextOffset:'?before='+data.nextCursor;const result=await api(path+suffix);setData(old=>({...result,items:[...old.items,...result.items]}));}catch(e){setError(e.message);}finally{setBusy(false);}}
    const change=(name,value)=>setForm(old=>({...old,[name]:value}));
    return <section className={styles.page}><header className={styles.header}><div><h1>Search & Activity</h1><p>Find room work and trace significant changes.</p></div></header>
        <nav className={styles.actions} aria-label="Search view"><button aria-pressed={tab==='search'} onClick={()=>setTab('search')}>Search</button><button aria-pressed={tab==='activity'} onClick={()=>setTab('activity')}>Activity history</button></nav>
        {tab==='search'&&<form className={styles.form} onSubmit={e=>{e.preventDefault();setFilters({...form});setRevision(n=>n+1);}}>
            <label>Keywords<input type="search" maxLength={200} value={form.q} onChange={e=>change('q',e.target.value)} placeholder="Find room content"/></label>
            <div className={styles.filters}>
                <label>Content type<select value={form.kind} onChange={e=>change('kind',e.target.value)}>{types.map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
                <label>Topic<input maxLength={100} value={form.topic} onChange={e=>change('topic',e.target.value)} placeholder="Folder, tag or topic"/></label>
                <label>Author<select value={form.author} onChange={e=>change('author',e.target.value)}><option value="">Anyone</option>{members.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
                <label>From<input type="date" value={form.from} onChange={e=>change('from',e.target.value)}/></label><label>To<input type="date" value={form.to} onChange={e=>change('to',e.target.value)}/></label>
            </div><button className={styles.primary}>Search room</button></form>}
        {error&&<p role="alert" className={styles.error}>{error} <button onClick={()=>setRevision(n=>n+1)}>Retry</button></p>}
        {!data&&!error&&<p role="status">Loading…</p>}
        {data&&!data.items.length&&<p>No matching items.</p>}
        <div className={styles.cards}>{data?.items.map(item=><article className={styles.card} key={item.kind?item.kind+'-'+item.id:item.id}>
            <div className={styles.meta}>{item.action?item.action.replaceAll('.',' · '):types.find(x=>x[0]===item.kind)?.[1]} · {new Date(item.createdAt).toLocaleString()}</div>
            <h2><Link to={item.source?.url||item.url}>{item.source?.title||item.title}</Link></h2><p className={styles.muted}>{item.actor||item.author}</p>
        </article>)}</div>
        {(data?.nextOffset!=null||data?.nextCursor!=null)&&<button disabled={busy} onClick={next}>Load more</button>}
    </section>;
}
