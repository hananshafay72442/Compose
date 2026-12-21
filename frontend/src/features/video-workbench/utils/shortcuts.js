const actions = {
  " ": "space", k: "play", mediaplaypause: "play", m: "mute", t: "cinema", f: "fullscreen",
  j: "back10", l: "forward10", arrowleft: "back5", arrowright: "forward5",
  arrowup: "louder", arrowdown: "quieter", "<": "slower", ">": "faster",
};
const singlePress = new Set(["space", "play", "mute", "cinema", "fullscreen"]);

export function playerShortcut(event, stage) {
  if (!stage || event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return null;
  const { key, target } = event;
  if (event.shiftKey && (key === " " || key.startsWith("Arrow"))) return null;
  const doc = stage.ownerDocument;
  if (target !== doc.body && !stage.contains(target)) return null;
  if (target.isContentEditable || target.closest("textarea, select, input:not([type=range]), [role=textbox], a, summary")) return null;
  // A focused speed or volume slider owns its navigation keys.
  if (target.closest("input[type=range]:not(.wb-seek-range)") && /^(Arrow|Home|End)/.test(key)) return null;
  if (doc.querySelector('dialog[open], [aria-modal="true"], [popover][role="dialog"]:popover-open')) return null;
  if (key === " " && target.closest("button") && doc.documentElement.dataset.inputMode === "keyboard") return null;

  if (/^[0-9]$/.test(key)) return Number(key) / 10;
  if (key === "Home") return 0;
  if (key === "End") return 1;
  return actions[key.toLowerCase()] ?? null;
}

// A Space tap commits on release. A hold temporarily changes speed and must
// also unwind if the browser stops delivering key events to this document.
export function bindPlayerShortcuts(stage, perform) {
  const doc = stage.ownerDocument;
  let pending = null;
  let restore = null;
  let pointerId = null;

  function release() {
    pointerId = null;
    clearTimeout(pending);
    pending = null;
    restore?.();
    restore = null;
  }

  // YouTube handles gestures within its cross-origin iframe. Provide the
  // same hold on the player surround and time display without covering it.
  function pointerDown(event) {
    release();
    if (!event.isPrimary || event.button !== 0 || !stage.contains(event.target)) return;
    if (!event.target.matches(".wb-player-stage, .wb-control-deck, .wb-playback-row, .wb-playback-time")) return;
    stage.setPointerCapture(event.pointerId);
    pointerId = event.pointerId;
    pending = setTimeout(() => {
      pending = null;
      restore = perform("pointerBoost");
    }, 350);
  }

  function pointerEnd(event) {
    if (pointerId === event.pointerId) release();
  }

  function keyDown(event) {
    const action = playerShortcut(event, stage);
    if (action === null) return;
    if (event.repeat && singlePress.has(action)) {
      event.preventDefault();
      return;
    }
    if (action === "space") {
      if (pending === null && !restore) {
        pending = setTimeout(() => {
          pending = null;
          restore = perform("boost");
        }, 350);
      }
    } else {
      if (["play", "faster", "slower"].includes(action)) release();
      if (!perform(action)) return;
    }
    event.preventDefault();
  }

  function keyUp(event) {
    if (pointerId !== null || event.key !== " " || (pending === null && !restore)) return;
    const tap = pending !== null;
    release();
    if (tap && playerShortcut(event, stage) === "space") perform("play");
    event.preventDefault();
  }

  function focusChanged(event) {
    if (!stage.contains(event.target)) release();
  }

  doc.addEventListener("keydown", keyDown);
  doc.addEventListener("keyup", keyUp);
  doc.addEventListener("focusin", focusChanged);
  doc.addEventListener("pointerdown", pointerDown, true);
  doc.addEventListener("pointerup", pointerEnd, true);
  doc.addEventListener("pointercancel", pointerEnd, true);
  doc.addEventListener("lostpointercapture", pointerEnd, true);
  doc.addEventListener("visibilitychange", release);
  doc.defaultView.addEventListener("blur", release);
  return () => {
    release();
    doc.removeEventListener("keydown", keyDown);
    doc.removeEventListener("keyup", keyUp);
    doc.removeEventListener("focusin", focusChanged);
    doc.removeEventListener("pointerdown", pointerDown, true);
    doc.removeEventListener("pointerup", pointerEnd, true);
    doc.removeEventListener("pointercancel", pointerEnd, true);
    doc.removeEventListener("lostpointercapture", pointerEnd, true);
    doc.removeEventListener("visibilitychange", release);
    doc.defaultView.removeEventListener("blur", release);
  };
}
