import { pastedText } from '../../equations/equationText.js';

// Older notes can contain pasted, multiline display math. Normalize just
// those blocks for display, leaving both the saved text and prose intact.
export function noteText(text = '') {
  if (text.includes('\\[') || text.includes('\\(')) {
    return text.replace(/\\\[[\s\S]*?\\\]|\\\([\s\S]*?\\\)/g, pastedText);
  }
  return pastedText(text);
}
