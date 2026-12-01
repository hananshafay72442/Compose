// Touch devices avoid full-page snapshots, clip masks and the painted gradient wave.
// Capability hints are deliberately conservative; no phone-model sniffing is needed.
export function useLightweightAppearance() {
  return window.matchMedia('(any-pointer: coarse), (hover: none)').matches ||
    (typeof navigator.deviceMemory === 'number' && navigator.deviceMemory <= 4) ||
    (typeof navigator.hardwareConcurrency === 'number' && navigator.hardwareConcurrency <= 4) ||
    navigator.connection?.saveData === true;
}

let cleanupFrame;
function applyWithoutTransitions(apply) {
  const root = document.documentElement;
  cancelAnimationFrame(cleanupFrame);
  root.classList.add('theme-changing');
  apply();
  // Keep color transitions suppressed through the first painted destination frame.
  // Rapid taps cancel the previous cleanup so the final choice always wins.
  cleanupFrame = requestAnimationFrame(() => {
    cleanupFrame = requestAnimationFrame(() => root.classList.remove('theme-changing'));
  });
}

export function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function changeAppearance(control, key, value, onChange, fallbackRipple) {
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

  if (prefersReducedMotion() || useLightweightAppearance() || !document.startViewTransition) {
    applyWithoutTransitions(apply);
    if (prefersReducedMotion()) return;
    const feedback = fallbackRipple || control.querySelector('[data-appearance-ripple]');
    feedback?.getAnimations?.().forEach(animation => animation.cancel());
    feedback?.animate?.(
      [{ transform: 'scale(0)', opacity: 0.24 }, { transform: 'scale(1)', opacity: 0 }],
      { duration: 200, easing: 'ease-out' },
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

  let transition;
  try { transition = document.startViewTransition(() => {
    apply();
    // Capture a separate wave layer for both appearance controls, using the
    // destination palette's accent, regardless of the current light/dark mode.
    root.classList.add('palette-rippling');
  }); } catch {
    clearRipple();
    applyWithoutTransitions(apply);
    return;
  }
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

