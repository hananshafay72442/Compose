import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { api } from '../../api';
import { SkeletonBar } from '../../components/Skeleton';
import Switch from '../../components/Switch';
import UniversityIdentity, { PlatformLogo, UniversitySharing } from './UniversityIdentity';
import RoomGlyph from '../../features/rooms/avatars/RoomGlyph';
import { useAccount } from '../../features/account/AccountContext';
import { formatEventTime } from '../../features/events/eventTime';
import styles from '../../features/account/Account.module.css';
import local from './MoellimPage.module.css';

function ExternalArrow() {
    return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M7 17 17 7M7 7h10v10" /></svg>;
}

function courseIdentity(course) {
    const code = course.course?.match(/[A-Z]{2,5}\s?\d{3,4}/i)?.[0]?.replace(/\s/g, '').toUpperCase();
    return { code: code || 'Course', department: code?.match(/^[A-Z]+/)?.[0] || 'UNI' };
}

function CourseMark({ department }) {
    return <span className={local.courseMark} aria-hidden="true"><span className={local.markBack} /><span className={local.markFront}>{department}</span></span>;
}

function ActivityDate({ item, timezone }) {
    const value = item.dueAt || item.createdAt;
    if (!value) return <span className={local.activityDate}><RoomGlyph type="study" /></span>;
    const date = new Date(value);
    const options = timezone ? { timeZone: timezone } : {};
    return <span className={local.activityDate} aria-hidden="true"><small>{new Intl.DateTimeFormat('en', { month: 'short', ...options }).format(date)}</small><strong>{new Intl.DateTimeFormat('en', { day: '2-digit', ...options }).format(date)}</strong></span>;
}

function UniversityLoading() {
    return <div className={local.loading} role="status" aria-label="Loading university">
        <div aria-hidden="true">
            <div className={local.identity}>
                <SkeletonBar className={local.loadingMark} width={58} height={58} />
                <div className={`${local.identityText} ${local.loadingLines}`}>
                    <SkeletonBar width={88} height={9} />
                    <SkeletonBar width="min(270px, 90%)" height={22} />
                    <SkeletonBar width={125} height={9} />
                </div>
                <SkeletonBar className={local.loadingSync} width={88} height={36} />
            </div>
            <div className={local.learningGrid}>
                <div className={local.courseSection}>
                    <div className={local.sectionHeading}><h2>Your courses</h2></div>
                    <SkeletonBar className={local.loadingSearch} width="100%" height={44} />
                    <div className={local.courseGrid}>{[88, 72, 80].map(width => <div key={width} className={local.courseCard}>
                        <SkeletonBar width="100%" height={39} />
                        <div className={local.loadingLines}>
                            <SkeletonBar width={46} height={8} />
                            <SkeletonBar width={`${width}%`} height={13} />
                            <SkeletonBar width="60%" height={9} />
                        </div>
                    </div>)}</div>
                </div>
                <div className={local.activitySection}>
                    <div className={local.sectionHeading}><h2>Course activity</h2></div>
                    <div className={local.activityList}>{[75, 92].map(width => <div key={width} className={local.activityCard}>
                        <div className={local.loadingLines}>
                            <SkeletonBar width={54} height={8} />
                            <SkeletonBar width={`${width}%`} height={13} />
                            <SkeletonBar width={95} height={9} />
                        </div>
                        <div className={local.activityDate}><SkeletonBar width="75%" height={8} /><SkeletonBar width="90%" height={21} /></div>
                    </div>)}</div>
                </div>
            </div>
        </div>
    </div>;
}

export default function MoellimPage() {
    const { settings } = useAccount();
    const [params] = useSearchParams();
    const [data, setData] = useState(null);
    const [courseQuery, setCourseQuery] = useState('');
    const [allCourses, setAllCourses] = useState(false);
    const [error, setError] = useState('');
    const [loadError, setLoadError] = useState('');
    const [busy, setBusy] = useState(false);
    const [provider, setProvider] = useState('moellim');
    const [siteUrl, setSiteUrl] = useState('');
    const [mode, setMode] = useState('credentials');
    const connectionForm = useRef(null);
    const lastOpenCheck = useRef(0);
    const [checking, setChecking] = useState(false);
    const [errorSource, setErrorSource] = useState('load');
    const [message, setMessage] = useState('');
    const [confirmDisconnect, setConfirmDisconnect] = useState(false);
    const refresh = useCallback(async (reportError = true) => {
        try {
            setData(await api('/moellim'));
            setLoadError('');
            if (reportError) setError('');
        } catch (err) {
            if (reportError) setLoadError(err.message || 'Could not load your university account.');
        }
    }, []);
    const checkOnOpen = useCallback(async () => {
        if (Date.now() - lastOpenCheck.current < 60000) return;
        lastOpenCheck.current = Date.now();
        setChecking(true);
        try { await api('/moellim/sync', { method: 'POST' }); await refresh(false); }
        catch (err) { setError(err.message); setErrorSource('sync'); }
        finally { setChecking(false); }
    }, [refresh]);
    useEffect(() => {
        const initial = setTimeout(() => { refresh(); checkOnOpen(); }, 0);
        const visible = () => { if (!document.hidden) { refresh(false); checkOnOpen(); } };
        const timer = setInterval(() => { if (!document.hidden) refresh(false); }, 45000);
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
        const body = { provider, siteUrl: siteUrl || undefined, ...(provider !== 'moellim' || mode === 'token' ? { token: values.token } : { username: values.username, password: values.password }) };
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
    const courses = data?.courses?.filter(course => `${course.title} ${course.course}`.toLowerCase().includes(courseQuery.trim().toLowerCase())) || [];
    const courseRows = allCourses || courseQuery ? courses : courses.slice(0, 6);
    const brand = {moellim: 'Moellim', moodle: 'Moodle', canvas: 'Canvas'}[data?.connected ? data.provider || 'moellim' : provider];
    const accountName = data?.displayName && data.displayName !== data.username ? data.displayName : 'University account';
    const retryConnection = !loadError && errorSource === 'connect';
    function ripple(event) {
        const button = event.target.closest('button');
        if (!button || button.disabled || !event.currentTarget.contains(button)) return;
        const rect = button.getBoundingClientRect();
        const x = event.clientX - rect.left, y = event.clientY - rect.top;
        button.style.setProperty('--button-ripple-x', `${x}px`);
        button.style.setProperty('--button-ripple-y', `${y}px`);
        button.style.setProperty('--button-ripple-size', `${2 * Math.hypot(Math.max(x, rect.width - x), Math.max(y, rect.height - y))}px`);
    }
    return <section className={local.page} onPointerDown={ripple} onPointerOver={ripple}>
        <UniversityIdentity connected={data?.connected} />
        {(loadError || error) && <div className={local.errorNotice} role="alert"><p>{loadError || error}</p>
            <button className={local.retryButton} type="button" disabled={busy} onClick={() => {
                if (retryConnection) connectionForm.current?.requestSubmit();
                else { setLoadError(''); refresh(); }
            }}>{busy ? 'Trying…' : retryConnection ? 'Retry connection' : 'Reload'}</button>
        </div>}
        {message && <p className={local.notice} role="status">{message}</p>}
        {!data ? !loadError && <UniversityLoading /> : !data.connected ? <>
            <div className={local.platformPicker} role="group" aria-label="University platform">{['moellim','moodle','canvas'].map(key => <button type="button" key={key} aria-pressed={provider === key} onClick={() => {setProvider(key);setSiteUrl('');setMode(key === 'moellim' ? 'credentials' : 'token');setError('');connectionForm.current?.reset();}}><PlatformLogo platform={key} /><strong>{{moellim:'Moellim',moodle:'Moodle',canvas:'Canvas'}[key]}</strong><small>{key === 'moellim' ? 'Riphah University' : 'API token'}</small></button>)}</div>
            <div className={local.connectLayout}>
                <section className={local.welcomePanel}><span className={local.universityMark}><RoomGlyph type="university" /></span><h2>A clearer picture of your course work.</h2><p>Connect your university account to bring courses and due dates into Compose.</p>
                    <ul><li><RoomGlyph type="study" /><span><strong>Your courses</strong><small>Open the right class in one step.</small></span></li><li><RoomGlyph type="project" /><span><strong>Assignments & quizzes</strong><small>Keep course work and due dates in view.</small></span></li><li><RoomGlyph type="compass" /><span><strong>Due dates together</strong><small>University work also appears in Deadlines.</small></span></li></ul>
                </section>
                <section className={local.connectForm} aria-labelledby="connect-title"><h2 id="connect-title">Connect {brand}</h2><p>{provider === 'moellim' ? 'Sign in with your university account.' : 'Use a token issued by your university platform.'}</p>
                    {provider === 'moellim' && <div className={local.methods} role="group" aria-label="Connection method">
                        <button type="button" aria-pressed={mode === 'credentials'} onClick={() => { setMode('credentials'); setError(''); connectionForm.current?.reset(); }}>University Credentials</button>
                        <button type="button" aria-pressed={mode === 'token'} onClick={() => { setMode('token'); setError(''); connectionForm.current?.reset(); }}>API token</button>
                    </div>}
                    <form ref={connectionForm} className={local.form} onSubmit={connect}>
                        {provider !== 'moellim' && <label className={styles.field}>University server<select value={siteUrl || data.platforms?.find(site => site.provider === provider)?.url || ''} onChange={event => setSiteUrl(event.target.value)}>{data.platforms?.filter(site => site.provider === provider).map(site => <option key={site.url} value={site.url}>{site.name} · {new URL(site.url).hostname}</option>)}</select><small className={local.safeNote}>Only approved servers are listed. Ask the Compose administrator to add your university if it is missing.</small></label>}
                        {provider !== 'moellim' || mode === 'token' ? <label className={styles.field}>{brand} API token<input name="token" type="password" autoComplete="off" required maxLength={256} disabled={busy} /></label>
                            : <><label className={styles.field}>SAP ID / username<input name="username" required maxLength={254} autoComplete="username" disabled={busy} placeholder="e.g. 72442" /></label><label className={styles.field}>Moodle password<input name="password" type="password" required maxLength={1024} autoComplete="current-password" disabled={busy} /></label></>}
                        <button className={styles.primary} disabled={busy || !data.configured}>{busy ? 'Connecting…' : `Connect ${brand}`}</button>
                        <small className={local.safeNote}>Your password is used for sign-in and never saved. Connection tokens and sessions are encrypted.</small>
                        {!data.configured && <p className={local.notice}>Connections are not configured on this server yet.</p>}
                    </form>
                </section>
            </div>
            <details className={local.syncSettings}><summary>Connection details</summary><p>{provider === 'moellim' ? 'University Credentials tries API authentication first, then a Moellim web session if token issuance is disabled. CAPTCHA or additional sign-in steps may require signing in on Moellim directly.' : provider === 'canvas' ? 'Canvas imports courses, published assignments and quiz due dates through an authorized personal access token. Your institution must permit token access.' : 'Moodle requires an authorized REST token with permission to read your courses, activities, announcements and calendar. Your institution must enable these services.'}</p><a href={siteUrl || data.platforms?.find(site => site.provider === provider)?.url || data.siteUrl} target="_blank" rel="noreferrer">Visit {brand}</a></details>
        </> : <>
            <header className={local.identity}>
                <span className={local.identityMark}><PlatformLogo platform={data.provider || 'moellim'} /></span><div className={local.identityText}><span className={local.connectedLabel}>{brand} · Connected</span><h1>{accountName}</h1><p>{data.username ? `SAP ID / username · ${data.username}` : 'University account · Username not available yet'}</p></div>
                <div className={local.syncAction}><button className={styles.primary} disabled={busy || checking || !data.enabled} onClick={() => change('/moellim/connection', { method: 'PATCH', body: { syncNow: true } }, 'Synchronization queued. Activities refresh automatically.')}>{checking ? 'Checking…' : busy ? 'Please wait…' : 'Sync now'}</button><small>{data.lastSyncAt ? `Updated ${formatEventTime(data.lastSyncAt, settings?.timezone)}` : 'First sync pending'}</small></div>
            </header>
            {data.error && <p role="alert" className={local.errorNotice}>{data.error}</p>}
            <div className={local.learningGrid}>
                <section className={local.courseSection} aria-label="Your university courses"><header className={local.sectionHeading}><div><h2>Your courses <span>{data.courses?.length || 0}</span></h2></div></header>
                    <label data-search-field className={local.courseSearch}><RoomGlyph type="study" /><input type="search" aria-label="Find a course" placeholder="Find a course…" value={courseQuery} onChange={event => setCourseQuery(event.target.value)} /></label>
                    {!courses.length && <p className={local.empty}>{courseQuery ? 'No matching courses. Try a different name or code.' : 'Courses will appear after your first synchronization.'}</p>}
                    <div className={local.courseGrid}>{courseRows.map(course => {
                        const identity = courseIdentity(course);
                        return <a className={local.courseCard} key={course.id} href={course.url} target="_blank" rel="noreferrer">
                            <CourseMark department={identity.department} />
                            <div className={local.courseBody}><small className={local.courseCode}>{identity.code}</small><h3>{course.title}</h3><span className={local.courseReference}>{course.course || 'University course'}</span></div>
                            <span className={local.courseLaunch} aria-hidden="true"><ExternalArrow /></span>
                        </a>;
                    })}</div>
                    {!courseQuery && courses.length > 6 && <button className={local.moreButton} onClick={() => setAllCourses(value => !value)}>{allCourses ? 'Show fewer courses' : `Show all ${courses.length} courses`}</button>}
                </section>
                <section aria-label="University activities" className={local.activitySection}><header className={local.sectionHeading}><div><h2>Course activity <span>{data.activities.length}</span></h2></div><Link to="/dashboard/deadlines">Deadlines <ExternalArrow /></Link></header>
                    {!data.activities.length && <div className={local.empty}><RoomGlyph type="project" /><strong>No activity to show yet</strong><p>Your synchronized course work will appear here.</p></div>}
                    <div className={local.activityList}>{data.activities.map(item => <article key={item.id} id={`moodle-activity-${item.id}`} className={local.activityCard} data-selected={String(item.id) === selected}>
                        <div className={local.activityContent}>
                        <div className={local.activityMeta}><span>{item.kind}</span><small>{item.course}</small></div><h3><a href={item.url} target="_blank" rel="noreferrer">{item.title}</a></h3>
                        <time dateTime={item.dueAt || item.createdAt}>{item.dueAt ? 'Due ' : 'Added '}{formatEventTime(item.dueAt || item.createdAt, settings?.timezone)}</time>
                        {item.description && <details><summary>View details</summary><p>{item.description}</p></details>}
                        <a className={local.activityLink} href={item.url} target="_blank" rel="noreferrer">Open in {brand} <ExternalArrow /></a></div><ActivityDate item={item} timezone={settings?.timezone} />
                    </article>)}</div>
                    {data.nextCursor && <button className={local.moreButton} disabled={busy} onClick={more}>Earlier activities</button>}
                </section>
            </div>
            <UniversitySharing />
            <details className={local.syncSettings}><summary>Sync settings & connection details</summary>
                <div className={local.settingsBody}>
                    <label className={styles.toggle}><span>Automatic synchronization</span><Switch checked={data.enabled} disabled={busy} onChange={event => change('/moellim/connection', { method: 'PATCH', body: { enabled: event.target.checked } }, 'Sync setting saved.')} /></label>
                    <label className={styles.toggle}><span>Notify me about new activities</span><Switch checked={data.notify} disabled={busy} onChange={event => change('/moellim/connection', { method: 'PATCH', body: { notify: event.target.checked } }, 'Notification setting saved.')} /></label>
                    <p>Compose checks for due updates on page open and every five minutes while the server and synchronization are running. Existing work is imported silently on the first sync.</p>
                    {data.authMethod === 'web' && <p>Web connections import courses and pending work from Moodle’s dashboard timeline, including overdue items. Full announcements and course-content feeds require authorized API access. If your session expires, reconnect here.</p>}
                    <p>For alerts while Compose is closed, enable device notifications in <Link to="/dashboard/settings">Settings</Link>.</p>
                    <a href={data.siteUrl} target="_blank" rel="noreferrer">Visit {brand}</a>
                    <button className={styles.dangerOutline} disabled={busy} onClick={() => setConfirmDisconnect(true)}>Disconnect account</button>
                    {confirmDisconnect && <div className={local.confirm} role="group" aria-label="Confirm disconnection"><p>Disconnect {brand} and remove its personal imported activities? Shared room deadlines remain, but stop updating.</p><button className={styles.danger} disabled={busy} onClick={async () => { await change('/moellim/connection', { method: 'DELETE' }, 'University account disconnected.'); setConfirmDisconnect(false); }}>Disconnect</button><button className={styles.quiet} disabled={busy} onClick={() => setConfirmDisconnect(false)}>Cancel</button></div>}
                </div>
            </details>
        </>}
    </section>;
}
