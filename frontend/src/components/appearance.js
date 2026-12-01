const pendingChanges = new Map();
let cleanupFrame;

export function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function applyWithoutTransitions(apply) {
  const root = document.documentElement;
  cancelAnimationFrame(cleanupFrame);
  root.classList.add('theme-changing');
  apply();
  cleanupFrame = requestAnimationFrame(() => {
    cleanupFrame = requestAnimationFrame(() => root.classList.remove('theme-changing'));
  });
}

export function changeAppearance(control, key, value, onChange) {
  const root = document.documentElement;
  if (root.classList.contains('theme-rippling')) {
    // Keep only the latest choice per setting; don't repeatedly capture during a gesture.
    pendingChanges.set(key, [control, key, value, onChange]);
    return;
  }
  try { localStorage.setItem('compose-' + key, value); } catch { /* Appearance still works without storage. */ }
  function apply() {
    root.dataset[key] = value;
    onChange(value);
  }
  if (prefersReducedMotion()) {
    applyWithoutTransitions(apply);
    return;
  }

  const bounds = control.getBoundingClientRect();
  const x = bounds.left + bounds.width / 2;
  const y = bounds.top + bounds.height / 2;
  const radius = Math.ceil(Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)));
  const duration = key === 'palette' ? 680 : 560;
  const properties = {
    '--theme-ripple-origin': `${x}px ${y}px`,
    '--theme-ripple-radius': `${radius}px`,
    '--theme-ripple-duration': `${duration}ms`,
    '--palette-wave-opacity': key === 'palette' ? '0.18' : '1',
    // A small, fixed gradient texture. Only its transform/opacity change per frame.
    '--theme-wave-x': `${x - 128}px`,
    '--theme-wave-y': `${y - 128}px`,
    '--theme-wave-scale': String(radius / 120),
    '--theme-wave-unit': `${120 / radius}px`,
  };
  for (const [name, setting] of Object.entries(properties)) root.style.setProperty(name, setting);
  cancelAnimationFrame(cleanupFrame);
  root.classList.add('theme-rippling', 'theme-changing');

  function clearRipple() {
    root.classList.remove('theme-rippling', 'palette-rippling', 'theme-changing', 'theme-wave-fallback');
    for (const name of Object.keys(properties)) root.style.removeProperty(name);
    const next = pendingChanges.entries().next().value;
    if (next) {
      pendingChanges.delete(next[0]);
      changeAppearance(...next[1]);
    }
  }
  function fallback() {
    apply();
    // Older browsers still get a full-screen expanding wave, without page capture.
    root.classList.add('theme-wave-fallback');
    setTimeout(clearRipple, duration + 32);
  }
  if (!document.startViewTransition) {
    fallback();
    return;
  }
  let transition;
  try {
    transition = document.startViewTransition(() => {
      apply();
      root.classList.add('palette-rippling');
    });
  } catch {
    fallback();
    return;
  }
  transition.ready.catch(() => {});
  transition.finished.then(clearRipple, clearRipple);
}
