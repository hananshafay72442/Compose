import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

const reactions = [['👍', 'Like'], ['❤️', 'Love'], ['😂', 'Laugh'], ['😮', 'Surprised'], ['😢', 'Sad'], ['🙏', 'Thanks']];

export default function MessageContextMenu({ menu, canDelete, canReply, canReport, canManage, onClose, onReply, onDelete, onReport, onQuestion, onLink, onEdit, onCopy, onReact, onForward, onSelect, onPin, pinned, pinning }) {
  const ref = useRef(null);
  const [position, setPosition] = useState({ left: menu.x, top: menu.y });

  useLayoutEffect(() => {
    const element = ref.current;
    const bounds = element.getBoundingClientRect();
    setPosition({ left: Math.max(8, Math.min(menu.x, window.innerWidth - (bounds.width || 190) - 8)),
      top: Math.max(8, Math.min(menu.y, window.innerHeight - (bounds.height || (canDelete ? 90 : 52)) - 8)) });
    (element.querySelector('button:not(:disabled)') || element).focus({ preventScroll: true });
    return () => {
      if (element.contains(document.activeElement) && menu.anchor?.isConnected) menu.anchor.focus({ preventScroll: true });
    };
  }, [menu, canDelete]);

  useEffect(() => {
    const element = ref.current;
    const outside = event => { if (!element.contains(event.target)) onClose(); };
    document.addEventListener('pointerdown', outside, true);
    window.addEventListener('resize', onClose);
    const scroll = event => { if (!element.contains(event.target)) onClose(); };
    window.addEventListener('scroll', scroll, true);
    return () => {
      document.removeEventListener('pointerdown', outside, true);
      window.removeEventListener('resize', onClose);
      window.removeEventListener('scroll', scroll, true);
    };
  }, [menu, onClose]);

  function keyDown(event) {
    if (event.key === 'Escape' || event.key === 'Tab') { event.preventDefault(); event.stopPropagation(); onClose(); return; }
    const buttons = [...ref.current.querySelectorAll('button:not(:disabled)')];
    if (!buttons.length) return;
    const index = buttons.indexOf(document.activeElement);
    let next;
    if ((event.key === 'ArrowDown' || event.key === 'ArrowRight')) next = (index + 1) % buttons.length;
    if ((event.key === 'ArrowUp' || event.key === 'ArrowLeft')) next = (index - 1 + buttons.length) % buttons.length;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = buttons.length - 1;
    if (next !== undefined) { event.preventDefault(); buttons[next].focus(); }
  }

  return createPortal(<div className="rm-message-popover" ref={ref} aria-label="Message actions" tabIndex={-1}
    style={position} onKeyDown={keyDown} onContextMenu={event => event.preventDefault()}>
    {onReact && <div className="rm-reaction-picker" role="group" aria-label="Reactions">{reactions.map(([emoji, label]) =>
      <button type="button" key={emoji} aria-label={`React: ${label}`}
        onClick={() => { onReact(menu.message, emoji); onClose(); }}>{emoji}</button>)}</div>}
    <div className="rm-message-menu" role="menu" aria-label="Message actions">
    <button type="button" role="menuitem" disabled={!canReply} onClick={() => { onReply(menu.message); onClose(); }}>Reply</button>
    {onPin && <button type="button" role="menuitem" disabled={pinning}
      onClick={() => { onPin(menu.message.id, !pinned); onClose(); }}>{pinned ? 'Unpin message' : 'Pin message'}</button>}
    {onEdit && <button type="button" role="menuitem" onClick={() => { onEdit(menu.message); onClose(); }}>Edit</button>}
    {(menu.message.body || menu.message.source?.title) && <button type="button" role="menuitem" onClick={() => { onCopy(menu.message.body || menu.message.source.title); onClose(); }}>Copy text</button>}
    {onForward && ['text', 'share'].includes(menu.message.kind) && <button type="button" role="menuitem"
      onClick={() => { onForward(menu.message); onClose(); }}>Forward</button>}
    <button type="button" role="menuitem" onClick={() => { onSelect(menu.message); onClose(); }}>Select</button>
    {canReport && <button type="button" role="menuitem" onClick={() => { onReport(menu.message); onClose(); }}>Report</button>}
    {canManage && <>
      <button type="button" role="menuitem" onClick={() => { onQuestion(menu.message); onClose(); }}>
        {menu.message.question ? (menu.message.resolved ? 'Reopen question' : 'Resolve question') : 'Mark as question'}
      </button>
      {menu.message.kind !== 'share' && <button type="button" role="menuitem" onClick={() => { onLink(menu.message); onClose(); }}>Link to room work</button>}
    </>}
    {canDelete && <button type="button" role="menuitem" className="rm-menu-delete" onClick={() => { onDelete(menu.message.id); onClose(); }}>Delete</button>}
    </div>
  </div>, document.body);
}
