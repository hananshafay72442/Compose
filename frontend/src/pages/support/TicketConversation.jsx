import { useEffect, useState } from 'react';
import { api } from '../../api';
import styles from './SupportPage.module.css';

const labels = {open:'Pending', pending:'Pending', resolved:'Resolved', closed:'Closed'};
export default function TicketConversation({ticketId,onClose,onChange}) {
    const [ticket,setTicket] = useState(null);
    const [body,setBody] = useState('');
    const [replyId,setReplyId] = useState(null);
    const [busy,setBusy] = useState(false);
    const [error,setError] = useState('');
    const [refresh,setRefresh] = useState(0);
    useEffect(() => {
        const controller = new AbortController();
        api('/support/' + ticketId, {signal:controller.signal}).then(data => {
            if (!controller.signal.aborted) {setTicket(data);setError('');}
        }).catch(err => {if (!controller.signal.aborted) setError(err.message);});
        return () => controller.abort();
    }, [ticketId,refresh]);
    async function action(kind) {
        setBusy(true);setError('');
        const id = replyId || crypto.randomUUID();
        if (kind === 'reply') setReplyId(id);
        try {
            const data = await api('/support/' + ticketId + '/' + kind, {method:'POST',body:kind === 'reply' ? {body:body.trim(),clientId:id} : {}});
            setTicket(data);onChange(data);
            if (kind === 'reply') {setBody('');setReplyId(null);}
        } catch (err) {setError(err.message);} finally {setBusy(false);}
    }
    return <section className={styles.conversation} aria-label="Report conversation">
        <div className={styles.conversationHeading}><strong>Report #{ticketId}</strong><button type="button" onClick={onClose}>Close view</button></div>
        {error && <p role="alert">{error}</p>}
        {ticket ? <>
            <h3>{ticket.title}</h3><p>{labels[ticket.status]}</p>
            <div className={styles.conversationMessage}><small>Your original report</small><p>{ticket.details}</p></div>
            {ticket.activity.map(item => item.kind === 'status' ? <p key={item.id} className={styles.conversationStatus}>Status changed to {labels[item.body]}</p> : <div key={item.id} className={styles.conversationMessage}><small>{item.kind === 'admin_reply' ? 'Compose Support' : 'You'} · {new Date(item.createdAt).toLocaleString()}</small><p>{item.body}</p></div>)}
            {['closed','resolved'].includes(ticket.status) && <button type="button" disabled={busy} onClick={() => action('reopen')}>Reopen report</button>}
            {ticket.status !== 'closed' && <form onSubmit={event => {event.preventDefault();action('reply');}}><label htmlFor="support-reply">Reply</label><textarea id="support-reply" rows={4} maxLength={4000} value={body} disabled={busy} onChange={event => {setBody(event.target.value);setReplyId(null);}}/><button className={styles.primary} disabled={busy || !body.trim()}>Send reply</button></form>}
        </> : !error && <p>Loading report…</p>}
        <button type="button" disabled={busy} onClick={() => setRefresh(value => value + 1)}>Refresh conversation</button>
    </section>;
}
