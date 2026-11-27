import { useState } from 'react';
import { useNavigate } from 'react-router';
import Modal from '../../components/Modal';
import { api } from '../../api';
import styles from './RoomWorkspace.module.css';

export default function LeaveRoomDialog({ room, onClose }) {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const navigate = useNavigate();
    async function leave(event) {
        event.preventDefault();
        if (busy) return;
        setBusy(true); setError('');
        try {
            await api(`/room/${encodeURIComponent(room.token)}/membership`, { method: 'DELETE' });
            navigate('/dashboard/rooms', { replace: true });
        } catch (failure) {
            if (failure.status === 404) {
                navigate('/dashboard/rooms', { replace: true });
                return;
            }
            setError(failure.message);
            setBusy(false);
        }
    }
    return <Modal title="Leave room?" busy={busy} onClose={onClose} focusField={false}>
        <form className={styles.dialogForm} onSubmit={leave}>
            <p>Leave <strong>{room.roomName}</strong>? You’ll lose access to its conversations and tools and stop receiving room notifications.</p>
            <p>Your shared messages and files will stay. Scheduled messages you haven’t sent will be cancelled. Rejoining follows the room’s invitation and approval settings.</p>
            {room.role === 'admin' && <p>University course connections you shared with this room will stop updating. Existing deadlines will stay.</p>}
            {error && <p className={styles.error} role="alert">{error}</p>}
            <div className={styles.roomActions}>
                <button type="button" className={styles.outline} disabled={busy} onClick={onClose} autoFocus>Stay in room</button>
                <button type="submit" className={styles.danger} disabled={busy}>{busy ? 'Leaving…' : 'Leave room'}</button>
            </div>
        </form>
    </Modal>;
}
