import {useCallback,useEffect,useState} from 'react';
import {useSearchParams} from 'react-router';
import {api} from '../../api';
import styles from './Account.module.css';

const root='/github-app/account';
export default function GitHubIntegration({reload}){
 const [params,setParams]=useSearchParams();
 const [data,setData]=useState(null),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
 const [accounts,setAccounts]=useState([]),[installation,setInstallation]=useState(''),[repos,setRepos]=useState([]),[next,setNext]=useState(null),[nextAccount,setNextAccount]=useState(null),[listing,setListing]=useState(false);
 const load=useCallback(async signal=>{try{const response=await api(root,{signal});if(!signal?.aborted)setData(response);}catch(e){if(!signal?.aborted)setError(e.message);}},[]);
 useEffect(()=>{const c=new AbortController();load(c.signal);return()=>c.abort();},[load]);
 useEffect(()=>{const result=params.get('githubApp');if(!result)return;setNotice(result==='linked'?'GitHub account connected.':result==='conflict'?'Use the GitHub account already linked to this Compose account.':'GitHub authorization did not finish. Try again.');const updated=new URLSearchParams(params);updated.delete('githubApp');setParams(updated,{replace:true});},[params,setParams]);
 useEffect(()=>{setAccounts([]);setInstallation('');setNextAccount(null);setListing(false);if(!data?.authorized)return;const c=new AbortController();setListing(true);api(root+'/installations',{signal:c.signal}).then(r=>{if(!c.signal.aborted){setAccounts(r.items);setNextAccount(r.nextPage);if(r.items.length)setInstallation(r.items[0].id);}}).catch(e=>{if(!c.signal.aborted)setError(e.message);}).finally(()=>{if(!c.signal.aborted)setListing(false);});return()=>c.abort();},[data]);
 useEffect(()=>{setRepos([]);setNext(null);if(!data?.authorized||!installation)return;const c=new AbortController();setListing(true);api(root+'/repositories?'+new URLSearchParams({installation}),{signal:c.signal}).then(r=>{if(!c.signal.aborted){setRepos(r.items);setNext(r.nextPage);}}).catch(e=>{if(!c.signal.aborted)setError(e.message);}).finally(()=>{if(!c.signal.aborted)setListing(false);});return()=>c.abort();},[data,installation]);
 async function connect(){setBusy(true);setError('');try{const r=await api(data?.enabled?root+'/start':'/auth/github/link',{method:'POST',body:{}});location.assign(r.url);}catch(e){setError(e.message);setBusy(false);}}
 async function disconnect(){if(!window.confirm('Disconnect your GitHub identity? Future commits will no longer be credited to you. Room repository connections and existing history stay intact.'))return;setBusy(true);setError('');try{await api('/auth/github/link',{method:'DELETE'});setData(null);setNotice('GitHub account disconnected.');await load();reload?.();}catch(e){setError(e.message);}finally{setBusy(false);}}
 async function more(isAccount){setListing(true);setError('');try{const r=await api(root+(isAccount?'/installations?'+new URLSearchParams({page:nextAccount}):'/repositories?'+new URLSearchParams({installation,page:next})));if(isAccount){setAccounts(old=>[...old,...r.items]);setNextAccount(r.nextPage);}else{setRepos(old=>[...old,...r.items]);setNext(r.nextPage);}}catch(e){setError(e.message);}finally{setListing(false);}}
 return <section className={styles.card} id="github-integration" aria-labelledby="github-integration-title">
 <div className={styles.integrationHead}><div><h2 id="github-integration-title">GitHub integration</h2><p className={styles.hint}>Connect your identity once. Choose which repositories to track separately in each room.</p></div>{data?.login&&<span className={styles.integrationState}>Linked</span>}</div>
 {data?.login&&<strong>@{data.login}</strong>}
 {!data&&!error&&<p role="status" className={styles.hint}>Loading GitHub integration…</p>}
 {data&&<><div className={styles.actions}>{(!data.login||data.enabled)&&<button type="button" className={styles.primary} onClick={connect} disabled={busy}>{data.authorized?'Renew authorization':data.login?'Authorize repositories':'Connect GitHub'}</button>}{data.installUrl&&<a className={styles.quiet} href={data.installUrl} target="_blank" rel="noopener noreferrer">Manage repository access on GitHub</a>}{data.authorized&&<button type="button" className={styles.quiet} onClick={()=>{setError('');load();}} disabled={busy||listing}>Refresh repositories</button>}</div>
 {data.login&&!data.authorized&&<p className={styles.hint}>Your verified identity remains linked. Authorize repository access to browse repositories and connect rooms.</p>}
 {data.authorized&&<div className={styles.integrationRepos}><h3>Authorized repositories</h3><p className={styles.hint}>These repositories are accessible through Compose's GitHub App installations. They are not tracked until a room administrator connects one.</p>
 <label className={styles.field}>GitHub account or organization<select value={installation} onChange={e=>setInstallation(e.target.value)} disabled={listing}><option value="">Choose installation</option>{accounts.map(a=><option key={a.id} value={a.id}>{a.account}</option>)}</select></label>
 {nextAccount&&<button type="button" className={styles.quiet} disabled={listing} onClick={()=>more(true)}>More accounts</button>}
 {!accounts.length&&!listing&&<p className={styles.hint}>No installations available. Install the app on GitHub and refresh.</p>}
 <ul className={styles.integrationList}>{repos.map(repo=><li key={repo.id}><div><a href={'https://github.com/'+repo.name} target="_blank" rel="noopener noreferrer">{repo.name}</a><small>{repo.private?'Private':'Public'} · {repo.canManage?'Eligible for room connection':'Not eligible for room connection'}</small></div></li>)}</ul>
 {installation&&!repos.length&&!listing&&<p className={styles.hint}>No repositories available on this page.</p>}{next&&<button type="button" className={styles.quiet} disabled={listing} onClick={()=>more(false)}>Load more repositories</button>}{listing&&<p role="status" className={styles.hint}>Loading repositories…</p>}</div>}
 {data.login&&<><button type="button" className={styles.dangerOutline} onClick={disconnect} disabled={busy||listing}>Disconnect GitHub account</button><p className={styles.hint}>To revoke access at GitHub itself, use your <a href="https://github.com/settings/apps/authorizations" target="_blank" rel="noopener noreferrer">authorized GitHub Apps</a>. Disconnecting here does not uninstall the app or disconnect other rooms.</p></>}
 </>}
 {notice&&<p className={styles.status} role="status">{notice}</p>}{error&&<p className={styles.error} role="alert">{error} <button type="button" onClick={()=>{setError('');load();}}>Retry</button></p>}
 </section>;
}
