// Text inputs match :focus-visible even after a pointer click. Track Tab navigation
// separately so search fields and the composer show a ring only for keyboard use.
export function installInputModality() {
  const root = document.documentElement;
  const pointer = () => { root.dataset.inputMode = 'pointer'; };
  const keyboard = event => {
    if (event.key === 'Tab') root.dataset.inputMode = 'keyboard';
  };
  pointer();
  document.addEventListener('pointerdown', pointer, true);
  document.addEventListener('keydown', keyboard, true);
  return () => {
    document.removeEventListener('pointerdown', pointer, true);
    document.removeEventListener('keydown', keyboard, true);
  };
}
