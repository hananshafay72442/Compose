import { mentionPattern } from '../mentions';

export default function MessageText({ body = '', mentions = [], userId }) {
  if (!body) return null;
  const ranges = new Map();
  for (const member of mentions) {
    if (typeof member.name !== 'string' || !member.name) continue;
    for (const match of body.matchAll(mentionPattern(member.name))) {
      const start = match.index + match[1].length;
      const end = match.index + match[0].length;
      const key = `${start}:${end}`;
      ranges.set(key, { start, end, name: member.name,
        mine: ranges.get(key)?.mine || member.userId === userId });
    }
  }
  const parts = [];
  let cursor = 0;
  for (const range of [...ranges.values()].sort((a, b) => a.start - b.start || b.end - a.end)) {
    if (range.start < cursor) continue;
    parts.push(body.slice(cursor, range.start));
    parts.push(<mark key={`${range.start}:${range.end}`} className={`rm-mention${range.mine ? ' rm-mention--me' : ''}`} title={`Tagged ${range.name}`}>{body.slice(range.start, range.end)}</mark>);
    cursor = range.end;
  }
  parts.push(body.slice(cursor));
  return <p>{parts}</p>;
}
