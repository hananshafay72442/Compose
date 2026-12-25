const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });

export function dayLabel(day, now = new Date()) {
  if (day.toDateString() === now.toDateString()) return 'Today';
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  return day.toDateString() === yesterday.toDateString() ? 'Yesterday' : dateFormat.format(day);
}

export function followsMessage(message, previous) {
  if (!previous || message.senderId !== previous.senderId) return false;
  const current = new Date(message.createdAt);
  const prior = new Date(previous.createdAt);
  const gap = current - prior;
  return gap >= 0 && gap <= 5 * 60000 && current.toDateString() === prior.toDateString();
}
