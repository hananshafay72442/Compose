import { memo, useMemo } from 'react';
import { mentionPattern } from '../mentions';
import { parseMessage } from '../messageFormatting';

function mentionText(text, mentions, userId) {
  const ranges = new Map();
  for (const member of mentions) {
    if (typeof member.name !== 'string' || !member.name) continue;
    for (const match of text.matchAll(mentionPattern(member.name))) {
      const start = match.index + match[1].length, end = match.index + match[0].length;
      const key = `${start}:${end}`;
      ranges.set(key, { start, end, name: member.name, mine: ranges.get(key)?.mine || member.userId === userId });
    }
  }
  const parts = []; let cursor = 0;
  for (const range of [...ranges.values()].sort((a, b) => a.start - b.start || b.end - a.end)) {
    if (range.start < cursor) continue;
    parts.push(text.slice(cursor, range.start));
    parts.push(<mark key={`${range.start}:${range.end}`} className={`rm-mention${range.mine ? ' rm-mention--me' : ''}`} title={`Tagged ${range.name}`}>{text.slice(range.start, range.end)}</mark>);
    cursor = range.end;
  }
  parts.push(text.slice(cursor));
  return parts;
}

const MessageText = memo(function MessageText({ body = '', mentions = [], userId, footer }) {
  const blocks = useMemo(() => parseMessage(body), [body]);
  function inline(nodes) {
    return nodes.map((node, key) => {
      if (node.type === 'text') return <span key={key}>{mentionText(node.value, mentions, userId)}</span>;
      if (node.type === 'code') return <code key={key}>{node.value}</code>;
      if (node.type === 'link') return <a key={key} href={node.href} target="_blank" rel="noopener noreferrer nofollow ugc">{inline(node.children)}</a>;
      if (node.type === 'boldItalic') return <strong key={key}><em>{inline(node.children)}</em></strong>;
      const Tag = node.type;
      return <Tag key={key}>{inline(node.children)}</Tag>;
    });
  }
  function render(nodes) {
    return nodes.map((node, key) => {
      if (node.type === 'pre') return <pre key={key}><code>{node.value}</code></pre>;
      if (node.type === 'rule') return <hr key={key} />;
      if (node.type === 'quote') return <blockquote key={key}>{render(node.children)}</blockquote>;
      if (node.items) {
        const List = node.type;
        return <List key={key} start={node.start}>{node.items.map((item, index) => <li key={index} className={item.checked === null ? undefined : 'rm-task-item'}>
          {item.checked !== null && <input type="checkbox" checked={item.checked} disabled aria-label={item.checked ? 'Completed checklist item' : 'Incomplete checklist item'} />}
          <div>{render(item.children)}</div>
        </li>)}</List>;
      }
      const Tag = node.type === 'heading' ? `h${node.level}` : 'p';
      const lastParagraph = nodes === blocks && key === blocks.length - 1 && Tag === 'p';
      return <Tag key={key}>{inline(node.children)}{lastParagraph && footer}</Tag>;
    });
  }
  if (!blocks.length) return footer ?? null;
  return <div className="rm-message-text">
    {render(blocks)}
    {blocks.at(-1).type !== 'paragraph' && footer}
  </div>;
});
export default MessageText;
