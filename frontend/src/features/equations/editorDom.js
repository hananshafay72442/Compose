// Offsets refer to the stored linear string. MathML can contain a very
// different number of characters and must behave as one editing unit.
export function fieldText(field) {
  if (field.tagName === 'TEXTAREA') return field.value;
  if (!field.querySelector('[data-equation]')) return field.textContent;
  return Array.from(field.childNodes, node => node.dataset?.equation ??
    (node.nodeType === 3 ? node.data : fieldText(node))).join('');
}

export function selectionOffsets(field) {
  if (!field) return null;
  if (field.tagName === 'TEXTAREA') return {start:field.selectionStart,end:field.selectionEnd};
  const selection = field.ownerDocument.getSelection();
  if (!selection?.rangeCount) return null;
  const range = selection.getRangeAt(0);
  if (!field.contains(range.startContainer) || !field.contains(range.endContainer)) return null;
  const prefix = field.ownerDocument.createRange();
  prefix.selectNodeContents(field);
  const hasMath = field.querySelector('[data-equation]');
  function offset(node, index) {
    prefix.setEnd(node, index);
    return hasMath ? fieldText(prefix.cloneContents()).length : prefix.toString().length;
  }
  const start = offset(range.startContainer, range.startOffset);
  return {start, end:range.collapsed ? start : offset(range.endContainer, range.endOffset)};
}

export function setOffsets(field, start, end = start) {
  const doc = field.ownerDocument;
  function point(offset) {
    const walker = doc.createTreeWalker(field, 5, {
      acceptNode:node => node.nodeType === 3 || node.dataset?.equation ? 1 : 3,
    });
    let node = walker.nextNode();
    while (node) {
      if (node.nodeType === 3) {
        if (offset <= node.length) return [node, Math.max(0, offset)];
        offset -= node.length;
        node = walker.nextNode();
      } else {
        const size = node.dataset.equation.length;
        if (offset <= size) {
          const index = Array.prototype.indexOf.call(node.parentNode.childNodes, node);
          return [node.parentNode, index + Number(offset > 0)];
        }
        offset -= size;
        while (!walker.nextSibling()) {
          if (!walker.parentNode() || walker.currentNode === field) return [field, field.childNodes.length];
        }
        node = walker.currentNode;
      }
    }
    return [field, field.childNodes.length];
  }
  const range = doc.createRange();
  range.setStart(...point(start));
  if (end > start) range.setEnd(...point(end));
  else range.collapse(true);
  const selection = doc.getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
}

export function selectedText(field) {
  const range = selectionOffsets(field);
  return range ? fieldText(field).slice(range.start, range.end) : '';
}

export function clickedEquation(field, event) {
  const host = event.target.closest('[data-equation]');
  if (!host || !field?.contains(host)) return null;
  const range = field.ownerDocument.createRange();
  range.selectNodeContents(field);
  range.setEndBefore(host);
  const start = fieldText(range.cloneContents()).length;
  return {start, end:start + host.dataset.equation.length};
}

export function copyEquation(event, field) {
  if (!field.querySelector('[data-equation]')) return false;
  const text = selectedText(field);
  if (!text) return false;
  event.preventDefault();
  event.clipboardData.setData('text/plain', text);
  return true;
}

// Keyboard entry starts beside the insertion point. Touch users get the
// full-size controls so they can use the structure and symbol pickers.
export function caretAnchor(field) {
  if (!field || matchMedia('(pointer: coarse), (max-width: 540px)').matches) return null;
  const selection = field.ownerDocument.getSelection();
  const range = selection.rangeCount && selection.getRangeAt(0);
  const rect = range && range.getBoundingClientRect();
  const box = rect?.height ? rect : field.getBoundingClientRect();
  return {x:box.left, y:box.top};
}
