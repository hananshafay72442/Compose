import {useEffect,useLayoutEffect,useRef,useSyncExternalStore} from 'react';
import {ErrorPage} from '../pages/errors/ErrorPage';
import {connection} from './connection.js';
import styles from '../pages/errors/ErrorPage.module.css';

export default function ConnectionErrorGate() {
    const code=useSyncExternalStore(connection.subscribe,connection.getSnapshot);
    const dialog=useRef(null);
    useEffect(()=>{
        const offline=()=>connection.offline();
        const online=()=>{void connection.probe();};
        window.addEventListener('offline',offline);
        window.addEventListener('online',online);
        if(!navigator.onLine)offline();
        return()=>{window.removeEventListener('offline',offline);window.removeEventListener('online',online);};
    },[]);
    useEffect(()=>{
        if(!code)return;
        // Keep the underlying route alive and resume when the server actually responds.
        const timer=setInterval(()=>{if(navigator.onLine)void connection.probe();},5000);
        if(navigator.onLine)void connection.probe();
        return()=>clearInterval(timer);
    },[code]);
    useLayoutEffect(()=>{
        const node=dialog.current;
        if(code&&node&&!node.open)node.showModal();
        if(!code&&node?.open)node.close();
    },[code]);
    return <dialog ref={dialog} className={styles.connectionDialog} aria-label="Connection interrupted" onCancel={event=>event.preventDefault()}>
        {code&&<ErrorPage key={code} code={code} recovery={connection.probe}/>}
    </dialog>;
}
