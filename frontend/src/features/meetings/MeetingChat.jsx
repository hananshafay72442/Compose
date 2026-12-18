import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import ProfileAvatar from '../account/avatars/ProfileAvatar';
import { RoomIcon } from '../rooms/RoomIdentity';
import styles from './Meeting.module.css';

const clock = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });

export default function MeetingChat({ messages, userId, ready, send, open }) {
    const [draft, setDraft] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [behind, setBehind] = useState(false);
    const log = useRef(null);
    const field = useRef(null);
    const stick = useRef(true);

    useLayoutEffect(() => {
        if (open && stick.current) log.current.scrollTop = log.current.scrollHeight;
    }, [messages, open]);

    useEffect(() => {
        const input = field.current;
        input.style.height = 'auto';
        input.style.height = Math.min(input.scrollHeight, 112) + 'px';
    }, [draft, open]);

    function latest() {
        stick.current = true;
        log.current.scrollTop = log.current.scrollHeight;
        setBehind(false);
    }

    async function submit(event) {
        event.preventDefault();
        if (!draft.trim() || busy || !ready) return;
        setBusy(true);
        setError('');
        latest();
        try {
            await send('chat', { body: draft });
            setDraft('');
        } catch (failure) {
            setError(failure.message);
        } finally {
            setBusy(false);
        }
    }

    return <div className={styles.chat}>
        {!!messages.length && <p className={styles.chatNotice}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
                <circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" />
            </svg>
            Messages clear when the call ends.
        </p>}
        <div className={styles.chatHistory}>
            <div className={styles.messages} ref={log} role="log" aria-label="Meeting messages" onScroll={event => {
                const node = event.currentTarget;
                stick.current = node.scrollHeight - node.scrollTop - node.clientHeight < 44;
                setBehind(!stick.current);
            }}>
                {!messages.length && <div className={styles.chatEmpty}>
                    <span><RoomIcon name="chat" size={24} /></span>
                    <strong>No messages yet</strong>
                    <p>Messages clear when the meeting ends.</p>
                </div>}
                {messages.map((message, index) => {
                    const previous = messages[index - 1];
                    const grouped = previous && previous.userId === message.userId
                        && Date.parse(message.time) - Date.parse(previous.time) < 120_000;
                    const mine = message.userId === userId;
                    return <article key={message.id} className={styles.message} data-grouped={grouped}>
                        {!grouped && <ProfileAvatar avatar={message.avatar} name={message.name} className={styles.chatAvatar} />}
                        <div className={styles.messageBody}>
                            {!grouped && <header><strong>{mine ? 'You' : message.name}</strong>
                                <time dateTime={message.time}>{clock.format(new Date(message.time))}</time>
                            </header>}
                            <p>{message.body}</p>
                        </div>
                    </article>;
                })}
            </div>
            {behind && <button type="button" className={styles.latest} onClick={latest}>Jump to latest</button>}
        </div>
        {error && <p className={styles.feedback} role="alert">{error}</p>}
        <form onSubmit={submit} className={styles.chatForm}>
            <textarea ref={field} aria-label="Meeting message" placeholder="Message everyone…" rows={1}
                maxLength={1000} value={draft} readOnly={busy} onChange={event => setDraft(event.target.value)}
                onKeyDown={event => {
                    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                        event.preventDefault();
                        event.currentTarget.form.requestSubmit();
                    }
                }} />
            <button className={styles.primary} type="submit" title="Send message" aria-label="Send message"
                disabled={!ready || !draft.trim() || busy}>
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7"
                    strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
                    <path d="m22 2-7 20-4-9-9-4 20-7Zm0 0L11 13" />
                </svg>
            </button>
        </form>
    </div>;
}
