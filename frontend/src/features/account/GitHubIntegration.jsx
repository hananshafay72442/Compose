import {useCallback,useEffect,useState} from 'react';
import {Link,useSearchParams} from 'react-router';
import {api} from '../../api';
import styles from './Account.module.css';

const root='/github-app/account';
export default function GitHubIntegration({reload}){
 const [params,setParams]=useSearchParams();
 const [data,setData]=useState(null),[rooms,setRooms]=useState(null),[next,setNext]=useState(null);
 const [error,setError]=useState(''),[roomError,setRoomError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[listing,setListing]=useState(false);
 const load=useCallback(async signal=>{try{const response=await api(root,{signal});if(!signal?.aborted){setData(response);setError('');}}catch(e){if(!signal?.aborted)setError(e.message);}},[]);
 const loadRooms=useCallback(async (signal,before)=>{setListing(true);setRoomError('');try{const response=await api(root+'/rooms'+(before?'?before='+encodeURIComponent(before):''),{signal});if(!signal?.aborted){setRooms(old=>before?[...(old||[]),...response.items]:response.items);setNext(response.nextBefore);}}catch(e){if(!signal?.aborted)setRoomError(e.message);}finally{if(!signal?.aborted)setListing(false);}},[]);
 useEffect(()=>{let c;function refresh(){if(document.hidden)return;c?.abort();c=new AbortController();load(c.signal);loadRooms(c.signal);}refresh();window.addEventListener('focus',refresh);document.addEventListener('visibilitychange',refresh);return()=>{c?.abort();window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',refresh);};},[load,loadRooms]);
 useEffect(()=>{const result=params.get('githubApp');if(!result)return;setNotice(result==='linked'?'GitHub account connected.':result==='conflict'?'Use the GitHub account already linked to this Compose account.':'GitHub authorization did not finish. Try again.');const updated=new URLSearchParams(params);updated.delete('githubApp');setParams(updated,{replace:true});},[params,setParams]);
 async function connect(){setBusy(true);setError('');try{const r=await api(data?.enabled?root+'/start':'/auth/github/link',{method:'POST',body:{}});location.assign(r.url);}catch(e){setError(e.message);setBusy(false);}}
 async function disconnect(){if(!window.confirm('Disconnect your GitHub identity? Future commits will no longer be credited to you. Room repository connections and existing history stay intact.'))return;setBusy(true);setError('');try{await api('/auth/github/link',{method:'DELETE'});setNotice('GitHub account disconnected.');await load();reload?.();}catch(e){setError(e.message);}finally{setBusy(false);}}
 return <section className={styles.card} id="github-integration" aria-labelledby="github-integration-title">
 <div className={styles.integrationHead}><div><h2 id="github-integration-title">GitHub account</h2><p className={styles.hint}>Your identity is used to credit verified commits in your rooms.</p></div>{data&&<span className={styles.integrationState}>{data.login?'Connected':'Not connected'}</span>}</div>
 {data?.login&&<><strong>@{data.login}</strong><p className={styles.hint}>Linked to your Compose account on all devices.</p>{data.enabled&&<p className={styles.hint}>{data.repositoryAccess?'Repository access is available.':'Renew repository access once to use it on any device.'}</p>}</>}
 {!data&&!error&&<p role="status" className={styles.hint}>Loading GitHub account…</p>}
 {data&&!data.login&&<button className={styles.primary} type="button" onClick={connect} disabled={busy}>Connect GitHub account</button>}
 {data?.login&&<>{data.enabled&&<button type="button" className={styles.primary} onClick={connect} disabled={busy}>Renew repository access</button>}<button type="button" className={styles.dangerOutline} onClick={disconnect} disabled={busy}>Disconnect GitHub account</button><p className={styles.hint}>Disconnecting your identity does not disconnect any room repository. You can also revoke Compose access on <a href="https://github.com/settings/apps/authorizations" target="_blank" rel="noopener noreferrer">GitHub</a>.</p></>}
 {notice&&<p className={styles.status} role="status">{notice}</p>}{error&&<p className={styles.error} role="alert">{error} <button type="button" onClick={()=>load()}>Retry</button></p>}
 <div className={styles.integrationRepos}><div className={styles.integrationHead}><h3>Connected rooms</h3><button type="button" className={styles.quiet} disabled={listing} onClick={()=>loadRooms()}>Refresh</button></div>
 <p className={styles.hint}>Repositories connected to rooms you belong to. Open a room to manage its repository; this list does not grant GitHub repository access.</p>
 <ul className={styles.integrationList}>{rooms?.map(room=><li key={room.token}><Link className={styles.integrationRoom} to={'/dashboard/rooms/'+encodeURIComponent(room.token)+'?view=pulse'}><div><strong>{room.name}</strong><small>{room.repository}</small></div><span>{room.archived?'Archived':room.connection==='manual'?'Legacy webhook':room.canManage?'Manage in room':'Connected'}</span><span aria-hidden="true">›</span></Link></li>)}</ul>
 {rooms?.length===0&&!listing&&<p className={styles.hint}>No connected rooms yet. Open Contribution Pulse in a room to connect a repository.</p>}
 {listing&&<p className={styles.hint} role="status">Loading rooms…</p>}
 {roomError&&<p className={styles.error} role="alert">{roomError} <button type="button" onClick={()=>loadRooms()}>Retry</button></p>}
 {next&&<button type="button" className={styles.quiet} disabled={listing} onClick={()=>loadRooms(undefined,next)}>Load more rooms</button>}
 </div></section>;
}
