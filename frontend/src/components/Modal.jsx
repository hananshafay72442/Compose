import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import styles from './Modal.module.css';

export default function Modal({ id, title, onClose, onKeyDown, busy = false, focusField = true, className, children }) {
    const dialog = useRef(null);
    const startedOutside = useRef(false);
    const headingId = useId();

    useEffect(() => {
        const element = dialog.current;
        const opener = document.activeElement;
        const previousOverflow = document.body.style.overflow;
        element.showModal();
        document.body.style.overflow = 'hidden';
        return () => {
            element.close();
            document.body.style.overflow = previousOverflow;
            if (opener?.isConnected) opener.focus({preventScroll:true});
        };
    }, []);

    useEffect(() => {
        const element=dialog.current;
        if (!element || !focusField) return;
        const field=[...element.querySelectorAll('input:not(:disabled):not([hidden]):not([type="hidden"]), textarea:not(:disabled), select:not(:disabled)')].find(node=>node.getClientRects().length && !node.closest('[inert],[hidden]'));
        // Opening a dialog must not summon a phone keyboard before the user taps a field.
        if (!window.matchMedia('(pointer: coarse)').matches) field?.focus({preventScroll:true});
    }, [focusField]);

    function outside(event) {
        if (event.target !== dialog.current) return false;
        const bounds = dialog.current.getBoundingClientRect();
        return event.clientX < bounds.left || event.clientX > bounds.right
            || event.clientY < bounds.top || event.clientY > bounds.bottom;
    }

    return createPortal(
        <dialog ref={dialog} id={id} className={className ? styles.dialog + " " + className : styles.dialog} aria-modal="true" aria-labelledby={headingId}
            onKeyDown={onKeyDown}
            onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}
            onPointerDown={event => { startedOutside.current = outside(event); }}
            onClick={event => { if (!busy && startedOutside.current && outside(event)) onClose(); }}>
            <div className={styles.heading}>
                <h2 id={headingId}>{title}</h2>
                <button type="button" className={styles.closeButton} aria-label="Close popup" disabled={busy} onClick={onClose}>×</button>
            </div>
            {children}
        </dialog>,
        document.body
    );
}
