import { useState } from 'react';
import Modal from '../../components/Modal';
import styles from './RoomAdministration.module.css';

export default function ReasonDialog({ title, detail, confirm, onSubmit, onClose, children }) {
    const [reason, setReason] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    async function submit(event) {
        event.preventDefault();
        if (busy || !reason.trim()) return;
        setBusy(true);
        setError('');
        try {
            await onSubmit(reason.trim());
            onClose();
        } catch (err) {
            setError(err.message);
        } finally {
            setBusy(false);
        }
    }

    return <Modal title={title} busy={busy} onClose={onClose}>
        <form className={styles.reasonForm} onSubmit={submit}>
            {detail && <p>{detail}</p>}
            {children}
            <label>Reason<textarea autoFocus required rows={3} maxLength={500}
                value={reason} onChange={event => setReason(event.target.value)} disabled={busy} /></label>
            {error && <p role="alert" className={styles.error}>{error}</p>}
            <div className={styles.actions}>
                <button type="button" className={styles.secondary} disabled={busy} onClick={onClose}>Cancel</button>
                <button type="submit" className={styles.primary} disabled={busy || !reason.trim()}>
                    {busy ? 'Saving…' : confirm}
                </button>
            </div>
        </form>
    </Modal>;
}
