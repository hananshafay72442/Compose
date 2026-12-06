import {useEffect,useState} from 'react';
import {api} from '../../api';
import Modal from '../../components/Modal';
import styles from './Collaboration.module.css';

export default function GitHubAppConnect({root,initialResult,repository,connected,onClose,onConnected}){
 const [step,setStep]=useState(initialResult==='select'?'select':repository?'manage':'start');
 const [authorized,setAuthorized]=useState(false);
 const [refresh,setRefresh]=useState(0);
 const [error,setError]=useState(initialResult&&initialResult!=='select'?'GitHub authorization did not finish. Try again.':'');
 const [installations,setInstallations]=useState([]),[installation,setInstallation]=useState('');
 const [repos,setRepos]=useState([]),[choice,setChoice]=useState(''),[consent,setConsent]=useState(false);
 const [busy,setBusy]=useState(false),[next,setNext]=useState(null),[nextInstall,setNextInstall]=useState(null);
 const [installUrl,setInstallUrl]=useState('');
 useEffect(()=>{const c=new AbortController();api(root+'/github/info',{signal:c.signal}).then(r=>{if(c.signal.aborted)return;setInstallUrl(r.installUrl);setAuthorized(r.authorized);if(r.authorized&&!repository)setStep('select');}).catch(()=>{});return()=>c.abort();},[root,repository]);
 useEffect(()=>{if(step!=='select')return;const c=new AbortController();setBusy(true);api(root+'/github/installations',{signal:c.signal}).then(r=>{if(c.signal.aborted)return;setInstallations(r.items);setNextInstall(r.nextPage);if(r.items.length===1)setInstallation(r.items[0].id);}).catch(e=>{if(!c.signal.aborted)setError(e.message);}).finally(()=>{if(!c.signal.aborted)setBusy(false);});return()=>c.abort();},[root,step,refresh]);
 useEffect(()=>{if(!installation)return;const c=new AbortController();setRepos([]);setChoice('');setNext(null);setConsent(false);setBusy(true);setError('');api(root+'/github/repositories?'+new URLSearchParams({installation}),{signal:c.signal}).then(r=>{if(!c.signal.aborted){setRepos(r.items);setNext(r.nextPage);}}).catch(e=>{if(!c.signal.aborted)setError(e.message);}).finally(()=>{if(!c.signal.aborted)setBusy(false);});return()=>c.abort();},[root,installation]);
 async function start(){setBusy(true);setError('');try{const r=await api(root+'/github/start',{method:'POST',body:{}});location.assign(r.url);}catch(e){setError(e.message);setBusy(false);}}
 async function more(installs){setBusy(true);setError('');try{const path=installs?'/github/installations?'+new URLSearchParams({page:nextInstall}):'/github/repositories?'+new URLSearchParams({installation,page:next});const r=await api(root+path);if(installs){setInstallations(old=>[...old,...r.items]);setNextInstall(r.nextPage);}else{setRepos(old=>[...old,...r.items]);setNext(r.nextPage);}}catch(e){setError(e.message);}finally{setBusy(false);}}
 async function connect(e){e.preventDefault();if(!choice||!installation||!consent)return;setBusy(true);setError('');try{await api(root+'/github/connect',{method:'POST',body:{installation,repository:choice,consent:true}});onConnected();}catch(e){setError(e.message);setBusy(false);}}
 async function disconnect(){if(!window.confirm('Disconnect this room from GitHub? Contribution history will be kept.'))return;setBusy(true);try{await api(root+'/settings',{method:'PUT',body:{repository:null}});onConnected();}catch(e){setError(e.message);setBusy(false);}}
 function close(){onClose();}
 return <Modal title={repository?"Manage GitHub repository":"Connect GitHub"} busy={busy} focusField={false} onClose={close}><div className={styles.githubPanel}>
 {repository&&<p>Current repository: <strong>{repository}</strong>{connected?' · GitHub App':''}</p>}
 {step!=='select'?<>{repository&&<p role="status">Connected. New verified commits will be tracked in this room.</p>}<p>Choose a repository you administer. Your personal GitHub authorization is managed in Settings.</p>{installUrl&&<a href={installUrl} target="_blank" rel="noopener noreferrer">Install or manage the Compose GitHub App</a>}<button className={styles.githubConnect} disabled={busy} onClick={authorized?()=>setStep('select'):start}>{repository?'Change repository':authorized?'Choose repository':'Continue with GitHub'}</button>{repository&&<button disabled={busy} onClick={disconnect}>Disconnect repository</button>}</>:<form className={styles.githubPanel} onSubmit={connect}>
 <label>GitHub account or organization<select value={installation} disabled={busy} onChange={e=>setInstallation(e.target.value)}><option value="">Choose installation</option>{installations.map(item=><option key={item.id} value={item.id}>{item.account}</option>)}</select></label>{nextInstall&&<button type="button" disabled={busy} onClick={()=>more(true)}>More installations</button>}
 {!installations.length&&!busy&&<p>No accessible installations. {installUrl&&<a href={installUrl} target="_blank" rel="noopener noreferrer">Install the app on GitHub</a>}, then <button type="button" disabled={busy} onClick={()=>setRefresh(v=>v+1)}>Refresh installations</button>.</p>}
 <label>Repository<select value={choice} disabled={busy||!installation} onChange={e=>{setChoice(e.target.value);setConsent(false);}}><option value="">Select repository</option>{repos.map(item=><option key={item.id} value={item.id}>{item.name}{item.private?' (private)':''}</option>)}</select></label>{next&&<button type="button" disabled={busy} onClick={()=>more(false)}>More repositories</button>}
 {installation&&!repos.length&&!busy&&<p>No eligible repository on this page. Only repositories you administer are shown.</p>}
 <label className={styles.githubConsent}><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/><span>Share verified commit titles and links with this room, including private repository activity. This does not grant repository access to room members.</span></label>
 <button className={styles.githubConnect} disabled={busy||!choice||!consent}>Connect repository</button><button type="button" disabled={busy} onClick={()=>{setInstallation('');setStep('start');}}>Back</button><button type="button" disabled={busy} onClick={start}>Renew GitHub authorization</button>
 </form>}
 {error&&<p className={styles.error} role="alert">{error}</p>}{busy&&<p role="status">Connecting…</p>}
 </div></Modal>;
}
