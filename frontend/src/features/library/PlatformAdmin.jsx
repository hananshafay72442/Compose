import {useCallback,useEffect,useState} from 'react';
import {api} from '../../api';
import Modal from '../../components/Modal';
import styles from './Library.module.css';

export default function PlatformAdmin(){
    const [data,setData]=useState(null),[error,setError]=useState(''),[decision,setDecision]=useState(null),[busy,setBusy]=useState(false);
    const load=useCallback(async()=>{try{setData(await api('/platform-admin'));setError('');}catch(e){setError(e.message);}},[]);
    useEffect(()=>{load();},[load]);
    async function submit(e){e.preventDefault();setBusy(true);setError('');try{await api(decision.path,{method:decision.method,body:{decision:decision.action,reason:decision.reason}});setDecision(null);await load();}catch(e){setError(e.message);}finally{setBusy(false);}}
    const open=(path,method,action)=>setDecision({path,method,action,reason:''});
    return <section className={styles.page}><header className={styles.header}><div><h1>Platform administration</h1><p>Review reported content and perform authorized recovery. This does not grant room membership.</p></div></header>
        {error&&!decision&&<p role="alert" className={styles.error}>{error}</p>}
        {!data&&!error&&<p role="status">Loading administration…</p>}
        {data&&<><p>{data.roomCount} rooms · {data.userCount} accounts</p>
        <h2>Pending abuse reports</h2>{!data.reports.length&&<p>No pending reports.</p>}
        <div className={styles.cards}>{data.reports.map(r=><article className={styles.card} key={r.id}><h3>Report #{r.id} · Room #{r.roomId}</h3><p>{r.reason}</p><p>{r.body||r.attachment||'Content unavailable'}</p><div className={styles.actions}><button onClick={()=>open('/platform-admin/reports/'+r.id,'PATCH','remove')}>Remove reported content</button><button onClick={()=>open('/platform-admin/reports/'+r.id,'PATCH','dismiss')}>Dismiss</button></div></article>)}</div>
        <h2>Archived rooms</h2>{!data.archived.length&&<p>No archived rooms.</p>}
        <div className={styles.cards}>{data.archived.map(r=><article className={styles.card} key={r.id}><h3>{r.name}</h3><button onClick={()=>open('/platform-admin/rooms/'+r.id+'/restore','POST','restore')}>Restore room</button></article>)}</div>
        <h2>Platform audit history</h2><div className={styles.cards}>{data.audit.map(r=><article key={r.id} className={styles.card}><strong>{r.action} · #{r.target}</strong><p>{r.reason}</p><p className={styles.muted}>{r.actor} · {new Date(r.createdAt).toLocaleString()}</p></article>)}</div></>}
        {decision&&<Modal title="Confirm administrative action" busy={busy} onClose={()=>setDecision(null)}><form className={styles.form} onSubmit={submit}><p>Action: {decision.action}</p><label>Required reason<textarea required maxLength={500} value={decision.reason} onChange={e=>setDecision({...decision,reason:e.target.value})}/></label>{error&&<p role="alert" className={styles.error}>{error}</p>}<button className={styles.primary} disabled={busy}>Confirm</button></form></Modal>}
    </section>;
}
