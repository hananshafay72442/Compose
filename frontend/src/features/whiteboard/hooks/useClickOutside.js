import { useEffect } from 'react';

/**
 * Calls `onOutside` when the user clicks outside `ref` or presses Escape.
 */
export function useClickOutside(ref, onOutside, enabled = true) {
  useEffect(() => {
    if (!enabled) return undefined;

    function handlePointerDown(event) {
      if (!ref.current || ref.current.contains(event.target)) return;
      onOutside();
    }

    function handleKeyDown(event) {
      if (event.key === 'Escape') onOutside();
    }

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [ref, onOutside, enabled]);
}
