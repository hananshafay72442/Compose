import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { api } from '../../api';
import { SkeletonBar } from '../../components/Skeleton';
import Switch from '../../components/Switch';
import UniversityIdentity, { PlatformLogo, UniversitySharing } from './UniversityIdentity';
import UniversityLogo from './UniversityLogo';
import UniversityLink from './UniversityLink';
import RoomGlyph from '../../features/rooms/avatars/RoomGlyph';
import { RoomIcon } from '../../features/rooms/RoomIdentity';
import DeadlinesPanel from '../../features/deadlines/DeadlinesPanel';
import { useAccount } from '../../features/account/AccountContext';
import { formatEventTime } from '../../features/events/eventTime';
import styles from '../../features/account/Account.module.css';
import local from './MoellimPage.module.css';

const UniversityConnect = lazy(() => import('./UniversityConnect'));

function ExternalArrow() {
    return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M7 17 17 7M7 7h10v10" /></svg>;
}

function courseIdentity(course) {
    const code = course.course?.match(/[A-Z]{2,5}\s?\d{3,4}/i)?.[0]?.replace(/\s/g, '').toUpperCase();
    return { code: code || 'Course', department: code?.match(/^[A-Z]+/)?.[0] || 'UNI' };
}

function UniversityLoading() {
    return <div className={local.loading} role="status" aria-label="Loading university">
        <div aria-hidden="true">
            <div className={local.identity}>
                <div className={local.identityBrand}>
                    <SkeletonBar className={local.loadingMark} width="var(--university-logo-size)" height="var(--university-logo-size)" />
                    <div className={`${local.identityText} ${local.loadingLines}`}>
                        <SkeletonBar width={110} height={9} />
                        <SkeletonBar width={160} height={26} />
                        <SkeletonBar width={125} height={9} />
                    </div>
                </div>
            </div>
            <div className={local.sectionHeading}><h2>Course activity</h2></div>
            <div className={local.activityList}>{[85, 70, 92].map(width => <div key={width} className={local.loadingDeadline}>
                <SkeletonBar width={18} height={18} />
                <div className={local.loadingLines}><SkeletonBar width={`${width}%`} height={14} /><SkeletonBar width="55%" height={10} /></div>
            </div>)}</div>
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
    const lastOpenCheck = useRef(0);
    const [checking, setChecking] = useState(false);
    const [message, setMessage] = useState('');
    const [confirmDisconnect, setConfirmDisconnect] = useState(false);
    const refresh = useCallback(async (reportError = true) => {
        try {
            setData(await api('/moellim'));
            window.dispatchEvent(new Event('compose:deadlines-changed'));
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
        catch (err) { setError(err.message); }
        finally { setChecking(false); }
    }, [refresh]);
    useEffect(() => {
        const initial = setTimeout(() => refresh(), 0);
        return () => clearTimeout(initial);
    }, [refresh]);
    useEffect(() => {
        if (!data?.connected || !data.enabled) return;
        const initial = setTimeout(checkOnOpen, 0);
        const visible = () => { if (!document.hidden) { refresh(false); checkOnOpen(); } };
        const timer = setInterval(() => { if (!document.hidden) refresh(false); }, 45000);
        document.addEventListener('visibilitychange', visible);
        return () => { clearTimeout(initial); clearInterval(timer); document.removeEventListener('visibilitychange', visible); };
    }, [data?.connected, data?.enabled, refresh, checkOnOpen]);
    const selected = params.get('activity');
    const selectedPresent = data?.activities.some(item => String(item.id) === selected);
    useEffect(() => {
        if (selected && selectedPresent) document.getElementById(`moodle-activity-${selected}`)?.scrollIntoView({ block: 'center' });
    }, [selected, selectedPresent]);

    async function change(path, options, notice) {
        if (busy) return false;
        const previous = data;
        if (options.method === 'PATCH') setData(current => ({ ...current, ...options.body }));
        setBusy(true); setError(''); setMessage('');
        try { await api(path, options); await refresh(); setMessage(notice); return true; }
        catch (err) { setData(previous); setError(err.message); return false; }
        finally { setBusy(false); }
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
    const brand = data?.institution?.name || {moellim: 'Moellim', moodle: 'Moodle', canvas: 'Canvas', calendar: 'University calendar'}[data?.provider || 'moellim'];
    const calendarConnection = data?.authMethod === 'calendar';
    const accountName = data?.displayName && data.displayName !== data.username ? data.displayName : 'University account';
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
        {data && !data.connected && <UniversityIdentity />}
        {(loadError || error) && <div className={local.errorNotice} role="alert"><p>{loadError || error}</p>
            <button className={local.retryButton} type="button" disabled={busy} onClick={() => {
                setLoadError(''); refresh();
            }}>{busy ? 'Trying…' : 'Reload'}</button>
        </div>}
        {message && <p className={local.notice} role="status">{message}</p>}
        {!data ? !loadError && <UniversityLoading /> : !data.connected ? <>
            <Suspense fallback={<p role="status" className={local.notice}>Loading university directory…</p>}>
            <UniversityConnect configured={data.configured} busy={busy}
                onConnect={body => change('/moellim/connection', { method: 'POST', body },
                    body.method === 'calendar' ? 'Calendar connected. Your dates are ready.' : 'University connected. Your first sync is queued.')} />
            </Suspense>
        </> : <>
            <header className={local.identity}>
                <div className={local.identityBrand}>
                    {data.institution ? <UniversityLogo institution={data.institution} large /> :
                        <span className={local.identityMark}><PlatformLogo platform={data.provider || 'moellim'} /></span>}
                    <div className={local.identityText}>
                        <span className={local.connectedLabel}>Connected</span>
                        <h1>{brand}</h1>
                        <p>{accountName}</p>
                    </div>
                </div>
                <div className={local.syncAction}>
                    <button type="button" className={`${styles.primary} ${local.syncButton}`} disabled={busy || checking || !data.enabled}
                        onClick={() => change('/moellim/connection', { method: 'PATCH', body: { syncNow: true } }, 'Synchronization queued. Activities refresh automatically.')}>
                        <RoomIcon name="refresh" size={17} /> {checking ? 'Checking…' : busy ? 'Syncing…' : 'Sync now'}
                    </button>
                    <small>{data.lastSyncAt ? `Updated ${formatEventTime(data.lastSyncAt, settings?.timezone)}` : 'First sync pending'}</small>
                </div>
            </header>
            {data.error && <p role="alert" className={local.errorNotice}>{data.error}</p>}
            <p className={local.connectionCapability}>
                {calendarConnection ? 'Calendar dates update automatically. Mark completed work in Compose. Calendar groups reflect the events included in your feed.'
                    : data.capabilities?.deadlines === false ? 'This connection currently exposes courses only. A permitted calendar export can provide due dates. Disconnect this account before changing connection methods.'
                    : data.capabilities?.submissionSync ? 'Confirmed Moodle submissions are marked done automatically. Submission checks run in batches with your university sync.'
                        : 'This connection can import the data your university permits. Submission status is unavailable with its current permissions, so mark completed work in Compose.'}
            </p>
            <div className={local.learningGrid}>
                <DeadlinesPanel university embedded />
                <details className={local.updatesSection} open={Boolean(selected && data.activities.some(item => !item.dueAt && String(item.id) === selected)) || undefined}>
                    <summary>Course updates <span>{data.activities.filter(item => !item.dueAt).length}</span></summary>
                    <p className={local.updatesNote}>Announcements and activities without a due date.</p>
                    {!data.activities.some(item => !item.dueAt) && <p className={local.empty}>No other course updates in this page of activity.</p>}
                    <div className={local.activityList}>{data.activities.filter(item => !item.dueAt).map(item => <article key={item.id} id={`moodle-activity-${item.id}`} className={local.updateCard} data-selected={String(item.id) === selected}>
                        <div className={local.activityMeta}><span>{item.kind}</span><small>{item.course}</small></div>
                        <h3><a href={item.url} target="_blank" rel="noreferrer">{item.title}</a></h3>
                        {item.createdAt && <time dateTime={item.createdAt}>{formatEventTime(item.createdAt, settings?.timezone)}</time>}
                        {item.description && <details><summary>View details</summary><p>{item.description}</p></details>}
                        <a className={local.activityLink} href={item.url} target="_blank" rel="noreferrer">Open in {brand} <ExternalArrow /></a>
                    </article>)}</div>
                    {data.nextCursor && <button className={local.moreButton} disabled={busy} onClick={more}>Earlier updates</button>}
                </details>
                <section className={local.courseSection} aria-label="Your university courses and calendar groups">
                    <header className={local.sectionHeading}><h2>{calendarConnection ? 'Calendar groups' : 'Your courses'} <span>{data.courses?.length || 0}</span></h2></header>
                    <label data-search-field className={local.courseSearch}><RoomGlyph type="study" /><input type="search" aria-label="Find a course" placeholder="Find a course…" value={courseQuery} onChange={event => setCourseQuery(event.target.value)} /></label>
                    {!courses.length && <p className={local.empty}>{courseQuery ? 'No matching courses. Try a different name or code.' : calendarConnection ? 'Groups appear when your feed includes events.' : 'Courses will appear after your first synchronization.'}</p>}
                    <div className={local.courseGrid}>{courseRows.map(course => {
                        const identity = courseIdentity(course);
                        const reference = course.course?.replace(new RegExp(identity.code, 'i'), '').replace(/^\s*[-–·]\s*/, '').trim();
                        return <a className={local.courseCard} key={course.id} href={course.url} target="_blank" rel="noreferrer">
                            <div className={local.courseTop}><small className={local.courseCode}>{identity.code}</small><span className={local.courseLaunch} aria-hidden="true"><ExternalArrow /></span></div>
                            <h3>{course.title}</h3>
                            {reference && <span className={local.courseReference}>{reference}</span>}
                        </a>;
                    })}</div>
                    {!courseQuery && courses.length > 6 && <button className={local.moreButton} onClick={() => setAllCourses(value => !value)}>{allCourses ? 'Show fewer courses' : `Show all ${courses.length} courses`}</button>}
                </section>
            </div>
            <UniversitySharing />
            <details className={local.syncSettings}><summary>Sync settings & connection details</summary>
                <div className={local.settingsBody}>
                    <p>{data.username && <>University username: {data.username}<br /></>}{data.lastSyncAt ? `Last updated ${formatEventTime(data.lastSyncAt, settings?.timezone)}` : 'First sync pending'}</p>
                    <label className={styles.toggle}><span>Automatic synchronization</span><Switch checked={data.enabled} disabled={busy} onChange={event => change('/moellim/connection', { method: 'PATCH', body: { enabled: event.target.checked } }, 'Sync setting saved.')} /></label>
                    <label className={styles.toggle}><span>Notify me about new activities</span><Switch checked={data.notify} disabled={busy} onChange={event => change('/moellim/connection', { method: 'PATCH', body: { notify: event.target.checked } }, 'Notification setting saved.')} /></label>
                    <p>{calendarConnection ? 'Calendar feeds are checked every fifteen minutes. Manual sync requests have a five-minute cooldown.' : 'Moodle updates are checked about every five minutes. Large accounts use rotating batches of submission checks.'} Failed connections retry with a longer delay. Existing work is imported silently on the first sync.</p>
                    {data.authMethod === 'web' && <p>Web connections import courses and pending work from Moodle’s dashboard timeline, including overdue items. Full announcements and course-content feeds require authorized API access. If your session expires, reconnect here.</p>}
                    <p>For alerts while Compose is closed, enable device notifications in <Link to="/dashboard/settings">Settings</Link>.</p>
                    <UniversityLink href={data.siteUrl}>University portal</UniversityLink>
                    <button className={styles.dangerOutline} disabled={busy} onClick={() => setConfirmDisconnect(true)}>Disconnect account</button>
                    {confirmDisconnect && <div className={local.confirm} role="group" aria-label="Confirm disconnection"><p>Disconnect {brand} and remove its personal imported activities? Shared room deadlines remain, but stop updating.</p><button className={styles.danger} disabled={busy} onClick={async () => { await change('/moellim/connection', { method: 'DELETE' }, 'University account disconnected.'); setConfirmDisconnect(false); }}>Disconnect</button><button className={styles.quiet} disabled={busy} onClick={() => setConfirmDisconnect(false)}>Cancel</button></div>}
                </div>
            </details>
        </>}
    </section>;
}

