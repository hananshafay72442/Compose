import {richKind} from './documentFormatting.js';

// Remember both sides of a selection relative to the original Y.Text. An edit
// elsewhere can move it; an edit inside it must never be silently overwritten.
export function anchorEquation(live, id, {start, end}) {
  const {Y, array, doc, undo, origin} = live;
  const row = array.toArray().find(map => map.get('id') === id);
  const text = row?.get('text');
  if (!text || end > text.length || live.readOnly) return null;
  const before = text.toString().slice(start,end);
  const left = Y.createRelativePositionFromTypeIndex(text, start);
  const right = start === end ? left : Y.createRelativePositionFromTypeIndex(text, end, -1);
  return value => {
    const a = Y.createAbsolutePositionFromRelativePosition(left, doc);
    const b = Y.createAbsolutePositionFromRelativePosition(right, doc);
    if (live.readOnly || !richKind(row.get('kind')) || a?.type !== text || b?.type !== text ||
        b.index < a.index || text.toString().slice(a.index,b.index) !== before) {
      return 'The selected text changed. Reopen the equation to edit the latest version.';
    }
    if (text.length - before.length + value.length > 12000) return 'This section would exceed 12,000 characters.';
    const next = array.toArray().map(block => block.get('text').toString()).join('\n');
    const bytes = str => new TextEncoder().encode(str).length;
    if (bytes(next) - bytes(before) + bytes(value) > 60000) return 'The document would exceed its size limit.';
    if (value !== before) {
      undo.stopCapturing();
      doc.transact(() => {
        if (before) text.delete(a.index, before.length);
        if (value) text.insert(a.index, value);
      }, origin);
      undo.stopCapturing();
    }
    return a.index + value.length;
  };
}
