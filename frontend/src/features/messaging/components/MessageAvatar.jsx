export default function MessageAvatar({ name }) {
  const words = typeof name === 'string' ? name.trim().split(/\s+/).filter(Boolean) : [];
  const first = words.length ? Array.from(words[0])[0] : '';
  const last = words.length > 1 ? Array.from(words.at(-1))[0] : '';
  const initials = (first + last).toLocaleUpperCase() || '?';

  return <span className="rm-message-avatar" title={name || 'Room member'} aria-hidden="true">{initials}</span>;
}
