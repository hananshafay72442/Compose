import { useRef, useState } from 'react';
import styles from './ThemeToggle.module.css';

export default function ThemeToggle() {
  const [isDark, setIsDark] = useState(() => document.documentElement.dataset.theme === 'dark');
  const ripple = useRef(null);

  function toggleTheme(event) {
    const root = document.documentElement;
    if (root.classList.contains('theme-rippling')) return;

    const nextTheme = root.dataset.theme === 'dark' ? 'light' : 'dark';
    try {
      localStorage.setItem('compose-theme', nextTheme);
    } catch {
      // The current page can still use the selected theme.
    }

    function applyTheme() {
      root.dataset.theme = nextTheme;
      setIsDark(nextTheme === 'dark');
    }

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion) {
      applyTheme();
      return;
    }

    if (!document.startViewTransition) {
      applyTheme();
      ripple.current?.animate?.(
        [{ transform: 'scale(0)', opacity: 0.24 }, { transform: 'scale(1)', opacity: 0 }],
        { duration: 360, easing: 'ease-out' },
      );
      return;
    }

    const bounds = event.currentTarget.getBoundingClientRect();
    const x = bounds.left + bounds.width / 2;
    const y = bounds.top + bounds.height / 2;
    const radius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y),
    );

    root.style.setProperty('--theme-ripple-origin', `${x}px ${y}px`);
    root.style.setProperty('--theme-ripple-radius', `${Math.ceil(radius)}px`);
    root.classList.add('theme-rippling');

    const transition = document.startViewTransition(applyTheme);
    function clearRipple() {
      root.classList.remove('theme-rippling');
      root.style.removeProperty('--theme-ripple-origin');
      root.style.removeProperty('--theme-ripple-radius');
    }
    transition.ready.catch(() => {});
    transition.finished.then(clearRipple, clearRipple);
  }

  return (
    <button
      type="button"
      className={styles.toggle}
      aria-label="Dark mode"
      aria-pressed={isDark}
      title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      onClick={toggleTheme}
    >
      <span className={styles.ripple} ref={ripple} aria-hidden="true" />
      <svg className={styles.moon} viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor"
        strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
        <path d="M20.9 14.1A9.1 9.1 0 0 1 9.9 3.1a9.1 9.1 0 1 0 11 11Z" />
      </svg>
      <svg className={styles.sun} viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor"
        strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4 19 5" />
      </svg>
    </button>
  );
}
