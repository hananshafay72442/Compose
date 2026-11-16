import { useEffect, useRef, useState } from 'react';
import { Link, useLoaderData } from 'react-router';
import styles from './Room.module.css';

export default function RoomDetail() {
    const room = useLoaderData();
    const [copied, setCopied] = useState(false);
    const [copyError, setCopyError] = useState('');
    const copyTimer = useRef(null);
    const inviteUrl = window.location.origin + '/dashboard/rooms/join?token=' + room.token;

    useEffect(() => () => clearTimeout(copyTimer.current), []);

    async function handleCopy() {
        clearTimeout(copyTimer.current);
        setCopyError('');
        try {
            await navigator.clipboard.writeText(inviteUrl);
            setCopied(true);
            copyTimer.current = setTimeout(() => setCopied(false), 2000);
        } catch {
            setCopyError('Could not copy automatically. Select and copy the invite link below.');
        }
    }

    return (
        <section className={styles.roomApp}>
            <div className={styles.roomCard}>
                <Link to="/dashboard/rooms" className={styles.backLink}>← Your rooms</Link>
                <header className={styles.roomHeader}>
                    <p className={styles.roomEyebrow}>Room workspace</p>
                    <div className={styles.roomTitleRow}>
                        <h1>{room.roomName}</h1>
                        <span className={styles.roomBadge}>
                            {room.preset === 'project' ? 'Project' : 'University'}
                        </span>
                    </div>
                    <p className={styles.roomMuted}>{room.description || 'No description yet.'}</p>
                </header>
                <div className={styles.roomTokenPanel}>
                    <span className={styles.roomTokenLabel}>Room token</span>
                    <span className={styles.roomToken}>{room.token}</span>
                    <span className={styles.roomMuted}>Share this token or invite link with your team.</span>
                </div>
                <label className={styles.roomField} htmlFor="invite-link">
                    <span>Invite link</span>
                    <input id="invite-link" value={inviteUrl} readOnly
                        onFocus={event => event.target.select()} />
                </label>
                {copyError && <p role="status" className={styles.roomAlert}>{copyError}</p>}
                <div className={styles.roomActions}>
                    <button type="button" className={styles.roomBtn} onClick={handleCopy}>
                        {copied ? 'Copied!' : 'Copy invite link'}
                    </button>
                    <Link to="/dashboard/rooms/new" className={[styles.roomBtn, styles.roomBtnGhost].join(' ')}>
                        Create another room
                    </Link>
                </div>
                <div className={styles.roomMeta}>
                    <span><strong>{room.memberCount}</strong> {room.memberCount === 1 ? 'member' : 'members'}</span>
                    <span>{room.isOwner ? 'You created this room.' : 'You are a member.'}</span>
                    <p className={styles.roomMuted}>Anyone signed in with this token or link can join.</p>
                </div>
            </div>
        </section>
    );
}
