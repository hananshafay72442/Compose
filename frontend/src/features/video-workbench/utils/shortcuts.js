// Route keyboard actions through the same enabled controls as pointer actions.
// This keeps playback limits, loading state and fullscreen behavior in sync.
export function runPlayerShortcut(event, stage) {
  if (!stage || event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return false;

  const { key, target } = event;
  const skip = key === "ArrowLeft" || key === "ArrowRight";
  const letter = key.toUpperCase();
  if (!skip && key !== " " && letter !== "F" && letter !== "T") return false;
  if (event.shiftKey && (skip || key === " ")) return false;

  const doc = stage.ownerDocument;
  if (target !== doc.body && !stage.contains(target)) return false;
  if (target.isContentEditable || target.closest("textarea, select, input:not(.wb-seek-range), [role=textbox], a, summary")) return false;
  if (doc.querySelector('dialog[open], [aria-modal="true"], [popover][role="dialog"]:popover-open')) return false;

  // Tab users keep native Space activation on the button they navigated to.
  if (key === " " && target.closest("button") && doc.documentElement.dataset.inputMode === "keyboard") return false;

  const shortcut = skip ? key : key === " " ? "Space" : letter;
  const button = stage.querySelector(`button[aria-keyshortcuts="${shortcut}"]:enabled`);
  if (!button) return false;
  event.preventDefault();
  if (!event.repeat || skip) button.click();
  return true;
}
