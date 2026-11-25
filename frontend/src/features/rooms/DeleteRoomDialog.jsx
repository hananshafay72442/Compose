import { useState } from 'react';
import { useNavigate } from 'react-router';
import Modal from '../../components/Modal';
import { roomRequest } from './workspaceApi';
import styles from './RoomWorkspace.module.css';

export default function DeleteRoomDialog({ room, onClose }) {
    const [confirmation, setConfirmation] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const navigate = useNavigate();
    const confirmed = confirmation === 'DELETE';

    async function submit(event) {
        event.preventDefault();
        if (busy || !confirmed) return;
        setBusy(true);
        setError('');
        try {
            await roomRequest('/room/' + encodeURIComponent(room.token), {
                method: 'DELETE', body: { confirmation },
            });
            navigate('/dashboard/rooms', { replace: true });
        } catch (failure) {
            setError(failure.message);
            setBusy(false);
        }
    }

    return <Modal title="Delete room" busy={busy} onClose={onClose}>
        <form className={styles.dialogForm} onSubmit={submit}>
            <p>Delete <strong>{room.roomName}</strong> and all its content for everyone in the room. This is permanent.</p>
            <label className={styles.field}>Type DELETE to confirm
                <input value={confirmation} onChange={event => setConfirmation(event.target.value)}
                    maxLength={6} autoComplete="off" spellCheck={false} disabled={busy} />
            </label>
            {error && <p className={styles.error} role="alert">{error}</p>}
            <div className={styles.roomActions}>
                <button type="button" className={styles.outline} onClick={onClose} disabled={busy}>Cancel</button>
                <button type="submit" className={styles.danger} disabled={busy || !confirmed}>
                    {busy ? 'Deleting…' : 'Permanently delete room'}
                </button>
            </div>
        </form>
    </Modal>;
}
