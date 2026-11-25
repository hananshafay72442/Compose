import { useRef, useState } from 'react';
import Modal from '../../../components/Modal';

export default function SelectedMessagesDialog({ action, messages, groups, userId, onProcess, onComplete, onClose }) {
    const [target, setTarget] = useState('');
    const [reason, setReason] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [started, setStarted] = useState(false);
    const [completed, setCompleted] = useState([]);
    const clientIds = useRef(new Map());
    const forwarding = action === 'forward';
    const needsReason = !forwarding && messages.some(message => message.senderId !== userId);
    const remaining = messages.filter(message => !completed.includes(message.id));
    const title = forwarding ? 'Forward messages' : 'Delete messages';

    async function submit(event) {
        event.preventDefault();
        if (busy) return;
        setBusy(true);
        setStarted(true);
        setError('');
        try {
            for (const message of remaining) {
                const key = `${target}:${message.id}`;
                if (!clientIds.current.has(key)) clientIds.current.set(key, crypto.randomUUID());
                await onProcess(message, Number(target), clientIds.current.get(key), reason.trim());
                setCompleted(current => [...current, message.id]);
                onComplete(message.id);
            }
            onClose(true);
        } catch (err) {
            setError(`${err.message} Completed messages are kept. Retry to continue with the remaining selection.`);
        } finally { setBusy(false); }
    }

    return <Modal title={title} busy={busy} onClose={onClose}>
        <form className="rm-dialog" onSubmit={submit}>
            <p>{forwarding ? `Send ${messages.length} selected messages to another group.`
                : `Delete ${messages.length} selected messages for everyone in this group?`}</p>
            {forwarding && <label>Send to group<select required value={target} disabled={busy || started}
                onChange={event => setTarget(event.target.value)}>
                <option value="">Choose a group</option>
                {groups.map(group => <option key={group.id} value={group.id}>{group.name}</option>)}
            </select></label>}
            {needsReason && <label>Reason for removing other members’ messages<textarea required minLength={3} maxLength={500}
                value={reason} disabled={busy} onChange={event => setReason(event.target.value)} /></label>}
            {completed.length > 0 && <p role="status">{completed.length} of {messages.length} completed</p>}
            {error && <p className="rm-error" role="alert">{error}</p>}
            <button type="submit" className={forwarding ? 'rm-dialog-primary' : 'rm-menu-delete'}
                disabled={busy || (forwarding && !target) || (needsReason && reason.trim().length < 3)}>
                {busy ? (forwarding ? 'Forwarding…' : 'Deleting…') : error ? 'Retry remaining' : forwarding ? 'Forward' : 'Delete for everyone'}
            </button>
        </form>
    </Modal>;
}
