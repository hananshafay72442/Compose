export function mentionPattern(name) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|\\s)@${escaped}(?=$|[\\s.,!?;:()\\[\\]{}])`, 'giu');
}

export function selectedMentions(body, members) {
  return members.filter(member => mentionPattern(member.name).test(body))
    .map(member => ({ userId: member.id, name: member.name }));
}

export function replyPreview(message) {
  return message ? { id: message.id, senderName: message.senderName, body: (message.body || '').slice(0, 240),
    attachmentName: message.attachment?.name || message.attachmentName || null, deleted: Boolean(message.deleted) } : null;
}
