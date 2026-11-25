import { useId, useRef, useState } from 'react';
import { api } from '../../api';
import Modal from '../../components/Modal';
import MessageText from '../messaging/components/MessageText';
import { selectedMentions } from '../messaging/mentions';
import { pinTitle } from './boardOptions';
import useBoardData from './useBoardData';
import styles from './VisualBoard.module.css';

export default function PinDiscussion({ pin, room, members, revision, path, onClose, onChanged }) {
    const commentPath = `${path}/${pin.id}/comments`;
    const { result, error: loadError, refresh } = useBoardData(commentPath, revision);
    const [body, setBody] = useState('');
    const [tagged, setTagged] = useState([]);
    const [cursor, setCursor] = useState(0);
    const [active, setActive] = useState(0);
    const [dismissed, setDismissed] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const input = useRef(null);
    const listId = useId();
    const canComment = !room.archived && room.canMessage && room.settings.messagingMode !== 'disabled'
        && (room.settings.messagingMode !== 'admins' || ['owner', 'admin'].includes(room.role));
    const query = body.slice(0, cursor).match(/(?:^|\s)@([^\s@]*)$/);
    const suggestions = query && !dismissed
        ? members.filter(member => member.name.toLowerCase().includes(query[1].toLowerCase())).slice(0, 6) : [];
    const selected = Math.min(active, suggestions.length - 1);

    function tag(member) {
        const start = cursor - query[1].length - 1;
        const name = `@${member.name} `;
        const next = body.slice(0, start) + name + body.slice(cursor);
        if (next.length > 2000) return;
        setBody(next);
        setCursor(start + name.length);
        setTagged(previous => [...previous.filter(item => item.id !== member.id), member]);
        setDismissed(true);
        requestAnimationFrame(() => {
            input.current?.focus();
            input.current?.setSelectionRange(start + name.length, start + name.length);
        });
    }

    function keyDown(event) {
        if (!suggestions.length || event.nativeEvent.isComposing) return;
        if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
            event.preventDefault();
            const direction = event.key === 'ArrowDown' ? 1 : -1;
            setActive((selected + direction + suggestions.length) % suggestions.length);
        }
        if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault();
            tag(suggestions[selected]);
        }
        if (event.key === 'Escape') {
            event.preventDefault();
            setDismissed(true);
        }
    }

    async function post(event) {
        event.preventDefault();
        if (busy || !body.trim()) return;
        setBusy(true);
        setError('');
        try {
            const mentionIds = selectedMentions(body, tagged).map(member => member.userId);
            await api(commentPath, { method: 'POST', body: { body, mentionIds } });
            setBody('');
            setTagged([]);
            refresh();
            onChanged();
        } catch (err) {
            setError(err.message);
        } finally {
            setBusy(false);
        }
    }

    return <Modal title={pinTitle(pin)} busy={busy} onClose={onClose}>
        <div className={styles.discussion}>
            {pin.unavailable && <p>The original room item is no longer available.</p>}
            {pin.body && <p className={styles.fullBody}>{pin.body}</p>}
            {pin.url && <a href={pin.url} target="_blank" rel="noreferrer">{pin.kind === 'file' ? 'Download file' : 'Open link'}</a>}
            <h3>Comments</h3>
            {loadError && <p role="alert">{loadError} <button type="button" onClick={refresh}>Retry</button></p>}
            {!result && !loadError && <p role="status">Loading comments…</p>}
            {result && !result.comments.length && <p>No comments yet.</p>}
            {!!result?.comments.length && <ul className={styles.commentList}>
                {result.comments.map(comment => <li key={comment.id}>
                    <strong>{comment.author}</strong>
                    <MessageText body={comment.body} mentions={comment.mentions} userId={room.userId} />
                </li>)}
            </ul>}
            {canComment && <form className={styles.editor} onSubmit={post}>
                <label>Add a comment
                    <textarea ref={input} rows={3} placeholder="Type @ to tag a member" value={body} maxLength={2000}
                        role="combobox" aria-autocomplete="list" aria-expanded={!!suggestions.length}
                        aria-controls={suggestions.length ? listId : undefined}
                        aria-activedescendant={suggestions.length ? `${listId}-${selected}` : undefined}
                        disabled={busy} onSelect={event => setCursor(event.target.selectionStart)} onKeyDown={keyDown}
                        onChange={event => {
                            setBody(event.target.value);
                            setCursor(event.target.selectionStart);
                            setActive(0);
                            setDismissed(false);
                        }} />
                </label>
                {!!suggestions.length && <ul id={listId} role="listbox" aria-label="Room members" className={styles.mentions}>
                    {suggestions.map((member, index) => <li key={member.id} id={`${listId}-${index}`}
                        role="option" aria-selected={index === selected} onMouseDown={event => event.preventDefault()}
                        onClick={() => tag(member)}>{member.name}</li>)}
                </ul>}
                {error && <p role="alert" className={styles.error}>{error}</p>}
                <button type="submit" className={styles.primary} disabled={busy || !body.trim()}>{busy ? 'Posting…' : 'Post comment'}</button>
            </form>}
        </div>
    </Modal>;
}
