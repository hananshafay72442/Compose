import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import AdminSidebar from './AdminSidebar';
import { AdminButton, AdminIcon } from './AdminControls';
import { api } from '../../api';
import styles from './SupportAdminPage.module.css';

const statuses = ['pending', 'closed', 'resolved'];
const labels = { pending:'Pending', resolved:'Resolved', closed:'Closed', open:'Pending', feedback:'Feedback', problem:'Problem', suggestion:'Suggestion', access:'Accessibility', privacy:'Privacy', security:'Security' };
const fullDate = value => new Date(value).toLocaleString(undefined, { day:'numeric', month:'short', year:'numeric', hour:'numeric', minute:'2-digit' });
function shortDate(value) {
    const day = new Date(value);
    return day.toLocaleString(undefined, day.toDateString() === new Date().toDateString() ? {hour:'numeric', minute:'2-digit'} : {day:'numeric', month:'short'});
}
function Badge({ status }) { return <span className={styles.badge} data-status={status}>{labels[status] || status}</span>; }
function Empty({ title, children, loading = false }) {
    return <div className={styles.empty} role={loading ? 'status' : undefined}><span className={styles.emptyIcon}><AdminIcon name={loading ? 'clock' : 'inbox'} size={28}/></span><h2>{title}</h2>{children && <p>{children}</p>}</div>;
}

export default function SupportAdminPage() {
    const [filter, setFilter] = useState('all');
    const [query, setQuery] = useState('');
    const [search, setSearch] = useState('');
    const [list, setList] = useState(null);
    const [listError, setListError] = useState(null);
    const [selected, setSelected] = useState(null);
    const [detail, setDetail] = useState(null);
    const [detailError, setDetailError] = useState(null);
    const [denied, setDenied] = useState(false);
    const [refresh, setRefresh] = useState(0);
    const [busy, setBusy] = useState(null);
    const [moreBusy, setMoreBusy] = useState(false);
    const [actionError, setActionError] = useState('');
    const [notice, setNotice] = useState('');
    const [drafts, setDrafts] = useState({});
    const action = useRef(false);
    const detailHeading = useRef(null);
    const selectedRow = useRef(null);
    const markSeenOnOpen = useRef(null);
    const scope = JSON.stringify([filter, search]);
    const listKey = `${scope}:${refresh}`;
    const detailKey = `${selected}:${refresh}`;
    const rows = list?.scope === scope ? list.tickets : null;
    const counts = list?.counts || {};
    const ticket = detail?.id === selected ? detail.ticket : null;
    const listLoading = list?.key !== listKey && listError?.key !== listKey;
    const currentListError = listError?.key === listKey ? listError.message : '';
    const currentDetailError = detailError?.key === detailKey ? detailError.message : '';
    const draft = drafts[selected] || { body:'', clientId:null };
    const total = statuses.reduce((sum, status) => sum + (counts[status] || 0), 0);

    useEffect(() => { const previous = document.title; document.title = 'Feedback administration · Compose'; return () => { document.title = previous; }; }, []);
    useEffect(() => {
        const controller = new AbortController();
        const params = new URLSearchParams({status:filter, q:search});
        api('/support/admin?' + params, {signal:controller.signal}).then(data => {
            if (controller.signal.aborted) return;
            setList({...data, key:listKey, scope}); setDenied(false);
        }).catch(err => {
            if (controller.signal.aborted) return;
            setListError({key:listKey, message:err.message});
            if (err.status === 403 || err.status === 401) {setDenied(true); setList(null); setDetail(null);}
        });
        return () => controller.abort();
    }, [filter, search, refresh, listKey, scope]);
    useEffect(() => {
        if (selected === null) return;
        const controller = new AbortController();
        api('/support/admin/' + selected, {signal:controller.signal}).then(async data => {
            if (controller.signal.aborted) return;
            if (data.status === 'pending' && markSeenOnOpen.current === selected) {
                markSeenOnOpen.current = null;
                try {
                    const seen = await api('/support/admin/' + selected, {method:'PATCH', body:{status:'closed'}, signal:controller.signal});
                    if (!controller.signal.aborted) {
                        setDetail({id:selected, key:detailKey, ticket:seen});
                        setRefresh(value => value + 1);
                    }
                } catch (err) {
                    if (!controller.signal.aborted) {
                        setDetail({id:selected, key:detailKey, ticket:data});
                        setActionError(err.message);
                    }
                }
            } else {
                if (markSeenOnOpen.current === selected) markSeenOnOpen.current = null;
                setDetail({id:selected, key:detailKey, ticket:data});
            }
        }).catch(err => {
            if (controller.signal.aborted) return;
            setDetailError({key:detailKey, message:err.message});
            if (err.status === 401 || err.status === 403) {setDenied(true); setList(null); setDetail(null);}
        });
        return () => controller.abort();
    }, [selected, refresh, detailKey]);
    useEffect(() => {
        if (selected !== null && matchMedia('(max-width: 960px)').matches) {
            detailHeading.current?.focus({preventScroll:true});
            detailHeading.current?.closest('section')?.scrollIntoView({block:'start', behavior:'instant'});
        }
    }, [selected, ticket?.id]);

    function choose(id, event) {
        if (action.current || id === selected) return;
        if (event) selectedRow.current = event.currentTarget;
        markSeenOnOpen.current = id;
        setSelected(id); setActionError(''); setNotice('');
    }
    function back() {
        if (action.current) return;
        setSelected(null); setActionError(''); setNotice('');
        requestAnimationFrame(() => {selectedRow.current?.focus({preventScroll:true});selectedRow.current?.scrollIntoView({block:'nearest', behavior:'instant'});});
    }
    function filterBy(status) { if (action.current) return; setFilter(status); setSelected(null); setActionError(''); setNotice(''); }
    function updateDraft(value) { setDrafts(previous => ({...previous, [selected]:{body:value, clientId:null}})); setActionError(''); setNotice(''); }
    async function loadMore() {
        if (moreBusy || list?.key !== listKey || !list.next) return;
        setMoreBusy(true);
        try {
            const params = new URLSearchParams({status:filter, q:search, before:String(list.next)});
            const data = await api('/support/admin?' + params);
            setList(previous => previous?.key === listKey ? {...previous, next:data.next, tickets:[...previous.tickets, ...data.tickets.filter(row => !previous.tickets.some(old => old.id === row.id))]} : previous);
            setListError(previous => previous?.key === listKey ? null : previous);
        } catch (err) { setListError({key:listKey, message:err.message}); }
        finally { setMoreBusy(false); }
    }
    async function changeStatus(status) {
        if (action.current || !ticket || status === ticket.status) return;
        action.current = true; setBusy('status'); setActionError(''); setNotice('');
        try {
            const data = await api('/support/admin/' + selected, {method:'PATCH',body:{status}});
            setDetail({id:selected, key:detailKey, ticket:data}); setRefresh(value => value + 1);
            setNotice(`Status updated to ${labels[status]}.`);
        } catch (err) { setActionError(err.message); }
        finally { action.current = false; setBusy(null); }
    }
    async function send(event) {
        event.preventDefault();
        if (action.current || !ticket || !draft.body.trim()) return;
        action.current = true; setBusy('reply'); setActionError(''); setNotice('');
        const id = draft.clientId || crypto.randomUUID();
        setDrafts(previous => ({...previous, [selected]:{body:draft.body, clientId:id}}));
        try {
            const data = await api('/support/admin/' + selected + '/reply', {method:'POST',body:{body:draft.body.trim(), clientId:id}});
            setDetail({id:selected, key:detailKey, ticket:data});
            setDrafts(previous => ({...previous, [selected]:{body:'', clientId:null}}));
            setRefresh(value => value + 1);
            setNotice('Reply sent. This submission is now resolved.');
        } catch (err) { setActionError(err.message); }
        finally { action.current = false; setBusy(null); }
    }
    if (denied) return <main className={styles.denied}><AdminIcon name="shield" size={36}/><h1>Access restricted</h1><p>Only authorized Compose support administrators can enter this workspace.</p><Link to="/dashboard">Return to Compose</Link></main>;
    return <div className={styles.shell}>
        <a className={styles.skip} href="#admin-main">Skip to inbox</a>
        <AdminSidebar/>
        <main id="admin-main" tabIndex={-1} className={styles.main} data-reading={selected !== null}>
            <header className={styles.header}><div><h1>Feedback inbox</h1><p>Read member feedback, reply and keep track of resolutions.</p></div><AdminButton className={styles.secondary} aria-label="Refresh inbox" disabled={Boolean(busy) || listLoading} onClick={() => setRefresh(value => value + 1)}><AdminIcon name="refresh"/><span>{listLoading && list ? 'Refreshing…' : 'Refresh'}</span></AdminButton></header>
            <div className={styles.metrics} role="group" aria-label="Filter submissions by status">
                {['all', ...statuses].map(status => <AdminButton key={status} className={styles.metric} disabled={Boolean(busy)} aria-pressed={filter === status} onClick={() => filterBy(status)}><span className={styles.metricLabel}>{status === 'all' ? 'All submissions' : labels[status]}</span><strong>{list ? status === 'all' ? total : counts[status] || 0 : '—'}</strong><span className={styles.metricMark} data-status={status} aria-hidden="true"><AdminIcon name={status === 'all' ? 'inbox' : status === 'resolved' ? 'check' : status === 'closed' ? 'close' : 'clock'}/></span></AdminButton>)}
            </div>
            <div className={styles.workspace} data-selected={selected !== null}>
                <section className={styles.inbox} aria-label="Submissions" aria-busy={listLoading}>
                    <header className={styles.inboxHeader}><div><h2>{filter === 'all' ? 'All submissions' : labels[filter] + ' submissions'}</h2><span>{rows ? `${rows.length}${list.next ? '+' : ''}` : '…'}</span></div>
                        <form className={styles.filters} role="search" onSubmit={event => {event.preventDefault(); if (!action.current) {setSearch(query.trim());setSelected(null);setNotice('');setActionError('');}}}>
                            <label data-search-field className={styles.search}><AdminIcon name="search"/><input type="search" maxLength={120} disabled={Boolean(busy)} value={query} onChange={event => setQuery(event.target.value)} placeholder="Search by title…" aria-label="Search submissions by title"/></label><AdminButton className={styles.searchAction} type="submit" disabled={Boolean(busy)} aria-label="Search submissions"><AdminIcon name="arrow"/></AdminButton>
                        </form>
                        {search && <div className={styles.searchSummary}><span>Results for “{search}”</span><AdminButton className={styles.clearSearch} disabled={Boolean(busy)} aria-label="Clear search" onClick={() => {setQuery('');setSearch('');setSelected(null);}}><AdminIcon name="close" size={14}/></AdminButton></div>}
                    </header>
                    {currentListError && <div className={styles.listError} role="alert"><p>{currentListError}</p><AdminButton className={styles.textButton} onClick={() => setRefresh(value => value + 1)}>Try again</AdminButton></div>}
                    <div className={styles.ticketList}>
                        {!rows ? !currentListError && <Empty title="Loading submissions…" loading/> : !rows.length ? <Empty title="Nothing here yet">{search ? 'Try a different title or clear your search.' : 'Submissions with this status will appear here.'}</Empty> : rows.map(row => <AdminButton disabled={Boolean(busy)} className={styles.ticket} aria-pressed={selected === row.id} key={row.id} onClick={event => choose(row.id, event)}><span className={styles.ticketType}><span>#{row.id} <span aria-hidden="true">·</span> {labels[row.kind] || row.kind}</span><AdminIcon name="arrow" size={16}/></span><strong>{row.title}</strong><p className={styles.ticketPreview}>{row.preview || 'No message preview available.'}</p><span className={styles.ticketMeta}><Badge status={row.status}/><time dateTime={row.createdAt} title={fullDate(row.createdAt)}>{shortDate(row.createdAt)}</time></span>{drafts[row.id]?.body.trim() && <span className={styles.draftLabel}>Unsent reply</span>}</AdminButton>)}
                    </div>
                    {list?.next && rows && <div className={styles.listFooter}><AdminButton className={styles.secondary} disabled={moreBusy || listLoading} onClick={loadMore}>{moreBusy ? 'Loading…' : 'Load more submissions'}</AdminButton></div>}
                </section>
                <section className={styles.conversation} aria-label="Submission details">
                    {selected !== null && <AdminButton className={styles.mobileBack} disabled={Boolean(busy)} onClick={back}><AdminIcon name="back"/><span>Back to inbox</span></AdminButton>}
                    {ticket ? <>
                        <header className={styles.detailHeader}><div className={styles.detailTitle}><div className={styles.reference}><span>#{ticket.id} · {labels[ticket.kind] || ticket.kind}</span><Badge status={ticket.status}/></div><h2 ref={detailHeading} tabIndex={-1}>{ticket.title}</h2></div><div className={styles.statusControl}><label htmlFor="submission-status">Status</label><select id="submission-status" disabled={Boolean(busy)} value={ticket.status} onChange={event => changeStatus(event.target.value)}>{statuses.map(status => <option value={status} key={status}>{labels[status]}</option>)}</select></div>
                            <div className={styles.reporter}><span className={styles.reporterAvatar} aria-hidden="true">{(ticket.reporter?.name || 'Deleted account').trim().split(/\s+/).slice(0,2).map(word => Array.from(word)[0]).join('')}</span><div><strong>{ticket.reporter?.name || 'Deleted account'}</strong>{ticket.reporter?.email && <a href={'mailto:' + ticket.reporter.email}>{ticket.reporter.email}</a>}</div></div>
                            <div className={styles.metadata}><span><AdminIcon name="clock" size={14}/><time dateTime={ticket.createdAt}>{fullDate(ticket.createdAt)}</time></span><span title="Delivery of the original submission to the support team"><AdminIcon name="mail" size={14}/>Team email: {ticket.notificationStatus === 'sent' ? 'Sent' : ticket.notificationStatus === 'queued' ? 'Queued' : 'Not sent'}</span></div>
                        </header>
                        {(actionError || currentDetailError) && <p className={styles.actionError} role="alert">{actionError || currentDetailError}</p>}
                        {notice && <p className={styles.notice} role="status"><AdminIcon name="check" size={15}/>{notice}</p>}
                        <div className={styles.timeline} role="region" aria-label="Conversation history" tabIndex={0}>
                            <article className={styles.message}><div className={styles.messageHeading}><strong>Original submission</strong><time dateTime={ticket.createdAt}>{shortDate(ticket.createdAt)}</time></div><p>{ticket.details}</p></article>
                            {ticket.activity.map(item => item.kind === 'status' ? <div className={styles.statusEvent} key={item.id}><AdminIcon name="check" size={14}/><span>Status changed to <strong>{labels[item.body] || item.body}</strong><time dateTime={item.createdAt}>{fullDate(item.createdAt)}</time></span></div> : <article className={styles.message} data-support={item.kind === 'admin_reply'} key={item.id}><div className={styles.messageHeading}><strong>{item.kind === 'admin_reply' ? 'Compose Support' : ticket.reporter?.name || 'Member'}</strong><time dateTime={item.createdAt}>{fullDate(item.createdAt)}</time></div><p>{item.body}</p>{item.emailStatus && <span className={styles.delivery} data-failed={item.emailStatus === 'failed'}><AdminIcon name={item.emailStatus === 'sent' ? 'check' : 'mail'} size={13}/>Email {item.emailStatus}</span>}</article>)}
                        </div>
                        <form className={styles.reply} onSubmit={send}><div className={styles.replyHeading}><label htmlFor="admin-reply"><AdminIcon name="reply" size={16}/>Reply to member</label><span>{draft.body.length.toLocaleString()} / 4,000</span></div><textarea id="admin-reply" value={draft.body} disabled={Boolean(busy)} maxLength={4000} onChange={event => updateDraft(event.target.value)} onKeyDown={event => {if (event.key === 'Enter' && (event.ctrlKey || event.metaKey) && !event.nativeEvent.isComposing) {event.preventDefault();event.currentTarget.form.requestSubmit();}}} rows={3} placeholder="Write a helpful response…"/><div className={styles.replyFooter}><p>Visible to the member in Compose and queued for email.</p><AdminButton className={styles.primary} type="submit" disabled={Boolean(busy) || !draft.body.trim()} title="Ctrl or ⌘ + Enter to send">{busy === 'reply' ? 'Sending…' : 'Send reply'}<AdminIcon name="arrow" size={16}/></AdminButton></div></form>
                    </> : currentDetailError ? <Empty title="Couldn’t load this submission"><span>{currentDetailError}</span><AdminButton className={styles.textButton} onClick={() => setRefresh(value => value + 1)}>Try again</AdminButton></Empty> : <Empty title={selected === null ? 'A conversation starts here' : 'Loading submission…'} loading={selected !== null}>{selected === null ? 'Choose a submission to read the feedback, follow its history or reply to the member.' : undefined}</Empty>}
                </section>
            </div>
        </main>
    </div>;
}
