export function textChange(previous, next) {
  let start = 0, tail = 0;
  while (start < previous.length && start < next.length && previous[start] === next[start]) start += 1;
  while (tail < previous.length - start && tail < next.length - start && previous.at(-1 - tail) === next.at(-1 - tail)) tail += 1;
  return { start, remove: previous.length - start - tail, insert: next.slice(start, next.length - tail) };
}

export function mapPoint(index, delta, association = 1) {
  let old = 0, next = 0;
  for (const part of delta) {
    if (part.insert !== undefined) {
      const length = typeof part.insert === 'string' ? part.insert.length : 1;
      if (old < index || old === index && association > 0) next += length;
    } else if (part.retain) {
      if (index < old + part.retain) return next + index - old;
      old += part.retain; next += part.retain;
    } else if (part.delete) {
      if (index < old + part.delete) return next;
      old += part.delete;
    }
  }
  return next + Math.max(0, index - old);
}

// Rebase an IME replacement over remote edits, retaining characters inserted by peers.
function mapSpans(spans, delta) {
  const output = []; let old = 0, next = 0;
  for (const part of [...delta, { retain: Number.MAX_SAFE_INTEGER }]) {
    if (part.insert !== undefined) next += typeof part.insert === 'string' ? part.insert.length : 1;
    else if (part.retain) {
      for (const [start, end] of spans) {
        const a = Math.max(start, old), b = Math.min(end, old + part.retain);
        if (a < b) output.push([next + a - old, next + b - old]);
      }
      old += part.retain; next += part.retain;
    } else if (part.delete) old += part.delete;
  }
  return output;
}

export function applyTextChange(text, previous, next, remote = []) {
  const edit = textChange(previous, next);
  let point = edit.start, spans = edit.remove ? [[edit.start, edit.start + edit.remove]] : [];
  for (const delta of remote) { point = mapPoint(point, delta); spans = mapSpans(spans, delta); }
  for (const [start, end] of [...spans].reverse()) text.delete(start, end - start);
  point -= spans.reduce((sum, [start, end]) => sum + Math.max(0, Math.min(point, end) - start), 0);
  if (edit.insert) text.insert(point, edit.insert);
  return point + edit.insert.length;
}

export function bindDocumentText(field, text, doc, origin, undo) {
  let previous = text.toString(), composing = false, remote = [], local = false;
  field.value = previous;
  const resize = () => { field.style.height = 'auto'; field.style.height = `${Math.max(field.rows === 1 ? 36 : 48, field.scrollHeight)}px`; };
  function observe(event) {
    if (local) return;
    if (composing) { remote.push(event.delta); return; }
    const start = mapPoint(field.selectionStart, event.delta);
    const end = mapPoint(field.selectionEnd, event.delta, field.selectionStart === field.selectionEnd ? 1 : -1);
    previous = text.toString(); field.value = previous;
    if (field === field.ownerDocument.activeElement) field.setSelectionRange(start, Math.max(start, end));
    resize();
  }
  function commit() {
    if (field.readOnly || composing) return;
    const next = field.value, start = field.selectionStart, end = field.selectionEnd;
    local = true;
    let caret;
    try { doc.transact(() => { caret = applyTextChange(text, previous, next, remote); }, origin); }
    finally { local = false; }
    previous = text.toString(); field.value = previous;
    field.setSelectionRange(remote.length ? caret : start, remote.length ? caret : end);
    remote = []; resize();
  }
  const begin = () => { composing = true; remote = []; };
  const finish = () => { composing = false; commit(); };
  function keyboard(event) {
    if (!field.readOnly && !event.isComposing && (event.ctrlKey || event.metaKey) && !event.altKey) {
      const key = event.key.toLowerCase();
      if (key === 'z' || key === 'y') {
        event.preventDefault();
        if (key === 'y' || event.shiftKey) undo.redo(); else undo.undo();
      }
    }
  }
  text.observe(observe); field.addEventListener('input', commit); field.addEventListener('compositionstart', begin);
  field.addEventListener('compositionend', finish); field.addEventListener('keydown', keyboard); resize();
  return () => { if (composing) finish(); text.unobserve(observe); field.removeEventListener('input', commit);
    field.removeEventListener('compositionstart', begin); field.removeEventListener('compositionend', finish); field.removeEventListener('keydown', keyboard); };
}
