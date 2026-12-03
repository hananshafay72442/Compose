// A small chat grammar. It produces text nodes, never HTML, and keeps code literal.
const markers = [['***', 'boldItalic'], ['___', 'boldItalic'], ['**', 'strong'], ['__', 'em'], ['~~', 'del'], ['*', 'strong'], ['_', 'em'], ['~', 'del']];
const word = character => Boolean(character && /[\p{L}\p{N}]/u.test(character));
const escaped = (text, index) => {
  let count = 0;
  while (index > 0 && text[--index] === '\\') count += 1;
  return count % 2 === 1;
};

function closingDelimiter(text, marker, start) {
  for (let i = start; i < text.length; i += 1) {
    if (escaped(text, i)) continue;
    if (text[i] === '`') {
      const code = text.startsWith('```', i) ? '```' : '`';
      const end = text.indexOf(code, i + code.length);
      if (end > i + code.length && !text.slice(i, end).includes('\n')) { i = end + code.length - 1; continue; }
    }
    if (text.startsWith(marker, i) && !/\s/.test(text[i - 1]) && !word(text[i + marker.length])) return i;
  }
  return -1;
}

export function messageUrl(value) {
  if (!/^https?:\/\//i.test(value) || /\s/u.test(value) || [...value].some(char => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127)) return null;
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) && url.hostname ? url.href : null;
  } catch { return null; }
}

export function parseMessageInline(text, depth = 0, links = true) {
  if (depth >= 8) return [{ type: 'text', value: text }];
  const nodes = [];
  function plain(value) {
    if (!value) return;
    const last = nodes.at(-1);
    if (last?.type === 'text') last.value += value;
    else nodes.push({ type: 'text', value });
  }
  let i = 0;
  while (i < text.length) {
    if (text[i] === '\\' && /[\\`*_~#>+\-.[\]()!]/.test(text[i + 1] || '')) {
      plain(text[i + 1]); i += 2; continue;
    }
    if (text[i] === '`') {
      const marker = text.startsWith('```', i) ? '```' : '`';
      const end = text.indexOf(marker, i + marker.length);
      if (end > i + marker.length && !text.slice(i + marker.length, end).includes('\n')) {
        nodes.push({ type: 'code', value: text.slice(i + marker.length, end) });
        i = end + marker.length; continue;
      }
    }
    if (links && text[i] === '[' && text[i - 1] !== '!') {
      const labelEnd = text.indexOf('](', i + 1);
      if (labelEnd > i + 1) {
        let end = labelEnd + 2, nesting = 1;
        while (end < text.length && nesting) {
          if (text[end] === '(') nesting += 1;
          if (text[end] === ')') nesting -= 1;
          if (nesting) end += 1;
        }
        const href = nesting === 0 && messageUrl(text.slice(labelEnd + 2, end));
        if (href) {
          nodes.push({ type: 'link', href, children: parseMessageInline(text.slice(i + 1, labelEnd), depth + 1, false) });
          i = end + 1; continue;
        }
      }
    }
    if (links && !word(text[i - 1]) && /^https?:\/\//i.test(text.slice(i, i + 8))) {
      let value = text.slice(i).match(/^[^\s<>`]+/)?.[0] || '';
      value = value.replace(/[.,!?;:]+$/, '');
      while (/[)\]}]$/.test(value)) {
        const closer = value.at(-1), opener = { ')': '(', ']': '[', '}': '{' }[closer];
        if (value.split(closer).length <= value.split(opener).length) break;
        value = value.slice(0, -1);
      }
      const href = messageUrl(value);
      if (href) { nodes.push({ type: 'link', href, children: [{ type: 'text', value }] }); i += value.length; continue; }
    }
    let formatted = false;
    if (!word(text[i - 1])) for (const [marker, type] of markers) {
      if (!text.startsWith(marker, i) || !text[i + marker.length] || /\s/.test(text[i + marker.length])) continue;
      const end = closingDelimiter(text, marker, i + marker.length);
      if (end > i + marker.length) {
        nodes.push({ type, children: parseMessageInline(text.slice(i + marker.length, end), depth + 1, links) });
        i = end + marker.length; formatted = true; break;
      }
    }
    if (!formatted) plain(text[i++]);
  }
  return nodes;
}

const fence = line => line.match(/^ {0,3}(`{3,}|~{3,})([\w+-]*)\s*$/);
const heading = line => line.match(/^ {0,3}(#{1,6})[\t ]+(.+)$/);
const quote = line => line.match(/^ {0,3}>[\t ]?(.*)$/);
const rule = line => /^ {0,3}(?:-{3,}|\*{3,}|_{3,})\s*$/.test(line);
function listItem(line) {
  const match = line.match(/^( {0,3})(?:([-*+])|(\d{1,3})[.)])[\t ]+(.*)$/);
  return match && { indent: match[1].length, ordered: Boolean(match[3]), start: Number(match[3]), value: match[4] };
}
const startsBlock = line => !line.trim() || fence(line) || heading(line) || quote(line) || rule(line) || listItem(line);

export function parseMessage(body, depth = 0) {
  const lines = String(body || '').replace(/\r\n?/g, '\n').split('\n');
  if (depth >= 6) return [{ type: 'paragraph', children: [{ type: 'text', value: lines.join('\n') }] }];
  const blocks = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i += 1; continue; }
    const opening = fence(line);
    if (opening) {
      const content = [], closing = new RegExp(`^ {0,3}${opening[1][0]}{${opening[1].length},}\\s*$`);
      i += 1;
      while (i < lines.length && !closing.test(lines[i])) content.push(lines[i++]);
      if (i < lines.length) i += 1;
      blocks.push({ type: 'pre', language: opening[2], value: content.join('\n') }); continue;
    }
    const title = heading(line);
    if (title) {
      blocks.push({ type: 'heading', level: title[1].length, children: parseMessageInline(title[2].replace(/[\t ]+#+\s*$/, '')) });
      i += 1; continue;
    }
    if (rule(line)) { blocks.push({ type: 'rule' }); i += 1; continue; }
    if (quote(line)) {
      const content = [];
      while (i < lines.length && quote(lines[i])) content.push(quote(lines[i++])[1]);
      blocks.push({ type: 'quote', children: parseMessage(content.join('\n'), depth + 1) }); continue;
    }
    const first = listItem(line);
    if (first) {
      const items = [];
      let item = first;
      while (item && item.ordered === first.ordered && item.indent === first.indent) {
        const task = !item.ordered && item.value.match(/^\[([ xX])\][\t ]+(.*)$/);
        const content = [task ? task[2] : item.value];
        i += 1;
        while (i < lines.length && lines[i].trim() && lines[i].match(/^ */)[0].length >= first.indent + 2) {
          content.push(lines[i++].slice(first.indent + 2));
        }
        items.push({ checked: task ? task[1].toLowerCase() === 'x' : null, children: parseMessage(content.join('\n'), depth + 1) });
        item = i < lines.length && listItem(lines[i]);
      }
      blocks.push({ type: first.ordered ? 'ol' : 'ul', start: first.ordered ? first.start : undefined, items }); continue;
    }
    const content = [line]; i += 1;
    while (i < lines.length && !startsBlock(lines[i])) content.push(lines[i++]);
    blocks.push({ type: 'paragraph', children: parseMessageInline(content.join('\n')) });
  }
  return blocks;
}

export function messagePlainText(body) {
  const inline = nodes => nodes.map(node => node.value ?? inline(node.children || [])).join('');
  const blocks = nodes => nodes.map(node => node.items ? node.items.map(item => blocks(item.children)).join('\n')
    : node.type === 'quote' ? blocks(node.children) : node.value ?? inline(node.children || [])).join('\n');
  return blocks(parseMessage(body));
}

// Mentions inside code are examples, not tags. Keep separate text leaves separate
// so formatting inserted halfway through a person's name cannot create a tag.
export function messageTextSegments(body) {
  const segments = [];
  function visit(nodes) {
    for (const node of nodes) {
      if (node.type === 'text') segments.push(node.value);
      else if (node.items) node.items.forEach(item => visit(item.children));
      else if (node.children) visit(node.children);
    }
  }
  visit(parseMessage(body));
  return segments;
}
