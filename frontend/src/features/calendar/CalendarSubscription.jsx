import { useEffect, useState } from 'react';
import Modal from '../../components/Modal';
import { api } from '../../api';
import styles from '../tasks/RoomTasks.module.css';

export default function CalendarSubscription({ onClose }) {
    const [enabled, setEnabled] = useState(null);
    const [url, setUrl] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [copied, setCopied] = useState(false);
    const path = '/calendar/personal/subscription';

    useEffect(() => {
        const controller = new AbortController();
        api(path, {signal:controller.signal}).then(result => {
            if (!controller.signal.aborted) setEnabled(result.enabled);
        }).catch(err => { if (!controller.signal.aborted) setError(err.message); });
        return () => controller.abort();
    }, [path]);

    async function change(revoke = false) {
        setBusy(true); setError(''); setCopied(false);
        try {
            const result = await api(path, {method:revoke ? 'DELETE' : 'POST'});
            setEnabled(result.enabled); setUrl(result.url || '');
        } catch (err) { setError(err.message); }
        finally { setBusy(false); }
    }

    async function copy() {
        try { await navigator.clipboard.writeText(url); setCopied(true); }
        catch { setError('Select and copy the calendar link manually.'); }
    }

    return <Modal title="Sync with Google Calendar" onClose={onClose} busy={busy} focusField={false}>
        <div className={styles.syncPanel}>
            <p>Subscribe to your room deadlines, university work, task due dates, and events in your personal Google Calendar. Changes in Compose are picked up when Google refreshes the calendar. This is a read-only, one-way subscription, not an instant sync.</p>
            <p>If you previously subscribed to individual room calendars, remove those in Google Calendar and add this personal calendar to avoid duplicate entries.</p>
            <p>These calendar display filters do not change the Google subscription; it contains all your calendar items.</p>
            <p>Only titles, dates, due times, completion status and source links are shared. Anyone with your private subscription link can read these details. Keep it secret.</p>
            {error && <p role="alert">{error}</p>}
            {enabled === null && !error && <p role="status">Checking subscription…</p>}
            {!enabled && enabled !== null && <button type="button" className={styles.syncPrimary} disabled={busy} onClick={() => change()}>Create calendar subscription</button>}
            {enabled && <>
                {url ? <>
                    <label>Private calendar link<input readOnly value={url} onFocus={e => e.currentTarget.select()} /></label>
                    <button type="button" onClick={copy}>{copied ? 'Copied' : 'Copy calendar link'}</button>
                    <p>On a computer, open Google Calendar, select Other calendars → + → From URL, paste the link and add the calendar. It will then appear on your phone as well.</p>
                    <a href={`https://calendar.google.com/calendar/render?cid=${encodeURIComponent(url)}`} target="_blank" rel="noreferrer">Add to Google Calendar ↗</a>
                </> : <p>Subscription link created. Add it to Google Calendar to finish connecting. If you no longer have your link, generate a new one. This invalidates the old link.</p>}
                <div className={styles.syncButtons}>
                    <button type="button" disabled={busy} onClick={() => {if (window.confirm('Invalidate the old link and generate a new one?')) change();}}>Generate new link</button>
                    <button type="button" disabled={busy} onClick={() => change(true)}>Disable sync</button>
                </div>
                <p>Disabling sync stops future access. Remove the subscribed calendar from Google Calendar to clear its cached entries.</p>
            </>}
        </div>
    </Modal>;
}
