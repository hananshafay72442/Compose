import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Modal from '../../components/Modal';
import { api } from '../../api';
import LibraryIcon from './LibraryIcon';
import { folderOptions, folderTrail } from './libraryFolders';
import styles from './ResourceLibrary.module.css';
import floating from '../rooms/MobileRoomActions.module.css';

export function FloatingLibraryActions({ busy, onFolder, onResource }) {
    const id = useId();
    const trigger = useRef(null);

    function openDialog(action) {
        trigger.current.popoverTargetElement.hidePopover();
        trigger.current.focus({ preventScroll: true });
        action();
    }

    return <div className={floating.floating} data-tab-swipe-ignore>
        <button type="button" ref={trigger} className={floating.toggle} popoverTarget={id}
            aria-label="Create a folder or add a resource" disabled={busy}>
            <svg className={floating.addIcon} width="28" height="28" viewBox="0 0 24 24" fill="none"
                stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <path d="M12 4v16M4 12h16" />
            </svg>
        </button>
        <div className={floating.menu} id={id} popover="auto" role="group" aria-label="Library actions">
            <button type="button" disabled={busy} onClick={() => openDialog(onFolder)}>
                <LibraryIcon name="folderAdd" />New folder
            </button>
            <button type="button" disabled={busy} onClick={() => openDialog(onResource)}>
                <LibraryIcon name="resourceAdd" />Add resource
            </button>
        </div>
    </div>;
}

export function LibraryItemMenu({ menu, busy, canMove, onClose, onAction }) {
    const ref = useRef(null);
    const [position, setPosition] = useState({ left: menu.x, top: menu.y });
    useLayoutEffect(() => {
        const bounds = ref.current.getBoundingClientRect();
        setPosition({ left: Math.max(8, Math.min(menu.x, innerWidth - bounds.width - 8)), top: Math.max(8, Math.min(menu.y, innerHeight - bounds.height - 8)) });
        ref.current.querySelector('button:not(:disabled)')?.focus({ preventScroll: true });
    }, [menu.x, menu.y]);
    useEffect(() => {
        const outside = event => { if (!ref.current?.contains(event.target)) onClose(); };
        const close = event => { if (event.key === 'Escape') { event.preventDefault(); onClose(); menu.anchor?.focus({ preventScroll: true }); } };
        const wheel = event => { if (!ref.current?.contains(event.target)) onClose(); };
        const resize = () => {
            const bounds = ref.current?.getBoundingClientRect();
            if (bounds) setPosition({ left: Math.max(8, Math.min(menu.x, innerWidth - bounds.width - 8)), top: Math.max(8, Math.min(menu.y, innerHeight - bounds.height - 8)) });
        };
        document.addEventListener('pointerdown', outside, true); document.addEventListener('keydown', close); window.addEventListener('wheel', wheel, { passive: true }); window.addEventListener('resize', resize);
        return () => { document.removeEventListener('pointerdown', outside, true); document.removeEventListener('keydown', close); window.removeEventListener('wheel', wheel); window.removeEventListener('resize', resize); };
    }, [menu, onClose]);
    const { item } = menu;
    const actions = [
        ...(item.kind === 'resource' && item.canManage ? [['edit', 'Edit', 'rename', busy]] : []),
        ...(item.canPin ? [['pin', item.pinned ? 'Unpin' : 'Pin', 'pin', busy]] : []),
        ...(item.canReview ? [['approve', 'Approve', 'check', busy], ['reject', 'Reject', 'close', busy]] : []),
        ['select', 'Select', 'select'],
        ['share', 'Share to group', 'share', !item.canShare],
        ['copy', 'Copy to…', 'copy', !item.canCopy],
        ['move', 'Move to…', 'move', !canMove],
        ...(item.kind === 'folder' ? [['rename', 'Rename', 'rename', !item.canManage]] : []),
        ['delete', 'Delete', 'trash', !item.canManage],
    ];
    return createPortal(<div ref={ref} className={styles.itemMenu} role="menu" aria-label={`${menu.item.name} actions`} style={position} onContextMenu={event => event.preventDefault()} onKeyDown={event => {
        const buttons = [...ref.current.querySelectorAll('button:not(:disabled)')]; const index = buttons.indexOf(document.activeElement);
        const target = event.key === 'ArrowDown' ? (index + 1) % buttons.length : event.key === 'ArrowUp' ? (index - 1 + buttons.length) % buttons.length : event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : null;
        if (target !== null) { event.preventDefault(); buttons[target].focus(); }
    }}>{actions.map(([action, label, icon, disabled]) => <button type="button" role="menuitem" key={action} disabled={disabled} data-danger={action === 'delete'} onClick={() => { onAction(action, menu.item); onClose(); menu.anchor?.focus({ preventScroll: true }); }}><LibraryIcon name={icon} size={17} />{label}</button>)}</div>, document.body);
}

export function LibraryOperationDialog({ room, operation, folders, onClose, onDone }) {
    const [destination, setDestination] = useState('');
    const [name, setName] = useState(operation.items[0].name);
    const [busy, setBusy] = useState(false), [error, setError] = useState('');
    const requestId = useRef(crypto.randomUUID());
    const { action, items } = operation;
    const selectedFolders = new Set(items.filter(item => item.kind === 'folder').map(item => item.id));
    const title = `${action[0].toUpperCase() + action.slice(1)} ${items.length === 1 ? items[0].kind === 'folder' ? 'folder' : 'resource' : `${items.length} items`}`;
    async function submit(event) {
        event.preventDefault(); if (busy) return;
        setBusy(true); setError('');
        try {
            const result = await api(`/room/${room.token}/library/operations`, { method: 'POST', body: {
                action, items: items.map(item => ({ kind: item.kind, id: item.id })), requestId: requestId.current,
                ...(action === 'rename' ? { name: name.trim() } : action === 'copy' || action === 'move' ? { destinationId: destination ? Number(destination) : null } : {}),
            } });
            onDone(result); onClose();
        } catch (failure) { setError(failure.message); setBusy(false); }
    }
    return <Modal title={title} busy={busy} onClose={onClose}>
        <form className={styles.form} onSubmit={submit}>
            <p className={styles.locationHint}>{items.length === 1 ? items[0].name : `${items.length} selected items`}</p>
            {(action === 'copy' || action === 'move') && <label>Destination folder<select disabled={busy} value={destination} onChange={event => { requestId.current = crypto.randomUUID(); setDestination(event.target.value); }}><option value="">Library root</option>{folderOptions(folders).map(folder => <option key={folder.id} value={folder.id} disabled={folderTrail(folder.id, folders).some(item => selectedFolders.has(item.id))}>{folder.path}</option>)}</select></label>}
            {action === 'rename' && <label>New name<input required disabled={busy} maxLength={items[0].kind === 'folder' ? 100 : 150} value={name} onChange={event => { requestId.current = crypto.randomUUID(); setName(event.target.value); }} /></label>}
            {action === 'delete' && <p className={styles.deleteHint}>This deletes the selected items{items.some(item => item.kind === 'folder') ? ' and everything inside selected folders' : ''}. Messages sharing these items will show them as unavailable. Other copies remain available.</p>}
            {error && <p role="alert" className={styles.error}>{error}</p>}
            <div className={styles.formActions}><button type="button" disabled={busy} onClick={onClose}>Cancel</button><button type="submit" disabled={busy} className={action === 'delete' ? styles.danger : styles.primary}>{busy ? 'Working…' : action === 'delete' ? 'Delete' : action === 'rename' ? 'Save name' : `${action === 'copy' ? 'Copy' : 'Move'} here`}</button></div>
        </form>
    </Modal>;
}
