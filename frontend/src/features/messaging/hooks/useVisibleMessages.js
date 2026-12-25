import { useEffect } from 'react';

// Wait for scrolling to settle. Opening a chat, preloading history or jumping
// to an old reply must not acknowledge everything between the two positions.
export function useVisibleMessages(list, messages, onSeen) {
  useEffect(() => {
    const timeline = list.current;
    const unread = timeline.querySelectorAll('[data-unseen-id]');
    if (!unread.length || !onSeen) return;
    const visible = new Set();
    let timer;

    function report() {
      if (document.hidden || !document.hasFocus() || document.querySelector('dialog[open]')) return;
      const bounds = timeline.getBoundingClientRect();
      const ids = [];
      for (const row of visible) {
        const rect = row.getBoundingClientRect();
        const top = Math.max(rect.top, bounds.top, 0);
        const bottom = Math.min(rect.bottom, bounds.bottom, window.innerHeight);
        // Tall code blocks and long messages can exceed the entire viewport.
        if (bottom - top < 0.6 * Math.min(rect.height, bounds.height, window.innerHeight)) continue;
        const hit = document.elementFromPoint(rect.left + rect.width / 2, (top + bottom) / 2);
        if (row.contains(hit)) ids.push(Number(row.dataset.unseenId));
        if (ids.length === 50) break;
      }
      if (ids.length) onSeen(ids);
    }

    function schedule() {
      clearTimeout(timer);
      if (!document.hidden && document.hasFocus() && visible.size) timer = setTimeout(report, 600);
    }

    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.isIntersecting) visible.add(entry.target);
        else visible.delete(entry.target);
      }
      schedule();
    }, { threshold: [0, 0.6] });
    unread.forEach(row => observer.observe(row));
    timeline.addEventListener('scroll', schedule);
    window.addEventListener('focus', schedule);
    window.addEventListener('blur', schedule);
    document.addEventListener('visibilitychange', schedule);
    // Dialogs are portaled to the body. React removes them before the native
    // close event can reach document, so resume the dwell timer on unmount.
    const overlays = new MutationObserver(schedule);
    overlays.observe(document.body, { childList: true });
    return () => {
      observer.disconnect();
      clearTimeout(timer);
      timeline.removeEventListener('scroll', schedule);
      window.removeEventListener('focus', schedule);
      window.removeEventListener('blur', schedule);
      document.removeEventListener('visibilitychange', schedule);
      overlays.disconnect();
    };
  }, [list, messages, onSeen]);
}
