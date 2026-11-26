import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { api } from '../../api';
import AccountNavigation from '../../features/account/AccountNavigation';
import { useAccount } from '../../features/account/AccountContext';
import { formatEventTime } from '../../features/events/eventTime';
import styles from '../../features/account/Account.module.css';
import local from './MoellimPage.module.css';

export default function MoellimPage() {
    const { settings } = useAccount();
    const [params] = useSearchParams();
    const [data, setData] = useState(null);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const [mode, setMode] = useState('credentials');
    const connectionForm = useRef(null);
    const lastOpenCheck = useRef(0);
    const [checking, setChecking] = useState(false);
    const [errorSource, setErrorSource] = useState('load');
    const [message, setMessage] = useState('');
    const [confirmDisconnect, setConfirmDisconnect] = useState(false);
    const refresh = useCallback(async (reportError = true) => {
        try { setData(await api('/moellim')); if (reportError) setError(''); }
        catch (err) { if (reportError) { setError(err.message); setErrorSource('load'); } }
    }, []);
    const checkOnOpen = useCallback(async () => {
        if (Date.now() - lastOpenCheck.current < 60000) return;
        lastOpenCheck.current = Date.now();
        setChecking(true);
        try { await api('/moellim/sync', { method: 'POST' }); await refresh(false); }
        catch (err) { setError(err.message); setErrorSource('load'); }
        finally { setChecking(false); }
    }, [refresh]);
    useEffect(() => {
        const initial = setTimeout(() => { refresh(); checkOnOpen(); }, 0);
        const visible = () => { if (!document.hidden) { refresh(false); checkOnOpen(); } };
        const timer = setInterval(() => { if (!document.hidden) refresh(false); }, 15000);
        document.addEventListener('visibilitychange', visible);
        return () => { clearTimeout(initial); clearInterval(timer); document.removeEventListener('visibilitychange', visible); };
    }, [refresh, checkOnOpen]);
    const selected = params.get('activity');
    const selectedPresent = data?.activities.some(item => String(item.id) === selected);
    useEffect(() => {
        if (selected && selectedPresent) document.getElementById(`moodle-activity-${selected}`)?.scrollIntoView({ block: 'center' });
    }, [selected, selectedPresent]);

    async function change(path, options, notice, operation = 'settings') {
        if (busy) return false;
        const previous = data;
        if (options.method === 'PATCH') setData(current => ({ ...current, ...options.body }));
        setBusy(true); setError(''); setMessage('');
        try { await api(path, options); await refresh(); setMessage(notice); return true; }
        catch (err) { setData(previous); setError(err.message); setErrorSource(operation); return false; }
        finally { setBusy(false); }
    }
    async function connect(event) {
        event.preventDefault();
        const form = event.currentTarget;
        const values = Object.fromEntries(new FormData(form));
        const body = mode === 'token' ? { token: values.token } : { username: values.username, password: values.password };
        if (await change('/moellim/connection', { method: 'POST', body }, 'Connected. Your first sync is queued.', 'connect')) form.reset();
    }
    async function more() {
        setBusy(true);
        try {
            const next = await api('/moellim?before=' + data.nextCursor);
            setData(current => ({ ...next, activities: [...current.activities, ...next.activities] }));
        } catch (err) { setError(err.message); }
        finally { setBusy(false); }
    }
    return <section className={styles.page}>
        <header className={styles.heading}><h1>Moellim</h1><p>Your courses and upcoming work from Riphah’s Moodle.</p></header>
        <AccountNavigation />
        {error && <div className={local.errorNotice} role="alert"><p>{error}</p>
            <button className={local.retryButton} type="button" disabled={busy} onClick={() => {
                if (errorSource === 'connect') connectionForm.current?.requestSubmit();
                else refresh();
            }}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 7v5h-5M4 17v-5h5M6.1 7a7 7 0 0 1 11.8-1L20 9M4 15l2.1 3A7 7 0 0 0 17.9 17" /></svg>
                {busy ? 'Trying…' : errorSource === 'connect' ? 'Retry connection' : 'Reload'}</button>
        </div>}
        {message && <p className={styles.status} role="status">{message}</p>}
        {!data ? <p role="status">Loading Moellim…</p> : <>
            <section className={styles.card}>
                <div><h2>{data.connected ? data.displayName : 'Connect your account'}</h2>
                    <p className={styles.hint}><a href={data.siteUrl} target="_blank" rel="noreferrer">moellim.riphah.edu.pk</a></p></div>
                {!data.connected ? <>
                    {!data.configured && <p className={styles.hint}>Account connections will be available once the server’s token encryption key is configured.</p>}
                    <div className={local.methods} role="group" aria-label="Connection method">
                        <button type="button" aria-pressed={mode === 'credentials'} onClick={() => { setMode('credentials'); setError(''); connectionForm.current?.reset(); }}>University Credentials</button>
                        <button type="button" aria-pressed={mode === 'token'} onClick={() => { setMode('token'); setError(''); connectionForm.current?.reset(); }}>API token</button>
                    </div>
                    <form ref={connectionForm} className={local.form} onSubmit={connect}>
                        {mode === 'token' ? <label className={styles.field}>Moodle API token<input name="token" type="password" autoComplete="off" required maxLength={256} disabled={busy} /></label>
                            : <><label className={styles.field}>Moodle username<input name="username" required maxLength={254} autoComplete="off" disabled={busy} /></label>
                                <label className={styles.field}>Moodle password<input name="password" type="password" required maxLength={1024} autoComplete="off" disabled={busy} /></label></>}
                        <p className={styles.hint}>{mode === 'token' ? 'Use a token authorized for the Moodle mobile web service. Your university must enable API access.' : 'Compose tries an API token first, then a university web session if the API service is disabled. The token or session is encrypted on the server; your password is never saved.'}</p>
                        <button className={styles.primary} disabled={busy || !data.configured}>{busy ? 'Connecting…' : 'Connect Moellim'}</button>
                    </form>
                </> : <>
                    {data.authMethod === 'web' && <p className={styles.hint}>Connected through Moellim’s web dashboard. This connection synchronizes your courses and pending work from the Moodle dashboard timeline, including overdue items. Due dates also appear in Compose’s Deadlines. Full announcements and course-content feeds still require authorized API access. If your university session expires, disconnect and reconnect here.</p>}
                    <p className={styles.hint}>Compose checks for updates when you open or return to this page if a sync is due. The background worker also checks every 5 minutes while synchronization and the server are running, including when Compose is closed. The first sync imports existing activities silently.</p>
                    <label className={styles.toggle}><span>Automatic synchronization</span><input type="checkbox" checked={data.enabled} disabled={busy}
                        onChange={event => change('/moellim/connection', { method: 'PATCH', body: { enabled: event.target.checked } }, 'Sync setting saved.')} /></label>
                    <label className={styles.toggle}><span>Notify me about new activities</span><input type="checkbox" checked={data.notify} disabled={busy}
                        onChange={event => change('/moellim/connection', { method: 'PATCH', body: { notify: event.target.checked } }, 'Notification setting saved.')} /></label>
                    <p className={styles.hint}>{checking ? 'Checking for updates…' : data.lastSyncAt ? `Last synchronized ${formatEventTime(data.lastSyncAt, settings?.timezone)}` : 'Waiting for the first synchronization.'}</p>
                    {data.error && <p role="alert" className={styles.error}>{data.error}</p>}
                    <div className={styles.actions}>
                        <button className={styles.primary} disabled={busy || !data.enabled} onClick={() => change('/moellim/connection', { method: 'PATCH', body: { syncNow: true } }, 'Synchronization queued. Activities refresh automatically.')}>Sync now</button>
                        <button className={styles.dangerOutline} disabled={busy} onClick={() => setConfirmDisconnect(true)}>Disconnect</button>
                    </div>
                    {confirmDisconnect && <div className={local.confirm}><p>Disconnect Moellim and remove its imported activities from Compose?</p>
                        <button className={styles.danger} disabled={busy} onClick={async () => { await change('/moellim/connection', { method: 'DELETE' }, 'Moellim disconnected.'); setConfirmDisconnect(false); }}>Disconnect account</button>
                        <button className={styles.quiet} disabled={busy} onClick={() => setConfirmDisconnect(false)}>Cancel</button></div>}
                </>}
                <p className={styles.hint}>For alerts while Compose is closed, enable device notifications in <Link to="/dashboard/settings">Settings</Link>.</p>
            </section>
            {data.connected && <section className={local.activities} aria-label="Your Moellim courses"><h2>Your courses <small>{data.courses?.length || 0}</small></h2>
                {!data.courses?.length && <p className={styles.hint}>Your enrolled courses will appear after synchronization.</p>}
                <div className={local.courseGrid}>{data.courses?.map(course => <a className={local.courseCard} key={course.id} href={course.url} target="_blank" rel="noreferrer">
                    <small>{course.course || 'Moellim course'}</small><h3>{course.title}</h3><span>Open course <span aria-hidden="true">↗</span></span>
                </a>)}</div>
            </section>}
            {data.connected && <section aria-label="Moellim activities" className={local.activities}>
                <h2>Course activity</h2>
                {!data.activities.length && <p className={styles.hint}>No synchronized activities yet. Choose Sync now to check Moellim for pending work.</p>}
                {data.activities.map(item => <article key={item.id} id={`moodle-activity-${item.id}`} className={styles.card} data-selected={String(item.id) === selected}>
                    <header><small>{item.kind} · {item.course}</small><h3>{item.title}</h3></header>
                    {item.description && <p>{item.description}</p>}
                    {item.dueAt && <time dateTime={item.dueAt}>Due {formatEventTime(item.dueAt, settings?.timezone)}</time>}
                    <a href={item.url} target="_blank" rel="noreferrer">Open in Moellim</a>
                </article>)}
                {data.nextCursor && <button className={styles.quiet} disabled={busy} onClick={more}>Earlier activities</button>}
            </section>}
        </>}
    </section>;
}
