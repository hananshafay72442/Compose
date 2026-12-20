import { useEffect, useState } from 'react';
import { api } from '../../api';
import Modal from '../../components/Modal';
import LibraryIcon from '../library/LibraryIcon';
import googleCalendar from './google-calendar.png';
import styles from './CalendarSubscription.module.css';

const path = '/calendar/personal/subscription';

function describeActivity(status, hasLink, zone) {
    if (!status) return { label: 'Checking status…' };
    if (!status.enabled) return {
        label: 'Not connected',
        detail: 'See your Compose deadlines, tasks and events in Google Calendar.',
    };
    if (!status.googleFetchedAt) return {
        label: 'Waiting for Google',
        tone: 'waiting',
        detail: hasLink ? 'Add or copy your private link before closing this window.'
            : 'Already added Compose? Keep your current link and wait for Google’s next refresh.',
    };

    const lastFetch = new Date(status.googleFetchedAt).toLocaleString(undefined, {
        timeZone: zone, month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
    });
    const detail = 'Google last checked · ' + lastFetch;
    if (status.inactive) return {
        label: 'No refresh in 48 hours',
        tone: 'waiting',
        detail: status.changesPending ? 'Changes pending. ' + detail : detail,
    };
    if (status.changesPending) return { label: 'Connected · Changes pending', tone: 'waiting', detail };
    return {
        label: status.changesPending === false ? 'Connected · Up to date' : 'Google refresh detected',
        tone: 'active',
        detail,
    };
}

export default function CalendarSubscription({ zone, onOpen }) {
    const [open, setOpen] = useState(false);
    const [status, setStatus] = useState(null);
    const [link, setLink] = useState(null);
    const [busy, setBusy] = useState(false);
    const [loadError, setLoadError] = useState('');
    const [actionError, setActionError] = useState('');
    const [attempt, setAttempt] = useState(0);
    const [copied, setCopied] = useState(false);
    const [manual, setManual] = useState(false);
    const [confirm, setConfirm] = useState(null);
    const url = link && link.linkId === status?.linkId ? link.url : '';
    const activity = loadError ? { label: 'Status unavailable' } : describeActivity(status, url, zone);
    const label = 'Google Calendar · ' + activity.label;

    useEffect(() => {
        if (busy) return;
        const controller = new AbortController();
        const { signal } = controller;
        let loading = false;
        async function check() {
            if (loading || document.hidden) return;
            loading = true;
            try {
                // Only compare the full calendar while its status panel is visible.
                const result = await api(open ? path + '?details=1' : path, { signal });
                if (!signal.aborted) {
                    setStatus(result);
                    setLoadError('');
                }
            } catch (error) {
                if (!signal.aborted) setLoadError(error.message);
            } finally {
                loading = false;
            }
        }
        check();
        const timer = setInterval(check, open ? 30000 : 120000);
        document.addEventListener('visibilitychange', check);
        window.addEventListener('focus', check);
        return () => {
            controller.abort();
            clearInterval(timer);
            document.removeEventListener('visibilitychange', check);
            window.removeEventListener('focus', check);
        };
    }, [open, busy, attempt]);

    function resetActions() {
        setConfirm(null);
        setActionError('');
        setManual(false);
        setCopied(false);
    }

    async function change(action) {
        setBusy(true);
        resetActions();
        try {
            const { url, ...result } = await api(path, { method: action === 'disable' ? 'DELETE' : 'POST' });
            setStatus(result);
            setLink(url ? { url, linkId: result.linkId } : null);
            setLoadError('');
        } catch (error) {
            setActionError(error.message);
        } finally {
            setBusy(false);
        }
    }

    async function copy() {
        try {
            await navigator.clipboard.writeText(url);
            setCopied(true);
        } catch {
            setManual(true);
        }
    }

    function close() {
        setOpen(false);
        setLink(null);
        resetActions();
    }

    const icon = <img src={googleCalendar} width="26" height="26" alt="" />;
    const needsSetup = status?.enabled && !status.googleFetchedAt;
    return <>
        <button type="button" className={styles.trigger} aria-haspopup="dialog" aria-label={label} title={label}
            onClick={() => { onOpen(); setOpen(true); }}>
            <span className={styles.symbol} data-tone={activity.tone}>{icon}</span>
            <span className={styles.triggerLabel}>Google Calendar</span>
        </button>
        {open && <Modal title={<span className={styles.title}>{icon}Google Calendar</span>}
            onClose={close} busy={busy} focusField={false} className={styles.dialog}>
            <div className={styles.panel}>
                <div className={styles.activity} data-tone={activity.tone} role="status">
                    <strong>{activity.label}</strong>
                    {activity.detail && <p>{activity.detail}</p>}
                </div>
                {loadError && <button type="button" className={styles.secondary} onClick={() => setAttempt(n => n + 1)}>Retry status check</button>}
                {actionError && <p role="alert" className={styles.error}>{actionError}</p>}
                {busy ? <p role="status">Updating subscription…</p> : confirm ? <>
                    <p>{confirm === 'disable'
                        ? 'Stop sharing updates? Remove Compose in Google Calendar to clear past entries.'
                        : 'Replace your private link? The old link will stop working. Add the new one in Google Calendar.'}</p>
                    <div className={styles.actions}>
                        <button type="button" className={styles.secondary} onClick={() => setConfirm(null)}>Cancel</button>
                        <button type="button" className={styles.primary} onClick={() => change(confirm)}>
                            {confirm === 'disable' ? 'Disable sync' : 'Replace link'}
                        </button>
                    </div>
                </> : <>
                    {status?.enabled === false && !loadError &&
                        <button type="button" className={styles.primary} onClick={() => change('create')}>
                            <LibraryIcon name="link" />Create private link
                        </button>}
                    {url && needsSetup && <>
                        <a className={styles.primary} href={`https://calendar.google.com/calendar/render?cid=${encodeURIComponent(url)}`}
                            target="_blank" rel="noreferrer">
                            Add to Google Calendar <LibraryIcon name="external" size={16} />
                        </a>
                        <button type="button" className={styles.secondary} onClick={copy} aria-live="polite">
                            <LibraryIcon name={copied ? 'check' : 'copy'} size={16} />{copied ? 'Link copied' : 'Copy private link'}
                        </button>
                        {manual && <label>Select and copy your private link
                            <input readOnly value={url} onFocus={event => event.target.select()} />
                        </label>}
                    </>}
                    {status?.enabled && !url && (needsSetup || status.inactive) &&
                        <button type="button" className={styles.secondary} onClick={() => setConfirm('replace')}>
                            <LibraryIcon name="link" size={16} />Generate new link
                        </button>}
                    <details className={styles.details}>
                        <summary>How sync works <LibraryIcon name="down" size={16} /></summary>
                        <p>Google periodically reads all your Compose calendar items, including those hidden by filters. Changes go one way, from Compose to Google.</p>
                        <p>For manual setup on a computer, choose <strong>Other calendars → + → From URL</strong> in Google Calendar and paste the private link. Remove old room calendars to avoid duplicates.</p>
                        <p>Keep the link private. Anyone with it can see titles, dates, times, sources and completion status.</p>
                        <p>Activity shows when Google’s importer requested this calendar. Your device may take longer to display updates.</p>
                    </details>
                    {status?.enabled && <details className={styles.details}>
                        <summary>Manage subscription <LibraryIcon name="down" size={16} /></summary>
                        <div className={styles.actions}>
                            {(url || (status.googleFetchedAt && !status.inactive)) &&
                                <button type="button" className={styles.secondary} onClick={() => setConfirm('replace')}>Generate new link</button>}
                            <button type="button" className={styles.secondary} onClick={() => setConfirm('disable')}>Disable sync</button>
                        </div>
                    </details>}
                </>}
            </div>
        </Modal>}
    </>;
}
