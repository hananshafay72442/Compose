import { messageTextSegments } from './messageFormatting.js';

export function mentionPattern(name) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[\\s*_~])@${escaped}(?=$|[\\s.,!?;:()\\[\\]{}*_~])`, 'giu');
}

export function selectedMentions(body, members) {
  const segments = messageTextSegments(body);
  return members.filter(member => segments.some(text => mentionPattern(member.name).test(text)))
    .map(member => ({ userId: member.id, name: member.name }));
}

export function replyPreview(message) {
  return message ? { id: message.id, senderId: message.senderId, senderName: message.senderName, body: (message.body || '').slice(0, 240),
    sourceTitle: !message.body && message.kind === 'share' ? message.source?.title : undefined,
    attachmentName: message.attachment?.name || message.attachmentName || null, deleted: Boolean(message.deleted) } : null;
}
