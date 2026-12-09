import {useEffect,useRef,useState} from 'react';
import {api} from '../../api';
import Modal from '../../components/Modal';
import AddIcon from '../../components/icons/AddIcon';
import styles from './Collaboration.module.css';

export default function GitHubAppConnect({root,initialResult,repository,connected,onClose,onConnected}){
 const [step,setStep]=useState(initialResult==='select'?'select':repository?'manage':'start');
 const [info,setInfo]=useState(null),[refresh,setRefresh]=useState(0);
 const [error,setError]=useState(initialResult&&initialResult!=='select'?'GitHub authorization did not finish. Try again.':'');
 const [installations,setInstallations]=useState([]),[installation,setInstallation]=useState('');
 const [repos,setRepos]=useState([]),[choice,setChoice]=useState(''),[consent,setConsent]=useState(false),[search,setSearch]=useState('');
 const [busy,setBusy]=useState(false),[loadingAccounts,setLoadingAccounts]=useState(false),[loadingRepos,setLoadingRepos]=useState(false);
 const [next,setNext]=useState(null),[nextInstall,setNextInstall]=useState(null),[installPending,setInstallPending]=useState(false);
 const pendingReturn=useRef(false);
 const loading=busy||loadingAccounts||loadingRepos;
 const selected=repos.find(r=>r.id===choice);
 const filtered=repos.filter(r=>r.name.toLowerCase().includes(search.trim().toLowerCase()));
 useEffect(()=>{let c;let first=true;function refreshInfo(){if(document.hidden)return;c?.abort();c=new AbortController();const signal=c.signal;api(root+'/github/info',{signal}).then(r=>{
   if(signal.aborted)return;setInfo(r);
   if(first&&r.authorized&&(!repository||initialResult==='select'))setStep('select');
   else if(!r.authorized)setStep(current=>current==='select'?'start':current);
   first=false;
 }).catch(e=>{if(!signal.aborted)setError(e.message);});}refreshInfo();window.addEventListener('focus',refreshInfo);document.addEventListener('visibilitychange',refreshInfo);return()=>{c?.abort();window.removeEventListener('focus',refreshInfo);document.removeEventListener('visibilitychange',refreshInfo);};},[root,repository,initialResult]);
 useEffect(()=>{if(step!=='select'||!info?.authorized)return;const c=new AbortController();setLoadingAccounts(true);setError('');setInstallations([]);setNextInstall(null);
   api(root+'/github/installations',{signal:c.signal}).then(r=>{if(c.signal.aborted)return;setInstallations(r.items);setNextInstall(r.nextPage);setInstallation(old=>r.items.some(i=>i.id===old)?old:r.items[0]?.id||'');}).catch(e=>{if(!c.signal.aborted){setError(e.message);setInstallation('');}}).finally(()=>{if(!c.signal.aborted)setLoadingAccounts(false);});return()=>{c.abort();};
 },[root,step,refresh,info?.authorized]);
 useEffect(()=>{setRepos([]);setChoice('');setNext(null);setConsent(false);setSearch('');setLoadingRepos(false);
   if(step!=='select'||!installation||loadingAccounts||!info?.authorized)return;
   const c=new AbortController();setLoadingRepos(true);api(root+'/github/repositories?'+new URLSearchParams({installation}),{signal:c.signal}).then(r=>{if(!c.signal.aborted){setRepos(r.items);setNext(r.nextPage);}}).catch(e=>{if(!c.signal.aborted)setError(e.message);}).finally(()=>{if(!c.signal.aborted)setLoadingRepos(false);});return()=>c.abort();
 },[root,step,installation,refresh,loadingAccounts,info?.authorized]);
 useEffect(()=>{
   function returned(){if(document.hidden||!pendingReturn.current)return;pendingReturn.current=false;setInstallPending(false);setStep('select');setRefresh(v=>v+1);}
   window.addEventListener('focus',returned);document.addEventListener('visibilitychange',returned);
   return()=>{window.removeEventListener('focus',returned);document.removeEventListener('visibilitychange',returned);};
 },[]);
 async function start(){setBusy(true);setError('');try{const r=await api(root+'/github/start',{method:'POST',body:{}});location.assign(r.url);}catch(e){setError(e.message);setBusy(false);}}
 function refreshRepos(){pendingReturn.current=false;setInstallPending(false);setStep('select');setRefresh(v=>v+1);}
 function openingInstall(){pendingReturn.current=true;setInstallPending(true);}
 async function more(installs){setBusy(true);setError('');try{const path=installs?'/github/installations?'+new URLSearchParams({page:nextInstall}):'/github/repositories?'+new URLSearchParams({installation,page:next});const r=await api(root+path);if(installs){setInstallations(old=>[...old,...r.items.filter(i=>!old.some(x=>x.id===i.id))]);setNextInstall(r.nextPage);}else{setRepos(old=>[...old,...r.items.filter(i=>!old.some(x=>x.id===i.id))]);setNext(r.nextPage);}}catch(e){setError(e.message);}finally{setBusy(false);}}
 async function connect(e){e.preventDefault();if(!selected||!installation||!consent||loading)return;setBusy(true);setError('');try{await api(root+'/github/connect',{method:'POST',body:{installation,repository:choice,consent:true}});onConnected();}catch(e){setError(e.message);setBusy(false);}}
 async function disconnect(){if(!window.confirm('Disconnect this room from GitHub? Contribution history and other room connections will be kept.'))return;setBusy(true);setError('');try{await api(root+'/settings',{method:'PUT',body:{repository:null}});onConnected();}catch(e){setError(e.message);setBusy(false);}}
 return <Modal title={repository?'Manage repository':'Connect repository'} busy={busy} focusField={false} onClose={onClose}><div className={styles.githubPanel}>
 {repository&&<div className={styles.githubCurrent}><div><small>{connected?'Connected repository':'Legacy webhook repository'}</small><strong>{repository}</strong></div><span>Connected</span></div>}
 {step!=='select'?<><p>{info?.login?'Connected as @'+info.login+'.':'Connect your GitHub identity to continue.'} Choose a repository you administer for this room. Other rooms are unaffected.</p>
 <button className={styles.githubConnect} disabled={busy||!info} onClick={info?.authorized?()=>setStep('select'):start}>{repository?'Change repository':info?.authorized?'Choose repository':info?.login?'Renew GitHub access':'Continue with GitHub'}</button>
 {repository&&<button type="button" className={styles.githubDisconnect} disabled={busy} onClick={disconnect}>Disconnect repository</button>}</>:<form className={styles.githubPanel} onSubmit={connect}>
 <p>Select a previously authorized repository, or authorize a new one without leaving this room.</p>
 <label>GitHub account or organization<select value={installation} disabled={loading} onChange={e=>setInstallation(e.target.value)}><option value="">Choose installation</option>{installations.map(item=><option key={item.id} value={item.id}>{item.account}</option>)}</select></label>
 {nextInstall&&<button type="button" className={styles.githubSecondary} disabled={loading} onClick={()=>more(true)}>More installations</button>}
 <label>Search repositories<input type="search" value={search} placeholder="Search loaded repositories" onChange={e=>setSearch(e.target.value)} disabled={loading||!installation}/></label>
 <div className={styles.githubRepositoryList} role="group" aria-label="Previously authorized repositories">
 {filtered.map(item=><label key={item.id} className={styles.githubRepoOption}><input type="radio" name="github-room-repository" value={item.id} checked={choice===item.id} disabled={loading} onChange={()=>{setChoice(item.id);setConsent(false);}}/><span><strong>{item.name}</strong><small>{item.private?'Private':'Public'}{repository?.toLowerCase()===item.name.toLowerCase()?' · Current room':''}</small></span></label>)}
 {!loading&&!filtered.length&&<p>{!installations.length?'No accessible installations. Authorize a repository below.':!installation?'Choose an installation.':search?'No matching repositories in the loaded pages.':'No eligible repositories on this page. Only repositories you administer can be connected.'}</p>}</div>
 {next&&<button type="button" className={styles.githubSecondary} disabled={loading} onClick={()=>more(false)}>Load more repositories</button>}
 <div className={styles.githubAddRepo}>{info?.installUrl&&<a className={styles.githubSecondary} href={info.installUrl} target="_blank" rel="noopener noreferrer" onClick={openingInstall}><AddIcon size={18} /> Authorize a new repository</a>}<button className={styles.githubSecondary} type="button" disabled={loading} onClick={refreshRepos}>Refresh repositories</button></div>
 {installPending&&<p role="status">Finish repository access on GitHub, then return to this room. The list refreshes when you return; you can also refresh manually.</p>}
 {selected&&<label className={styles.githubConsent}><input type="checkbox" checked={consent} disabled={loading} onChange={e=>setConsent(e.target.checked)}/><span>Share verified commit titles and links from <strong>{selected.name}</strong> with this room, including private repository activity. This does not grant repository access.</span></label>}
 <button className={styles.githubConnect} disabled={loading||!selected||!consent}>Connect selected repository</button>
 <div className={styles.githubActions}><button type="button" className={styles.githubSecondary} disabled={loading} onClick={()=>{setStep(repository?'manage':'start');setLoadingAccounts(false);setLoadingRepos(false);}}>Back</button><button type="button" className={styles.githubSecondary} disabled={loading} onClick={start}>Renew GitHub authorization</button></div>
 </form>}
 {error&&<p className={styles.error} role="alert">{error}</p>}{(loading||!info&&!error)&&<p role="status">Loading GitHub…</p>}
 </div></Modal>;
}
