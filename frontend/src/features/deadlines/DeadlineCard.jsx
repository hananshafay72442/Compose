import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router';
import DeadlineCountdown from './DeadlineCountdown';
import { deadlineLabels, deadlineSource } from './deadlinePresentation';
import styles from './Deadlines.module.css';
import countdownStyles from './DeadlineCountdown.module.css';

function ActionsMenu({ position, label, children, onClose, anchor }) {
    const menu = useRef(null);
    useLayoutEffect(() => {
        const node = menu.current;
        const bounds = node.getBoundingClientRect();
        node.style.left = Math.max(8, Math.min(position.x, innerWidth - bounds.width - 8)) + 'px';
        node.style.top = Math.max(8, Math.min(position.y, innerHeight - bounds.height - 8)) + 'px';
        node.querySelector('[role="menuitem"]:not(:disabled)')?.focus();
    }, [position]);
    useEffect(() => {
        const outside = event => { if (!menu.current?.contains(event.target) && !anchor.current?.contains(event.target)) onClose(false); };
        const dismiss = event => { if (!menu.current?.contains(event.target)) onClose(false); };
        document.addEventListener('pointerdown', outside);
        document.addEventListener('scroll', dismiss, true);
        window.addEventListener('resize', dismiss);
        return () => {
            document.removeEventListener('pointerdown', outside);
            document.removeEventListener('scroll', dismiss, true);
            window.removeEventListener('resize', dismiss);
        };
    }, [onClose, anchor]);
    function keyboard(event) {
        const items = [...menu.current.querySelectorAll('[role="menuitem"]:not(:disabled)')];
        const index = items.indexOf(document.activeElement);
        if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); onClose(true); }
        else if (event.key === 'Tab') onClose(true);
        else if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
            event.preventDefault();
            const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1
                : (index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
            items[next]?.focus();
        }
    }
    return createPortal(<div ref={menu} id={position.id} className={styles.actionMenu} role="menu"
        aria-label={label} onKeyDown={keyboard} style={{ left: position.x, top: position.y }}>{children}</div>, document.body);
}

export default function DeadlineCard({ row, timing, state, grouped, global, readOnly, busy, focused,
    onEdit, onRemove, onComplete, onCompleteRoom, now }) {
    const [menu, setMenu] = useState(null);
    const [pendingCompletion, setPendingCompletion] = useState(null);
    const trigger = useRef(null);
    const card = useRef(null);
    const id = useId();
    useEffect(() => {
        if (focused) card.current?.scrollIntoView({ block: 'center' });
    }, [focused]);
    const { provider, name } = deadlineSource(row);
    const canEdit = !readOnly && row.canEdit;
    const canComplete = !readOnly && row.canComplete;
    const expandable = Boolean(row.description);
    const Card = expandable ? 'details' : 'div';
    const Summary = expandable ? 'summary' : 'div';
    const close = restore => {
        setMenu(null);
        if (restore) trigger.current?.focus();
    };
    function open(x, y) { if (!busy) setMenu({ x, y, id }); }
    function action(callback) { close(true); callback(); }
    function context(event) {
        if (busy || event.target.closest('a, input')) return;
        event.preventDefault();
        open(event.clientX, event.clientY);
    }
    return <article ref={card} className={`${styles.card} ${countdownStyles.tone}`} data-state={state}
        data-all-day={Boolean(row.dueDate)} data-deadline-id={row.id} onContextMenu={context}
        onKeyDown={event => {
            if (event.key === 'ContextMenu' || event.shiftKey && event.key === 'F10') {
                event.preventDefault();
                const bounds = trigger.current.getBoundingClientRect();
                open(bounds.right - 210, bounds.bottom + 4);
            }
        }}>
        <div className={styles.cardRow}>
            <label className={styles.completionControl}>
                <input type="checkbox" checked={pendingCompletion ?? Boolean(row.completed)} disabled={busy || pendingCompletion !== null || !canComplete}
                    title={row.submitted ? 'Submitted on your university platform' : undefined}
                    aria-label={`${row.completed ? 'Reopen' : 'Mark done'}: ${row.title}`}
                    onChange={async event => {
                        setPendingCompletion(event.target.checked);
                        try { await onComplete(row); }
                        finally { setPendingCompletion(null); }
                    }} />
            </label>
            <Card className={styles.cardDisclosure} open={expandable && focused || undefined}>
                <Summary className={styles.cardSummary}>
                    <span className={styles.itemContent}>
                        <strong>{row.title}</strong>
                        {row.submitted && <span className={styles.submitted}>Submitted on university platform</span>}
                        {global && (provider || name) && <span className={styles.origin}>
                            <span>{provider && <><b>{provider}</b>{name && ' · '}</>}{name}</span>
                        </span>}
                        {expandable && <span className={styles.detailsHint}>Details <svg className={styles.chevron} viewBox="0 0 20 20" aria-hidden="true"><path d="m6 8 4 4 4-4" /></svg></span>}
                    </span>
                    <span className={styles.schedule}>
                        {!row.dueDate && <DeadlineCountdown remaining={timing.timestamp - now} state={state} />}
                        <span className={styles.dueDate}>
                            {!grouped && (state === 'today' || state === 'tomorrow') && <span className={styles.dueLabel}>{deadlineLabels[state]}</span>}
                            <time className={styles.when} dateTime={row.dueDate || row.dueAt}><span>{timing.date}</span><span>{timing.time}</span></time>
                        </span>
                    </span>
                </Summary>
                {expandable && <div className={styles.details}><p>{row.description}</p></div>}
            </Card>
            <button ref={trigger} type="button" className={styles.moreButton} aria-label={`Actions for ${row.title}`}
                aria-haspopup="menu" aria-expanded={Boolean(menu)} aria-controls={menu ? id : undefined} disabled={busy}
                onClick={() => {
                    if (menu) close(false);
                    else {
                        const bounds = trigger.current.getBoundingClientRect();
                        open(bounds.right - 210, bounds.bottom + 4);
                    }
                }}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="19" cy="12" r="1.8" /></svg>
            </button>
        </div>
        {menu && <ActionsMenu position={menu} label={`Actions for ${row.title}`} onClose={close} anchor={trigger}>
            {canComplete && <button type="button" role="menuitem" onClick={() => action(() => onComplete(row))}>{row.completed ? 'Reopen for me' : 'Mark done for me'}</button>}
            {canEdit && <>
                <button type="button" role="menuitem" onClick={() => action(() => onEdit(row))}>Edit deadline</button>
                <button type="button" role="menuitem" onClick={() => action(() => onCompleteRoom(row))}>{row.roomCompleted ? 'Reopen for room' : 'Complete for room'}</button>
            </>}
            {row.url && <a role="menuitem" href={row.url} target="_blank" rel="noreferrer" onClick={() => close(true)}>Open university platform ↗</a>}
            <Link role="menuitem" to="/dashboard/calendar" onClick={() => close(false)}>Open calendar</Link>
            {canEdit && <button type="button" role="menuitem" className={styles.destructive} onClick={() => action(() => onRemove(row))}>Delete deadline</button>}
        </ActionsMenu>}
    </article>;
}
