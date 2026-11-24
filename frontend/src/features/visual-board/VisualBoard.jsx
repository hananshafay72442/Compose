import { useEffect, useRef, useState } from 'react';
import { api } from '../../api';
import FeltSurface from './FeltSurface';
import PinDiscussion from './PinDiscussion';
import PinEditor from './PinEditor';
import { kinds, pinTitle } from './boardOptions';
import { clampPosition, nextPinPosition, pinPosition } from './boardLayout';
import useBoardData from './useBoardData';
import useBoardViewport from './useBoardViewport';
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

function PinCard({ pin, position, room, members, busy, moving, moveHandlers, onOpen, onEdit, onRemove, onCheck }) {
    const menu = useRef(null);
    const assignees = (pin.assigneeIds || []).map(id => members.find(member => member.id === id)).filter(Boolean);
    const canCheck = pin.canEdit || assignees.some(member => member.id === room.userId);
    const title = pinTitle(pin);
    const heading = pin.kind === 'heading';
    const { onKeyDown: moveWithKeyboard, ...dragHandlers } = moveHandlers;

    function action(callback) {
        menu.current.open = false;
        callback();
    }

    return <article className={styles.pin} data-pin-id={pin.id} data-kind={pin.kind}
        data-color={pin.color} data-moving={moving || undefined} data-movable={pin.canEdit && !busy || undefined}
        style={{ left: position.x, top: position.y }}
        {...(pin.canEdit ? dragHandlers : {})}
        onContextMenu={event => {
            if (!pin.canEdit) return;
            event.preventDefault();
            menu.current.open = true;
            menu.current.querySelector('summary').focus();
        }}>
        {pin.canEdit ? <button type="button" className={styles.pushpin} aria-label={`Move ${title}`}
            title="Drag the pin or paper, or use the arrow keys" aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight"
            aria-disabled={busy} onKeyDown={moveWithKeyboard} /> : <span className={styles.pushpin} aria-hidden="true" />}
        {pin.canEdit && <details ref={menu} className={styles.actions} data-pin-control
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
                <button type="button" disabled={busy} onClick={() => action(onRemove)}>Unpin</button>
            </div>
        </details>}
        {!heading && <span className={styles.kind}>{kinds[pin.kind]}</span>}
        {pin.image && <img className={styles.attachmentImage} src={pin.url} alt="" loading="lazy" draggable={false}
            onError={event => { event.currentTarget.hidden = true; }} />}
        <h3>{heading ? title : <button type="button" onClick={onOpen}>{title}</button>}</h3>
        {pin.unavailable && <p>The original room item is no longer available.</p>}
        {pin.date && <time dateTime={pin.date}>{formatDate.format(new Date(pin.date))}</time>}
        {pin.detail && <p>{pin.detail}</p>}
        {pin.body && <p className={styles.excerpt}>{pin.body}</p>}
        {pin.tasks && <ul className={styles.checklist} data-board-scroll data-pin-control>
            {pin.tasks.map(task => <li key={task.id}>
                <label>
                    <input type="checkbox" checked={task.checked} disabled={!canCheck || busy}
                        onChange={event => onCheck(task.id, event.target.checked)} />
                    <span>{task.text}</span>
                </label>
            </li>)}
        </ul>}
        {!heading && <footer className={styles.pinFooter}>
            {assignees.length ? <span title={assignees.map(member => member.name).join(', ')}>
                {assignees.map(member => member.name).join(', ')}
            </span> : <span>{pin.creatorName ? `Pinned by ${pin.creatorName}` : ''}</span>}
            <button type="button" className={styles.commentsButton} data-pin-control onClick={onOpen}
                aria-label={`Comments on ${title} (${pin.commentCount})`}>
                <span className={styles.commentIcon} aria-hidden="true" />{pin.commentCount}
            </button>
        </footer>}
    </article>;
}

const moves = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

export default function VisualBoard({ room, members, revision }) {
    const path = `/rooms/${room.id}/visual-board`;
    const { result, error: loadError, refresh } = useBoardData(path, revision);
    const viewport = useRef(null);
    const camera = useBoardViewport(viewport);
    const initialized = useRef(false);
    const gesture = useRef(null);
    const draggedPin = useRef(null);
    const [filter, setFilter] = useState('all');
    const [editor, setEditor] = useState(null);
    const [openId, setOpenId] = useState(null);
    const [busy, setBusy] = useState(false);
    const [actionError, setActionError] = useState('');
    const [movement, setMovement] = useState(null);
    const pins = result?.pins || [];
    const opened = pins.find(pin => pin.id === openId);
    const visible = pins.filter(pin => matchesFilter(pin, filter));
    const { fitAll, view } = camera;

    useEffect(() => {
        if (!result || initialized.current) return;
        const frame = requestAnimationFrame(() => {
            initialized.current = true;
            fitAll(viewport.current);
        });
        return () => cancelAnimationFrame(frame);
    }, [result, fitAll]);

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

    function point(event) {
        const bounds = viewport.current.getBoundingClientRect();
        return {
            x: (event.clientX - bounds.left - view.x) / view.zoom,
            y: (event.clientY - bounds.top - view.y) / view.zoom,
        };
    }

    function moveHandlers(pin, position) {
        function cancel(event) {
            const active = gesture.current;
            if (active?.id !== event.pointerId || active.pinId !== pin.id) return;
            gesture.current = null;
            setMovement(null);
        }

        return {
            onPointerDown(event) {
                if (event.button !== 0 || event.isPrimary === false || gesture.current) return;
                draggedPin.current = null;
                if (busy || event.target.closest('[data-pin-control]')) return;
                // Capture on the actual hit target so a short press still clicks the title.
                event.target.setPointerCapture(event.pointerId);
                const start = point(event);
                gesture.current = {
                    id: event.pointerId, pinId: pin.id, position, start,
                    clientX: event.clientX, clientY: event.clientY, next: null,
                };
            },
            onPointerMove(event) {
                const active = gesture.current;
                if (active?.id !== event.pointerId || active.pinId !== pin.id) return;
                if (!active.next && Math.hypot(event.clientX - active.clientX, event.clientY - active.clientY) < 5) return;
                const current = point(event);
                active.next = clampPosition(active.position.x + current.x - active.start.x,
                    active.position.y + current.y - active.start.y);
                setMovement({ ...active.next, id: pin.id });
            },
            async onPointerUp(event) {
                const active = gesture.current;
                if (active?.id !== event.pointerId || active.pinId !== pin.id) return;
                gesture.current = null;
                if (active.next) {
                    draggedPin.current = pin.id;
                    await change(pin, 'PATCH', active.next);
                }
                setMovement(null);
            },
            onPointerCancel: cancel,
            onLostPointerCapture: cancel,
            onClickCapture(event) {
                if (draggedPin.current !== pin.id || event.detail === 0) return;
                draggedPin.current = null;
                event.preventDefault();
                event.stopPropagation();
            },
            onKeyDown(event) {
                const delta = moves[event.key];
                if (!delta || busy || gesture.current) return;
                event.preventDefault();
                const step = event.shiftKey ? 100 : 20;
                const next = clampPosition(position.x + delta[0] * step, position.y + delta[1] * step);
                change(pin, 'PATCH', next);
            },
        };
    }

    function newPin() {
        setEditor({ position: nextPinPosition(viewport.current, pins, view) });
    }

    return <section className={styles.panel} aria-label="Visual Board" data-felt-panel
        style={{ '--felt-x': `${view.x}px`, '--felt-y': `${view.y}px` }}>
        <div className={styles.topOverlay} data-board-overlay="top">
            <div className={styles.controlRow}>
                <div className={styles.filters} role="group" aria-label="Filter pins">
                    {filters.map(([value, label]) => <button key={value} type="button" aria-pressed={filter === value}
                        onClick={() => setFilter(value)}>{label}</button>)}
                </div>
                <select className={styles.compactFilter} aria-label="Filter pins" value={filter}
                    onChange={event => setFilter(event.target.value)}>
                    {filters.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
                <button type="button" className={`${styles.primary} ${styles.pinButton}`} disabled={!result} onClick={newPin}>+ Pin something</button>
            </div>
            {(loadError || actionError) && <p role="alert" className={styles.error}>
                {loadError || actionError}
                {loadError && <> <button type="button" onClick={refresh}>Retry</button></>}
            </p>}
        </div>
        <div ref={viewport} className={styles.canvas} role="region" aria-label="Visual Board canvas" tabIndex={0}
            aria-describedby="visual-board-controls" aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight"
            data-panning={camera.panning || undefined} {...camera.handlers}>
            <FeltSurface view={view} />
            <div className={styles.world} style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.zoom})` }}>
                {visible.map(pin => {
                    const isMoving = movement?.id === pin.id;
                    const position = isMoving ? movement : pinPosition(pin);
                    return <PinCard key={pin.id} pin={pin} position={position} room={room} members={members}
                        busy={busy} moving={isMoving} moveHandlers={moveHandlers(pin, position)}
                        onOpen={() => setOpenId(pin.id)} onEdit={() => setEditor({ pin })}
                        onRemove={() => {
                            const prompt = pin.commentCount
                                ? 'Unpin this card and remove its comments?'
                                : 'Unpin this card?';
                            if (window.confirm(prompt)) change(pin, 'DELETE');
                        }}
                        onCheck={(id, checked) => change(pin, 'PUT', { checked }, `/tasks/${id}`)} />;
                })}
            </div>
            {!result && !loadError && <p className={styles.boardStatus} role="status">Loading pins…</p>}
            {result && !visible.length && <p className={styles.boardStatus}>
                {pins.length ? 'No pins match this filter.' : 'Pin a note, a heading, or a room update to get started.'}
            </p>}
        </div>
        <div className={styles.bottomOverlay} data-board-overlay="bottom">
            <details className={styles.help} onKeyDown={event => {
                if (event.key === 'Escape') event.currentTarget.open = false;
            }} onBlur={event => {
                if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
            }}>
                <summary aria-label="Board controls" title="Board controls">?</summary>
                <div className={styles.guide} id="visual-board-controls">
                    <p>Drag the felt or use the arrow keys to pan.</p>
                    <p>Right-drag to brush the felt.</p>
                    <p>Drag a pin or its paper to move the card.</p>
                </div>
            </details>
            <div className={styles.viewControls} role="group" aria-label="Canvas zoom">
                <button type="button" aria-label="Zoom out" onClick={() => camera.zoomBy(1 / 1.25)}>−</button>
                <output aria-label="Zoom level">{view.zoom < 0.01 ? '<1' : Math.round(view.zoom * 100)}%</output>
                <button type="button" aria-label="Zoom in" onClick={() => camera.zoomBy(1.25)}>+</button>
                <button type="button" onClick={() => fitAll(viewport.current)}>Fit All</button>
            </div>
        </div>
        {editor && <PinEditor pin={editor.pin} position={editor.position} path={path} members={members}
            onClose={() => setEditor(null)} onSaved={() => {
                if (editor.position) {
                    setFilter('all');
                    camera.showPosition(editor.position);
                }
                setEditor(null);
                refresh();
            }} />}
        {opened && <PinDiscussion key={opened.id} pin={opened} room={room} members={members} revision={revision}
            path={path} onClose={() => setOpenId(null)} onChanged={refresh} />}
    </section>;
}
