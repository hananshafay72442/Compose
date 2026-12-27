import { roomRequest } from '../../rooms/workspaceApi';

export function messagingApi(roomId, groupId) {
  const root = `/rooms/${roomId}/groups/${groupId}/messages`;
  async function readFile(id, signal) {
    return (await roomRequest(`${root}/files/${id}`, { signal })).blob();
  }
  return {
    readFile,
    async history(signal, before) {
      return (await roomRequest(root + (before ? `?before=${before}` : ''), { signal })).json();
    },
    async markSeen(messageIds) {
      await roomRequest(root + '/seen', { method: 'PUT', body: { messageIds } });
    },
    async pin(messageId, pinned) {
      return (await roomRequest(`${root}/${messageId}/pin`, { method: 'PUT', body: { pinned } })).json();
    },
    async send(body, clientId, context = {}) {
      return (await roomRequest(root, { method: 'POST', body: { body, clientId, replyToId: context.replyToId || null, mentionIds: context.mentionIds || [] } })).json();
    },
    async remove(messageId, reason) {
      await roomRequest(`${root}/${messageId}`, { method: 'DELETE', body: reason ? { reason } : undefined });
    },
    async report(messageId, reason) {
      await roomRequest(`${root}/${messageId}/reports`, { method: 'POST', body: { reason } });
    },
    async upload(file, caption, context = {}) {
      const body = new FormData();
      body.append('file', file);
      if (caption) body.append('body', caption);
      if (context.replyToId) body.append('replyToId', String(context.replyToId));
      body.append('mentionIds', JSON.stringify(context.mentionIds || []));
      return (await roomRequest(root + '/upload', { method: 'POST', body })).json();
    },
    async download({ id, name }) {
      const url = URL.createObjectURL(await readFile(id));
      const link = document.createElement('a');
      link.href = url;
      link.download = name;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
  };
}

