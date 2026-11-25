import { useEffect, useId, useRef, useState } from 'react';
import styles from './ThemeToggle.module.css';

const palettes = [
  { value: 'violet', label: 'Violet' },
  { value: 'cobalt', label: 'Cobalt' },
  { value: 'green', label: 'Green', caption: 'Pine Green' },
];

function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function changeAppearance(control, key, value, onChange, fallbackRipple) {
  const root = document.documentElement;
  if (root.classList.contains('theme-rippling')) return;

  try {
    localStorage.setItem('compose-' + key, value);
  } catch {
    // This tab can still use the chosen appearance.
  }

  function apply() {
    root.dataset[key] = value;
    onChange(value);
  }

  if (prefersReducedMotion()) {
    apply();
    return;
  }

  if (!document.startViewTransition) {
    apply();
    fallbackRipple?.animate?.(
      [{ transform: 'scale(0)', opacity: 0.24 }, { transform: 'scale(1)', opacity: 0 }],
      { duration: 360, easing: 'ease-out' },
    );
    return;
  }

  const bounds = control.getBoundingClientRect();
  const x = bounds.left + bounds.width / 2;
  const y = bounds.top + bounds.height / 2;
  const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  root.style.setProperty('--theme-ripple-origin', `${x}px ${y}px`);
  root.style.setProperty('--theme-ripple-radius', `${Math.ceil(radius)}px`);
  root.style.setProperty('--theme-ripple-duration', key === 'palette' ? '680ms' : '560ms');
  root.style.setProperty('--palette-wave-opacity', key === 'palette' ? '0.18' : '1');
  root.classList.add('theme-rippling');

  const transition = document.startViewTransition(() => {
    apply();
    // Capture a separate wave layer for both appearance controls, using the
    // destination palette's accent, regardless of the current light/dark mode.
    root.classList.add('palette-rippling');
  });
  function clearRipple() {
    root.classList.remove('theme-rippling', 'palette-rippling');
    root.style.removeProperty('--theme-ripple-origin');
    root.style.removeProperty('--theme-ripple-radius');
    root.style.removeProperty('--theme-ripple-duration');
    root.style.removeProperty('--palette-wave-opacity');
  }
  transition.ready.catch(() => {});
  transition.finished.then(clearRipple, clearRipple);
}

export default function ThemeToggle() {
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme || 'light');
  const [palette, setPalette] = useState(() => document.documentElement.dataset.palette || 'violet');
  const [charging, setCharging] = useState(false);
  const [open, setOpen] = useState(false);
  const control = useRef(null);
  const toggle = useRef(null);
  const ripple = useRef(null);
  const closeTimer = useRef(null);
  const optionsId = useId();
  const isDark = theme === 'dark';

  useEffect(() => {
    return () => clearTimeout(closeTimer.current);
  }, []);

  useEffect(() => {
    if (!open) return;

    function closeOutside(event) {
      if (!control.current?.contains(event.target)) setOpen(false);
    }
    function closeOnEscape(event) {
      if (event.key !== 'Escape') return;
      if (control.current?.contains(document.activeElement)) toggle.current?.focus();
      setOpen(false);
    }

    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [open]);

  function startProgress(event) {
    if (event.pointerType === 'touch' || open) return;
    if (prefersReducedMotion()) setOpen(true);
    else setCharging(true);
  }

  function finishProgress() {
    if (!charging) return;
    setCharging(false);
    setOpen(true);
  }

  function leaveControl(event) {
    setCharging(false);
    if (event.pointerType === 'touch') return;
    closeTimer.current = setTimeout(() => {
      if (!control.current?.contains(document.activeElement)) setOpen(false);
    }, 300);
  }

  function handleBlur(event) {
    if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
  }

  return (
    <div
      ref={control}
      className={styles.control}
      data-theme-control
      data-open={open}
      onPointerEnter={() => clearTimeout(closeTimer.current)}
      onPointerLeave={leaveControl}
      onBlur={handleBlur}
    >
      <button
        ref={toggle}
        type="button"
        className={styles.toggle}
        aria-label="Dark mode"
        aria-pressed={isDark}
        title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
        data-charging={charging}
        onPointerEnter={startProgress}
        onPointerLeave={() => setCharging(false)}
        onClick={event => changeAppearance(event.currentTarget, 'theme', isDark ? 'light' : 'dark', setTheme, ripple.current)}
      >
        <span className={styles.ripple} ref={ripple} aria-hidden="true" />
        <svg className={styles.progress} viewBox="0 0 48 48" aria-hidden="true" fill="none" strokeWidth="1.75">
          <circle cx="24" cy="24" r="21.4" className={styles.progressTrack} />
          <circle cx="24" cy="24" r="21.4" pathLength="100" className={styles.progressStroke} onAnimationEnd={finishProgress} />
        </svg>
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

      <button
        type="button"
        className={styles.paletteTrigger}
        aria-label="Choose accent color"
        title="Choose accent color"
        aria-expanded={open}
        aria-controls={optionsId}
        onClick={() => { setCharging(false); setOpen(current => !current); }}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="5" cy="12" r="3" fill="var(--swatch-violet)" />
          <circle cx="12" cy="12" r="3" fill="var(--swatch-cobalt)" />
          <circle cx="19" cy="12" r="3" fill="var(--swatch-green)" />
        </svg>
      </button>

      <div id={optionsId} role="group" aria-label="Accent colors" aria-hidden={!open}>
        {palettes.map(({ value, label, caption = label }) => (
          <button
            key={value}
            type="button"
            className={styles.swatch}
            data-color={value}
            aria-label={label}
            aria-pressed={palette === value}
            tabIndex={open ? 0 : -1}
            onClick={event => {
              if (palette !== value) changeAppearance(event.currentTarget, 'palette', value, setPalette);
            }}
          >
            <span className={styles.swatchFace} aria-hidden="true" />
            {palette === value && (
              <span className={styles.swatchCheck} aria-hidden="true">
                <svg viewBox="0 0 16 16"><path d="m4 8 2.5 2.5L12 5" /></svg>
              </span>
            )}
            <span className={styles.swatchLabel} aria-hidden="true">{caption}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
