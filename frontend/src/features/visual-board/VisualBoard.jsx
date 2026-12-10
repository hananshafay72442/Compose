import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import Modal from '../../components/Modal';
import AddIcon from '../../components/icons/AddIcon';
import { api } from '../../api';
import BoardArrows from './BoardArrows';
import BoardThreads from './BoardThreads';
import FeltSurface from './FeltSurface';
import PinDiscussion from './PinDiscussion';
import PinEditor from './PinEditor';
import { colors, kinds, pinTitle, sourceKinds, whiteboardCardColor } from './boardOptions';
import { clampPosition, nextPinPosition, pinPosition } from './boardLayout';
import { saveBoardPng } from './saveBoardPng';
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
    if (filter === 'updates') return ['announcement', 'event', 'deadline', 'task', 'video-note', 'document', 'resource'].includes(pin.kind);
    return pin.kind === filter;
};
const formatDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

const pinTextFields = {
    title: { label: 'Title', maxLength: 150, required: true },
    body: { label: 'Description', maxLength: 2000 },
    group: { label: 'Heading', maxLength: 60 },
    subheading: { label: 'Subheading', maxLength: 60 },
};

function InlinePinText({ field, value, active, busy, onStart, onCancel, onSave }) {
    const { label, maxLength, required } = pinTextFields[field];
    if (!active) {
        return <button type="button" className={styles.inlineText} data-pin-control
            title={`Double-click to edit ${label.toLowerCase()}`}
            aria-label={`Edit ${label.toLowerCase()}: ${value}`}
            onClick={event => { if (!event.detail && !busy) onStart(field); }}
            onDoubleClick={() => { if (!busy) onStart(field); }}>{value}</button>;
    }

    const inputProps = { name: 'value', 'aria-label': label, defaultValue: value, maxLength, required, autoFocus: true };
    return <form className={styles.inlineEditor} data-pin-control
        onKeyDown={event => {
            if (event.key === 'Escape' && !busy) {
                event.stopPropagation();
                onCancel();
            }
        }}
        onSubmit={async event => {
            event.preventDefault();
            if (busy) return;
            const next = new FormData(event.currentTarget).get('value').trim();
            if (next === value || await onSave(field, next)) onCancel();
        }}>
        {field === 'body' ? <textarea {...inputProps} rows={3} data-board-scroll readOnly={busy} />
            : <input {...inputProps} readOnly={busy} />}
        <div>
            <button type="submit" disabled={busy}>Save</button>
            <button type="button" disabled={busy} onClick={onCancel}>Cancel</button>
        </div>
    </form>;
}

function PinCard({ pin, position, room, members, busy, moving, moveHandlers, observePin, connectionName, onOpen, onEdit, onRemove, onCheck,
    onEditText, onConnect, selected, removableThreads, onRemoveThread, onLabelThread }) {
    const menu = useRef(null);
    const [activeField, setActiveField] = useState(null);
    const assignees = (pin.assigneeIds || []).map(id => members.find(member => member.id === id)).filter(Boolean);
    const canCheck = !room.archived && (pin.canEdit || assignees.some(member => member.id === room.userId));
    const title = pinTitle(pin);
    const heading = pin.kind === 'heading';
    const { onKeyDown: moveWithKeyboard, ...dragHandlers } = moveHandlers;
    const movable = !room.archived && pin.canEdit && !onConnect;
    const hasActions = !room.archived && (pin.canEdit || removableThreads?.length) && !onConnect;
    const canEditText = !room.archived && pin.canEditText && !onConnect;
    const customPin = !sourceKinds.includes(pin.kind);

    function inlineText(field, value) {
        return <InlinePinText field={field} value={value} active={activeField === field} busy={busy}
            onStart={setActiveField} onCancel={() => setActiveField(null)} onSave={onEditText} />;
    }

    function action(callback) {
        menu.current.open = false;
        callback();
    }

    return <article ref={observePin} className={styles.pin} data-pin-id={pin.id} data-kind={pin.kind}
        data-color={pin.color} data-moving={moving || undefined} data-movable={movable && !busy || undefined}
        style={{ left: position.x, top: position.y, '--whiteboard-paper': whiteboardCardColor(pin.color) }}
        {...(movable ? dragHandlers : {})}
        onContextMenu={event => {
            if (!hasActions || event.target.closest('input, textarea')) return;
            event.preventDefault();
            menu.current.open = true;
            menu.current.querySelector('summary').focus();
        }}>
        {onConnect ? <button type="button" className={styles.pushpin} aria-label={`Connect ${title}`}
            aria-pressed={selected} aria-disabled={busy} onClick={onConnect} />
        : movable ? <button type="button" className={styles.pushpin} aria-label={`Move ${title}`}
            title="Drag the pin or paper, or use the arrow keys" aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight"
            aria-disabled={busy} onKeyDown={moveWithKeyboard} /> : <span className={styles.pushpin} aria-hidden="true" />}
        {hasActions && <details ref={menu} className={styles.actions} data-pin-control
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
            <div data-board-scroll>
                {pin.canEdit && <>
                    {canEditText && <button type="button" disabled={busy} onClick={() => action(onEdit)}>Edit pin</button>}
                    <button type="button" disabled={busy} onClick={() => action(onRemove)}>Unpin</button>
                </>}
                {removableThreads?.map(({ id, title, label }) => <div key={id}>
                    <button type="button" disabled={busy}
                        onClick={() => action(() => onLabelThread({ id, title, label }))}>Label {connectionName} to {title}</button>
                    <button type="button" disabled={busy}
                    onClick={() => {
                        action(() => onRemoveThread(id));
                        menu.current.querySelector('summary').focus();
                    }}>Remove {connectionName} to {title}</button></div>)}
            </div>
        </details>}
        {(!heading || pin.group) && <div className={styles.kind}>
            {!heading && <span>{kinds[pin.kind]}</span>}
            {pin.group && (canEditText ? inlineText('group', pin.group) : <span>{pin.group}</span>)}
            {pin.subheading && (canEditText ? inlineText('subheading', pin.subheading) : <span>{pin.subheading}</span>)}
        </div>}
        {pin.image && <img className={styles.attachmentImage} src={pin.url} alt="" loading="lazy" draggable={false}
            onError={event => { event.currentTarget.hidden = true; }} />}
        {canEditText && customPin && activeField === 'title' ? inlineText('title', title) : <h3>
            {canEditText && customPin ? inlineText('title', title)
                : heading && !onConnect ? title : <button type="button" onClick={onConnect || onOpen}>{title}</button>}
        </h3>}
        {pin.unavailable && <p>The original room item is no longer available.</p>}
        {pin.date && <time dateTime={pin.date}>{formatDate.format(new Date(pin.date))}</time>}
        {pin.detail && <p className={styles.description}>{pin.detail}</p>}
        {pin.body && (canEditText && customPin
            ? <div className={styles.description} data-pin-control>{inlineText('body', pin.body)}</div>
            : <p className={styles.description}>{pin.body}</p>)}
        {pin.tasks && <ul className={styles.checklist} data-board-scroll data-pin-control>
            {pin.tasks.map(task => <li key={task.id}>
                <label>
                    <input type="checkbox" checked={task.checked} disabled={!canCheck || busy || !!onConnect}
                        onChange={event => onCheck(task.id, event.target.checked)} />
                    <span>{task.text}</span>
                </label>
            </li>)}
        </ul>}
        {!heading && <footer className={styles.pinFooter}>
            {assignees.length ? <span title={assignees.map(member => member.name).join(', ')}>
                {assignees.map(member => member.name).join(', ')}
            </span> : <span>{pin.creatorName ? `Pinned by ${pin.creatorName}` : ''}</span>}
            <button type="button" className={styles.commentsButton} data-pin-control onClick={onOpen} disabled={!!onConnect}
                aria-label={`Comments on ${title} (${pin.commentCount})`}>
                <span className={styles.commentIcon} aria-hidden="true" />{pin.commentCount}
            </button>
        </footer>}
    </article>;
}

const moves = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
const appearances = [['felt', 'Felt'], ['whiteboard', 'Whiteboard']];

function readAppearance(key) {
    try {
        return localStorage.getItem(key) === 'whiteboard' ? 'whiteboard' : 'felt';
    } catch {
        return 'felt';
    }
}

function usePinHeights() {
    const [heights, setHeights] = useState(() => new Map());
    const observer = useRef(null);
    const observePin = useCallback(node => {
        observer.current ??= new ResizeObserver(entries => {
            const sizes = entries.map(({ target }) => [Number(target.dataset.pinId), target.offsetHeight]);
            setHeights(current => new Map([...current, ...sizes]));
        });
        const current = observer.current;
        current.observe(node, { box: 'border-box' });
        return () => current.unobserve(node);
    }, []);
    return [heights, observePin];
}

export default function VisualBoard({ room, members, revision }) {
    const [params, setParams] = useSearchParams();
    const focusedId = Number(params.get('pin'));
    const path = `/rooms/${room.id}/visual-board`;
    const { result, error: loadError, refresh } = useBoardData(path, revision);
    const viewport = useRef(null);
    const camera = useBoardViewport(viewport);
    const initialized = useRef(false);
    const gesture = useRef(null);
    const draggedPin = useRef(null);
    const appearanceKey = `compose.visual-board-appearance:${room.userId}`;
    const [appearance, setAppearance] = useState(() => readAppearance(appearanceKey));
    const whiteboard = appearance === 'whiteboard';
    const connectionName = whiteboard ? 'connection' : 'thread';
    const [heights, observePin] = usePinHeights();
    const [filter, setFilter] = useState('all');
    const [search, setSearch] = useState('');
    const [group, setGroup] = useState('');
    const [subheading, setSubheading] = useState('');
    const [exporting, setExporting] = useState(false);
    const [labelEditor, setLabelEditor] = useState(null);
    const [editor, setEditor] = useState(null);
    const [openId, setOpenId] = useState(null);
    const [busy, setBusy] = useState(false);
    const [actionError, setActionError] = useState('');
    const [movement, setMovement] = useState(null);
    const [threadMode, setThreading] = useState(false);
    const threading = !room.archived && threadMode;
    const [startId, setStartId] = useState(null);
    const [looseEnd, setLooseEnd] = useState(null);
    const threadTool = useRef(null);
    const pins = result?.pins || [];
    const threads = result?.threads || [];
    const opened = pins.find(pin => pin.id === (openId || focusedId));
    const startPin = pins.find(pin => pin.id === startId);
    const groups = [...new Set(pins.map(pin => pin.group).filter(Boolean))].sort();
    const heading = groups.includes(group) ? group : '';
    const subheadings = [...new Set(pins.filter(pin => pin.group === heading).map(pin => pin.subheading).filter(Boolean))].sort();
    const selectedSubheading = subheadings.includes(subheading) ? subheading : '';
    const term = search.trim().toLocaleLowerCase();
    const visible = pins.filter(pin => matchesFilter(pin, filter) && (!heading || pin.group === heading)
        && (!selectedSubheading || pin.subheading === selectedSubheading)
        && (!term || [pinTitle(pin), pin.body, pin.group, pin.subheading, ...(pin.tasks || []).map(task => task.text)]
            .filter(Boolean).join(' ').toLocaleLowerCase().includes(term)));
    const positions = new Map(visible.map(pin => [pin.id, movement?.id === pin.id ? movement : pinPosition(pin)]));
    const pinsMeasured = visible.every(pin => heights.has(pin.id));
    const titles = new Map(pins.map(pin => [pin.id, pinTitle(pin)]));
    const removable = new Map();
    for (const { id, label, pinIds: [a, b], canRemove } of threads) {
        if (!canRemove || !titles.has(a) || !titles.has(b)) continue;
        for (const [pinId, otherId] of [[a, b], [b, a]]) {
            if (!removable.has(pinId)) removable.set(pinId, []);
            removable.get(pinId).push({ id, label, title: titles.get(otherId) });
        }
    }
    const { fitAll, view } = camera;

    useEffect(() => {
        if (!result || !pinsMeasured || initialized.current) return;
        const frame = requestAnimationFrame(() => {
            initialized.current = true;
            fitAll(viewport.current);
        });
        return () => cancelAnimationFrame(frame);
    }, [result, pinsMeasured, fitAll]);

    async function updateBoard(endpoint, method, body) {
        setBusy(true);
        setActionError('');
        try {
            await api(`${path}${endpoint}`, { method, body });
            await refresh();
            return true;
        } catch (err) {
            setActionError(err.message);
        } finally {
            setBusy(false);
        }
        return false;
    }

    function change(pin, method, body, suffix = '') {
        return updateBoard(`/${pin.id}${suffix}`, method, body);
    }

    function stopThread() {
        setThreading(false);
        setStartId(null);
        setLooseEnd(null);
    }

    function toggleThread() {
        if (threading) {
            stopThread();
            return;
        }
        setActionError('');
        setFilter('all');
        setThreading(true);
    }

    function chooseFilter(value) {
        stopThread();
        setFilter(value);
    }

    function changeAppearance(value) {
        setAppearance(value);
        try {
            localStorage.setItem(appearanceKey, value);
        } catch {
            // Keep the current view usable when browser storage is unavailable.
        }
    }

    async function connectPin(id) {
        if (busy) return;
        if (!startPin || startPin.id === id) {
            setActionError('');
            setStartId(startPin ? null : id);
            setLooseEnd(null);
            return;
        }
        const saved = await updateBoard('/threads', 'POST', { fromPinId: startPin.id, toPinId: id });
        if (saved) {
            stopThread();
            threadTool.current?.focus();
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
        stopThread();
        setEditor({ position: nextPinPosition(viewport.current, pins, view), heading, subheading: selectedSubheading });
    }

    async function exportPins() {
        setExporting(true);
        setActionError('');
        try {
            await saveBoardPng({ pins: visible, positions, threads, heading, subheading: selectedSubheading, appearance });
        } catch (err) {
            setActionError(err.message);
        } finally {
            setExporting(false);
        }
    }

    return <section className={styles.panel} aria-label="Visual Board" data-felt-panel data-appearance={appearance}
        style={{ '--felt-x': `${view.x}px`, '--felt-y': `${view.y}px` }}
        onKeyDown={event => {
            if (event.key === 'Escape' && threading && !busy) {
                stopThread();
                threadTool.current?.focus();
            }
        }}>
        <div className={styles.topOverlay} data-board-overlay="top">
            <div className={styles.controlRow}>
                <div className={styles.filters} role="group" aria-label="Filter pins">
                    {filters.map(([value, label]) => <button key={value} type="button" aria-pressed={filter === value}
                        onClick={() => chooseFilter(value)}>{label}</button>)}
                </div>
                <select className={styles.compactFilter} aria-label="Filter pins" value={filter}
                    onChange={event => chooseFilter(event.target.value)}>
                    {filters.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
                <div className={styles.pinTools}>
                    <button type="button" className={styles.savePng} disabled={!visible.length || exporting || !!movement}
                        onClick={exportPins}>{exporting ? 'Saving…' : 'Save PNG'}</button>
                    <button type="button" ref={threadTool} className={styles.threadTool} aria-pressed={threading}
                        disabled={room.archived || (!threading && pins.length < 2)} aria-disabled={busy}
                        onClick={() => { if (!busy) toggleThread(); }}>{whiteboard ? 'Connect' : 'Thread'}</button>
                    <button type="button" className={`${styles.primary} ${styles.pinButton}`} aria-label="Pin something"
                        disabled={room.archived || !result} onClick={newPin}>
                        <AddIcon size={18} />
                        <span>Pin<span className={styles.pinButtonDetail}> something</span></span>
                    </button>
                </div>
            </div>
            <details className={styles.boardSearch}>
                <summary>Find pins</summary>
                <label>Search pins<input type="search" value={search} onChange={event => {
                    stopThread(); setSearch(event.target.value);
                }} /></label>
                <label>Heading<select value={heading} onChange={event => {
                    stopThread(); setGroup(event.target.value); setSubheading('');
                }}><option value="">All groups</option>{groups.map(name => <option key={name}>{name}</option>)}</select></label>
                {heading && <label>Subheading<select value={selectedSubheading} onChange={event => {
                    stopThread(); setSubheading(event.target.value);
                }}><option value="">All subheadings</option>{subheadings.map(name => <option key={name}>{name}</option>)}</select></label>}
                <button type="button" onClick={() => fitAll(viewport.current)}>Fit results</button>
            </details>
            {threading && <p className={styles.threadStatus} role="status">
                {startPin ? `Choose a second pin to connect to ${pinTitle(startPin)}.` : 'Choose the first pin.'}
            </p>}
            {(loadError || actionError) && <p role="alert" className={styles.error}>
                {loadError || actionError}
                {loadError && <> <button type="button" onClick={refresh}>Retry</button></>}
            </p>}
        </div>
        <div ref={viewport} className={styles.canvas} role="region" aria-label="Visual Board canvas" tabIndex={0}
            aria-describedby="visual-board-controls" aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight"
            data-panning={camera.panning || undefined} data-threading={threading || undefined} {...camera.handlers}
            onPointerMove={event => {
                camera.handlers.onPointerMove(event);
                if (startPin && !busy && !camera.panning && event.pointerType === 'mouse' && !event.buttons) {
                    setLooseEnd(point(event));
                }
            }}
            onPointerLeave={() => { if (looseEnd) setLooseEnd(null); }}>
            <FeltSurface view={view} enabled={!whiteboard} />
            <div className={styles.world} style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.zoom})` }}>
                {visible.map(pin => {
                    const position = positions.get(pin.id);
                    return <PinCard key={pin.id} pin={pin} position={position} room={room} members={members}
                        observePin={observePin} connectionName={connectionName}
                        busy={busy} moving={movement?.id === pin.id} moveHandlers={moveHandlers(pin, position)}
                        onConnect={threading ? () => connectPin(pin.id) : undefined} selected={startPin?.id === pin.id}
                        removableThreads={removable.get(pin.id)}
                        onRemoveThread={id => updateBoard(`/threads/${id}`, 'DELETE')}
                        onLabelThread={setLabelEditor}
                        onOpen={() => setOpenId(pin.id)} onEdit={() => setEditor({ pin })}
                        onEditText={(field, value) => change(pin, 'PATCH',
                            field === 'group' || field === 'subheading' ? { [field]: value } : { text: { field, value } })}
                        onRemove={() => {
                            const prompt = pin.commentCount
                                ? 'Unpin this card and remove its comments?'
                                : 'Unpin this card?';
                            if (window.confirm(prompt)) change(pin, 'DELETE');
                        }}
                        onCheck={(id, checked) => change(pin, 'PUT', { checked }, `/tasks/${id}`)} />;
                })}
                <BoardThreads threads={threads} positions={positions} firstPin={threading ? startPin?.id : null}
                    looseEnd={camera.panning ? null : looseEnd} />
                <BoardArrows threads={threads} positions={positions} heights={heights} firstPin={threading ? startPin?.id : null}
                    looseEnd={camera.panning ? null : looseEnd} />
            </div>
            {!result && !loadError && <p className={styles.boardStatus} data-startup-pending="true" role="status">Loading pins…</p>}
            {result && !visible.length && <div className={styles.boardStatus}>
                <strong>{pins.length ? 'No matching pins' : 'Start your visual board'}</strong>
                <p>{pins.length ? 'Clear your search and filters to see all pins.'
                    : room.archived ? 'This board has no pins.' : 'Pin a note, link, or room update to give your group a place to start.'}</p>
                {pins.length ? <button type="button" className={styles.primary} onClick={() => {
                    chooseFilter('all'); setSearch(''); setGroup(''); setSubheading('');
                }}>Clear filters</button> : !room.archived && <button type="button" className={styles.primary} onClick={newPin}>
                    Add the first pin
                </button>}
            </div>}
        </div>
        <div className={styles.bottomOverlay} data-board-overlay="bottom">
            <div className={styles.appearanceTools}>
                <details className={styles.help} onKeyDown={event => {
                    if (event.key === 'Escape') event.currentTarget.open = false;
                }} onBlur={event => {
                    if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
                }}>
                    <summary aria-label="Board controls" title="Board controls">?</summary>
                    <div className={styles.guide} id="visual-board-controls">
                        <p>Drag the background or use the arrow keys to pan.</p>
                        {!whiteboard && <p>Right-drag to brush the felt.</p>}
                        <p>Drag a card to move it.</p>
                        <p>Choose {whiteboard ? 'Connect' : 'Thread'} and select two pins.</p>
                    </div>
                </details>
                <div className={styles.appearanceSwitch} role="group" aria-label="Board appearance" title="Change your board appearance">
                    {appearances.map(([value, label]) => <button key={value} type="button" data-look={value}
                        aria-pressed={appearance === value} onClick={() => changeAppearance(value)}>{label}</button>)}
                </div>
            </div>
            <div className={styles.viewControls} role="group" aria-label="Canvas zoom">
                <button type="button" aria-label="Zoom out" onClick={() => camera.zoomBy(1 / 1.25)}>−</button>
                <output aria-label="Zoom level">{view.zoom < 0.01 ? '<1' : Math.round(view.zoom * 100)}%</output>
                <button type="button" aria-label="Zoom in" onClick={() => camera.zoomBy(1.25)}>+</button>
                <button type="button" onClick={() => fitAll(viewport.current)}>Fit All</button>
            </div>
        </div>
        {editor && !room.archived && <PinEditor pin={editor.pin} position={editor.position} heading={editor.heading}
            whiteboard={whiteboard} suggestedColor={whiteboard ? colors[pins.length % colors.length][0] : 'lavender'}
            subheading={editor.subheading} path={path} members={members}
            onClose={() => setEditor(null)} onSaved={() => {
                if (editor.position) {
                    setFilter('all');
                    camera.showPosition(editor.position);
                }
                setEditor(null);
                refresh();
            }} />}
        {labelEditor && !room.archived && <Modal title={`Label ${connectionName}`} busy={busy} onClose={() => setLabelEditor(null)}>
            <form className={styles.editor} onSubmit={async event => {
                event.preventDefault();
                const label = new FormData(event.currentTarget).get('label');
                if (await updateBoard(`/threads/${labelEditor.id}`, 'PATCH', { label })) setLabelEditor(null);
            }}>
                <label>Connection to {labelEditor.title}<input name="label" maxLength={60} defaultValue={labelEditor.label || ''} /></label>
                {actionError && <p role="alert">{actionError}</p>}
                <button type="submit" className={styles.primary} disabled={busy}>Save label</button>
            </form>
        </Modal>}
        {opened && <PinDiscussion key={opened.id} pin={opened} room={room} members={members} revision={revision}
            path={path} onClose={() => {
                setOpenId(null);
                if (focusedId) setParams(current => { current.delete('pin'); return current; }, { replace: true });
            }} onChanged={refresh} />}
    </section>;
}
