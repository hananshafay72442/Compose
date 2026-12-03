import { useEffect, useRef, useState } from 'react';
import { api } from '../../../api';
import Modal from '../../../components/Modal';
import { localDateTime } from '../../events/eventTime';
import MessageText from './MessageText';

export default function ScheduledMessages({ root, draft, context, canSchedule, onScheduled, onClose }) {
    const [text, setText] = useState(draft);
    const [sendAt, setSendAt] = useState(() => localDateTime(Date.now() + 3600000));
    const [messages, setMessages] = useState(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const requestId = useRef(null);
    useEffect(() => {
        const controller = new AbortController();
        api(root, { signal: controller.signal }).then(data => setMessages(data.messages))
            .catch(error => { if (!controller.signal.aborted) setError(error.message); });
        return () => controller.abort();
    }, [root]);

    async function schedule(event) {
        event.preventDefault();
        if (busy || !text.trim() || !canSchedule) return;
        const date = new Date(sendAt);
        if (!Number.isFinite(date.getTime()) || date <= new Date()) {
            setError('Choose a time in the future.'); return;
        }
        requestId.current ??= crypto.randomUUID();
        setBusy(true); setError('');
        try {
            await api(root, { method: 'POST', body: { body: text, sendAt: date.toISOString(), clientId: requestId.current,
                replyToId: context.replyToId, mentionIds: text.trim() === draft ? context.mentionIds : [] } });
            onScheduled();
        } catch (error) { setError(error.message); setBusy(false); }
    }

    async function cancel(id) {
        if (busy) return;
        setBusy(true); setError('');
        try {
            await api(root + '/' + id, { method: 'DELETE' });
            setMessages(items => items.filter(item => item.id !== id));
        } catch (error) { setError(error.message); }
        finally { setBusy(false); }
    }

    return <Modal title="Schedule a message" busy={busy} onClose={onClose} focusField={false}>
        <div className="rm-dialog">
            {canSchedule && <form className="rm-dialog" onSubmit={schedule}>
                <label>Message<textarea required value={text} rows={3} maxLength={2000} disabled={busy}
                    onChange={event => { requestId.current = null; setText(event.target.value); }} /></label>
                <label>Send date and time<input type="datetime-local" required value={sendAt} disabled={busy}
                    onChange={event => { requestId.current = null; setSendAt(event.target.value); }} /></label>
                <small>Times use your device’s time zone.</small>
                <button type="submit" className="rm-dialog-primary" disabled={busy || !text.trim()}>Schedule send</button>
            </form>}
            {error && <p className="rm-error" role="alert">{error}</p>}
            <h3>Your scheduled messages</h3>
            {!messages && !error && <p role="status">Loading scheduled messages…</p>}
            {messages?.length === 0 && <p>No messages queued for this group.</p>}
            {messages?.length > 0 && <ul className="rm-scheduled-list">{messages.map(item => <li key={item.id}>
                <MessageText body={item.body} /><time dateTime={item.sendAt}>{new Date(item.sendAt).toLocaleString()}</time>
                {item.failure && <p className="rm-error">Could not send. {item.failure}</p>}
                <button type="button" disabled={busy} onClick={() => cancel(item.id)}>{item.failure ? 'Remove from queue' : 'Cancel send'}</button>
            </li>)}</ul>}
        </div>
    </Modal>;
}
