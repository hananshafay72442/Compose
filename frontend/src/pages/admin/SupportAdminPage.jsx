import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { api } from '../../api';
import styles from './SupportAdminPage.module.css';

const statuses = ['open', 'pending', 'resolved', 'closed'];
const labels = { open:'Open', pending:'Pending', resolved:'Resolved', closed:'Closed', feedback:'Feedback', problem:'Problem', suggestion:'Suggestion', access:'Accessibility', privacy:'Privacy', security:'Security' };
const date = value => new Date(value).toLocaleString();
export default function SupportAdminPage() {
    const [filter, setFilter] = useState('all');
    const [query, setQuery] = useState('');
    const [search, setSearch] = useState('');
    const [rows, setRows] = useState(null);
    const [next, setNext] = useState(null);
    const [counts, setCounts] = useState({});
    const [selected, setSelected] = useState(null);
    const [ticket, setTicket] = useState(null);
    const [error, setError] = useState('');
    const [denied, setDenied] = useState(false);
    const [refresh, setRefresh] = useState(0);
    const [busy, setBusy] = useState(false);
    const [body, setBody] = useState('');
    const [replyId, setReplyId] = useState(null);
    useEffect(() => { document.title = 'Support administration · Compose'; }, []);
    useEffect(() => {
        const controller = new AbortController();
        const params = new URLSearchParams({status:filter, q:search});
        api('/support/admin?' + params, {signal:controller.signal}).then(data => {
            if (controller.signal.aborted) return;
            setRows(data.tickets); setCounts(data.counts); setNext(data.next); setDenied(false); setError('');
        }).catch(err => {
            if (!controller.signal.aborted) { setError(err.message); if (err.status === 403 || err.status === 401) {setDenied(true); setRows(null); setTicket(null);} }
        });
        return () => controller.abort();
    }, [filter, search, refresh]);
    useEffect(() => {
        if (selected === null) return;
        const controller = new AbortController();
        api('/support/admin/' + selected, {signal:controller.signal}).then(data => {
            if (!controller.signal.aborted) setTicket(data);
        }).catch(err => { if (!controller.signal.aborted) setError(err.message); });
        return () => controller.abort();
    }, [selected, refresh]);
    async function loadMore() {
        setBusy(true);
        try {
            const params = new URLSearchParams({status:filter,q:search,before:String(next)});
            const data = await api('/support/admin?' + params);
            setRows(previous => [...previous,...data.tickets]); setNext(data.next);
        } catch (err) { setError(err.message); } finally { setBusy(false); }
    }
    function choose(id) { if (id === selected) return; setSelected(id); setTicket(null); setBody(''); setReplyId(null); setError(''); }
    async function changeStatus(status) {
        setBusy(true); setError('');
        try {
            const data = await api('/support/admin/' + selected, {method:'PATCH',body:{status}});
            setTicket(data); setRefresh(value => value + 1);
        } catch (err) { setError(err.message); } finally { setBusy(false); }
    }
    async function send(event) {
        event.preventDefault(); setBusy(true); setError('');
        const id = replyId || crypto.randomUUID();
        setReplyId(id);
        try {
            const data = await api('/support/admin/' + selected + '/reply', {method:'POST',body:{body:body.trim(),clientId:id}});
            setTicket(data); setBody(''); setReplyId(null);
        } catch (err) { setError(err.message); } finally { setBusy(false); }
    }
    if (denied) return <main className={styles.denied}><h1>Access restricted</h1><p>Only authorized Compose support administrators can enter this workspace.</p><Link to="/dashboard">Return to Compose</Link></main>;
    return <div className={styles.shell}>
        <aside className={styles.sidebar}><strong>Compose <span>Admin</span></strong><nav><span aria-current="page">Support inbox</span><Link to="/dashboard">Back to Compose</Link></nav><small>Internal workspace</small></aside>
        <main className={styles.main}>
            <header className={styles.header}><div><p>Administration / Support</p><h1>Support inbox</h1><p>Review reports, reply to members and manage resolutions.</p></div><button onClick={() => setRefresh(value => value + 1)}>Refresh</button></header>
            {error && <p role="alert" className={styles.error}>{error}</p>}
            <div className={styles.metrics}>{statuses.map(status => <button key={status} aria-pressed={filter === status} onClick={() => {setFilter(status);choose(null);}}><span>{labels[status]}</span><strong>{counts[status] || 0}</strong></button>)}</div>
            <div className={styles.workspace}>
                <section className={styles.inbox} aria-label="Reports">
                    <form className={styles.filters} onSubmit={event => {event.preventDefault();setSearch(query.trim());choose(null);}}><input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search subject" aria-label="Search subject"/><button>Search</button></form>
                    <label className={styles.filterLabel}>Status <select value={filter} onChange={event => {setFilter(event.target.value);choose(null);}}><option value="all">All reports</option>{statuses.map(status => <option key={status} value={status}>{labels[status]}</option>)}</select></label>
                    {rows === null ? <p className={styles.empty}>Loading reports…</p> : !rows.length ? <p className={styles.empty}>No matching reports.</p> : rows.map(row => <button type="button" disabled={busy} className={styles.ticket} aria-pressed={selected === row.id} key={row.id} onClick={() => choose(row.id)}><small>#{row.id} · {labels[row.kind] || row.kind}</small><strong>{row.title}</strong><span>{labels[row.status]} · {date(row.createdAt)}</span></button>)}
                    {next && <button disabled={busy} onClick={loadMore}>Load more</button>}
                </section>
                <section className={styles.detail} aria-label="Report details">
                    {ticket ? <><header className={styles.detailHeader}><div><small>#{ticket.id} · {labels[ticket.kind] || ticket.kind}</small><h2>{ticket.title}</h2><p>{ticket.reporter?.name} · {ticket.reporter?.email}</p></div><label>Status<select disabled={busy} value={ticket.status} onChange={event => changeStatus(event.target.value)}>{statuses.map(status => <option value={status} key={status}>{labels[status]}</option>)}</select></label></header>
                    <p className={styles.meta}>Submitted {date(ticket.createdAt)} · Notification {ticket.notificationStatus}</p>
                    <article className={styles.message}><small>Original report</small><p>{ticket.details}</p></article>
                    {ticket.activity.map(item => item.kind === 'status' ? <p className={styles.meta} key={item.id}>Status changed to {labels[item.body]} · {date(item.createdAt)} · Actor #{item.actorId || 'deleted'}</p> : <article className={styles.message} key={item.id}><small>{item.kind === 'admin_reply' ? 'Compose Support' : 'Member'} · {date(item.createdAt)}{item.emailStatus && ' · Email ' + item.emailStatus}</small><p>{item.body}</p></article>)}
                    <form className={styles.reply} onSubmit={send}><label htmlFor="admin-reply">Reply to member</label><textarea id="admin-reply" value={body} disabled={busy} maxLength={4000} onChange={event => {setBody(event.target.value);setReplyId(null);}} rows={5} placeholder="Write a helpful response…"/><p>Replies appear in Compose and are queued for email. Status is changed separately.</p><button disabled={busy || !body.trim()}>{busy ? 'Saving…' : 'Send reply'}</button></form></> : <p className={styles.empty}>{selected === null ? 'Select a report to view its conversation.' : 'Loading report…'}</p>}
                </section>
            </div>
        </main>
    </div>;
}
