const pendingChanges = new Map();
let cleanupFrame;

export function syncMobileThemeColor() {
  const meta = document.querySelector('[data-mobile-theme-color]');
  if (!meta) return;
  const color = getComputedStyle(document.documentElement).getPropertyValue('--surface').trim();
  if (color) meta.content = color;
}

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
    syncMobileThemeColor();
    onChange(value);
  }
  if (root.dataset[key] === value) {
    onChange(value);
    return;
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
  // Keep effect geometry on the transition tree. Inherited variables on <html>
  // would invalidate every page element when added and removed.
  const effectStyles = document.createElement('style');
  effectStyles.textContent = `:root::view-transition, :root.theme-wave-fallback::after {
    ${Object.entries(properties).map(([name, setting]) => `${name}: ${setting};`).join('\n')}
  }`;
  document.head.append(effectStyles);
  cancelAnimationFrame(cleanupFrame);
  root.classList.add('theme-rippling');
  const paused = new Set();
  // Pause actual animations rather than changing animation styles on every
  // element (including thousands of SVG descendants on the landing page).
  function pauseAnimations() {
    for (const animation of document.getAnimations?.() || []) {
      if (typeof CSSTransition !== 'undefined' && animation instanceof CSSTransition) animation.finish();
      else if (animation.playState === 'running') {
        animation.pause();
        paused.add(animation);
      }
    }
  }
  pauseAnimations();

  function clearRipple() {
    for (const animation of paused) if (animation.playState === 'paused') animation.play();
    root.classList.remove('theme-rippling', 'palette-rippling', 'theme-changing', 'theme-wave-fallback');
    effectStyles.remove();
    const queued = [...pendingChanges.values()];
    pendingChanges.clear();
    for (const selection of queued) changeAppearance(...selection);
  }
  function fallback() {
    apply();
    pauseAnimations();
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
      pauseAnimations();
      root.classList.add('palette-rippling');
    });
  } catch {
    fallback();
    return;
  }
  transition.ready.catch(() => {});
  transition.finished.then(clearRipple, clearRipple);
}
