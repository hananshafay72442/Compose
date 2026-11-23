import { useRef, useState } from 'react';
import { api } from '../../api';
import PinDiscussion from './PinDiscussion';
import PinEditor from './PinEditor';
import { kinds, lanes, pinTitle } from './boardOptions';
import useBoardData from './useBoardData';
import styles from './VisualBoard.module.css';

const filters = [
    ['all', 'All pins'],
    ['note', 'Notes'],
    ['checklist', 'Tasks'],
    ['files', 'Files & links'],
    ['updates', 'Room items'],
];
const matchesFilter = (pin, filter) => {
    if (filter === 'all') return true;
    if (filter === 'files') return ['file', 'link'].includes(pin.kind);
    if (filter === 'updates') return ['announcement', 'event', 'deadline'].includes(pin.kind);
    return pin.kind === filter;
};
const formatDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

function PinCard({ pin, room, members, busy, dragging, onDrag, onDrop, onOpen, onEdit, onRemove, onCheck, actions }) {
    const menu = useRef(null);
    const assignees = (pin.assigneeIds || []).map(id => members.find(member => member.id === id)).filter(Boolean);
    const canCheck = pin.canEdit || assignees.some(member => member.id === room.userId);
    const title = pinTitle(pin);

    function action(callback) {
        menu.current.open = false;
        callback();
    }

    return <article className={styles.pin} data-color={pin.color} data-dragging={dragging || undefined}
        onContextMenu={event => {
            if (!pin.canEdit) return;
            event.preventDefault();
            menu.current.open = true;
            menu.current.querySelector('summary').focus();
        }}
        onDragOver={event => { if (onDrop) event.preventDefault(); }} onDrop={onDrop}>
        <span className={styles.pushpin} aria-hidden="true" draggable={!!onDrag}
            onDragStart={onDrag?.start} onDragEnd={onDrag?.end} />
        {pin.canEdit && <details ref={menu} className={styles.actions}
            onBlur={event => {
                if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
            }}
            onKeyDown={event => {
                if (event.key === 'Escape') {
                    event.currentTarget.open = false;
                    event.currentTarget.querySelector('summary').focus();
                }
            }}>
            <summary aria-label={`Actions for ${title}`} title="Pin actions">···</summary>
            <div>
                <button type="button" disabled={busy} onClick={() => action(onEdit)}>Edit pin</button>
                {actions.map(([label, move]) => <button key={label} type="button" disabled={busy}
                    onClick={() => action(move)}>{label}</button>)}
                <button type="button" disabled={busy} onClick={() => action(onRemove)}>Unpin</button>
            </div>
        </details>}
        <span className={styles.kind}>{kinds[pin.kind]}</span>
        {pin.image && <img className={styles.attachmentImage} src={pin.url} alt="" loading="lazy"
            onError={event => { event.currentTarget.hidden = true; }} />}
        <h3><button type="button" onClick={onOpen}>{title}</button></h3>
        {pin.unavailable && <p>The original room item is no longer available.</p>}
        {pin.date && <time dateTime={pin.date}>{formatDate.format(new Date(pin.date))}</time>}
        {pin.detail && <p>{pin.detail}</p>}
        {pin.body && <p className={styles.excerpt}>{pin.body}</p>}
        {pin.tasks && <ul className={styles.checklist}>
            {pin.tasks.map(task => <li key={task.id}>
                <label>
                    <input type="checkbox" checked={task.checked} disabled={!canCheck || busy}
                        onChange={event => onCheck(task.id, event.target.checked)} />
                    <span>{task.text}</span>
                </label>
            </li>)}
        </ul>}
        <footer className={styles.pinFooter}>
            {assignees.length ? <span title={assignees.map(member => member.name).join(', ')}>
                {assignees.map(member => member.name).join(', ')}
            </span> : <span>{pin.creatorName ? `Pinned by ${pin.creatorName}` : ''}</span>}
            <button type="button" className={styles.commentsButton} onClick={onOpen}
                aria-label={`Comments on ${title} (${pin.commentCount})`}>
                <span className={styles.commentIcon} aria-hidden="true" />{pin.commentCount}
            </button>
        </footer>
    </article>;
}

export default function VisualBoard({ room, members, revision }) {
    const path = `/rooms/${room.id}/visual-board`;
    const { result, error: loadError, refresh } = useBoardData(path, revision);
    const [filter, setFilter] = useState('all');
    const [editor, setEditor] = useState(null);
    const [openId, setOpenId] = useState(null);
    const [busy, setBusy] = useState(false);
    const [actionError, setActionError] = useState('');
    const [dragging, setDragging] = useState(null);
    const pins = result?.pins || [];
    const opened = pins.find(pin => pin.id === openId);
    const visible = pins.filter(pin => matchesFilter(pin, filter));

    async function change(pin, method, body, suffix = '') {
        setBusy(true);
        setActionError('');
        try {
            await api(`${path}/${pin.id}${suffix}`, { method, body });
            await refresh();
        } catch (err) {
            setActionError(err.message);
        } finally {
            setBusy(false);
        }
    }

    function move(id, lane, beforeId = null) {
        const pin = pins.find(item => item.id === id);
        if (!busy && pin?.canEdit && id !== beforeId) change(pin, 'PATCH', { lane, beforeId });
    }

    function drop(event, lane, beforeId) {
        if (dragging === null) return;
        event.preventDefault();
        event.stopPropagation();
        setDragging(null);
        move(dragging, lane, beforeId);
    }

    return <section className={styles.panel} aria-labelledby="visual-board-heading">
        <header className={styles.heading}>
            <div>
                <h1 id="visual-board-heading">Visual Board</h1>
                <p>Ideas, plans, and updates in one place.</p>
            </div>
            <button type="button" className={styles.primary} onClick={() => setEditor({})}>+ Pin something</button>
        </header>
        <div className={styles.filters} role="group" aria-label="Filter pins">
            {filters.map(([value, label]) => <button key={value} type="button" aria-pressed={filter === value}
                onClick={() => setFilter(value)}>{label}</button>)}
        </div>
        {(loadError || actionError) && <p role="alert" className={styles.error}>
            {loadError || actionError}
            {loadError && <> <button type="button" onClick={refresh}>Retry</button></>}
        </p>}
        <div className={styles.board} data-dragging={dragging !== null || undefined}>
            {!result && !loadError && <p className={styles.boardStatus} role="status">Loading pins…</p>}
            {result && !visible.length && <p className={styles.boardStatus}>
                {pins.length ? 'No pins match this filter.' : 'Start by pinning an idea, a checklist, or a room update.'}
            </p>}
            <div className={styles.columns}>
                {lanes.map(([lane, label]) => {
                    const cards = visible.filter(pin => pin.lane === lane);
                    return <section key={lane} className={styles.lane} aria-label={label}
                        onDragOver={event => { if (dragging !== null) event.preventDefault(); }}
                        onDrop={event => drop(event, lane)}>
                        <h2>{label}</h2>
                        <div className={styles.cards}>
                            {cards.map((pin, index) => {
                                const allowMove = pin.canEdit && filter === 'all' && !busy;
                                const actions = [];
                                if (allowMove && index > 0) actions.push(['Move up', () => move(pin.id, lane, cards[index - 1].id)]);
                                if (allowMove && index < cards.length - 1) actions.push(['Move down', () => move(pin.id, lane, cards[index + 2]?.id)]);
                                return <PinCard key={pin.id} pin={pin} room={room} members={members} busy={busy}
                                    dragging={pin.id === dragging} actions={actions}
                                    onDrag={allowMove ? {
                                        start: event => {
                                            event.dataTransfer.effectAllowed = 'move';
                                            event.dataTransfer.setData('text/plain', String(pin.id));
                                            setDragging(pin.id);
                                        },
                                        end: () => setDragging(null),
                                    } : null}
                                    onDrop={dragging !== null ? event => drop(event, lane, pin.id) : null}
                                    onOpen={() => setOpenId(pin.id)}
                                    onEdit={() => setEditor({ pin })}
                                    onRemove={() => {
                                        const prompt = pin.commentCount
                                            ? 'Unpin this card and remove its comments?'
                                            : 'Unpin this card?';
                                        if (window.confirm(prompt)) change(pin, 'DELETE');
                                    }}
                                    onCheck={(id, checked) => change(pin, 'PUT', { checked }, `/tasks/${id}`)} />;
                            })}
                        </div>
                    </section>;
                })}
            </div>
            {!!visible.length && filter === 'all' && <p className={styles.hint}>Drag a pushpin to arrange · Open a card to discuss</p>}
        </div>
        {editor && <PinEditor pin={editor.pin} path={path} members={members} onClose={() => setEditor(null)}
            onSaved={() => { setEditor(null); setFilter('all'); refresh(); }} />}
        {opened && <PinDiscussion key={opened.id} pin={opened} room={room} members={members} revision={revision}
            path={path} onClose={() => setOpenId(null)} onChanged={refresh} />}
    </section>;
}
