import { roomRequest } from '../../rooms/workspaceApi';

function queryString(params = {}) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "" && value !== "all") {
      search.set(key, value);
    }
  });
  const text = search.toString();
  return text ? `?${text}` : "";
}

export function createVideoApi(token) {
const root = '/room/' + encodeURIComponent(token) + '/video';
async function request(path, options = {}) {
  return (await roomRequest(root + path.replace(/^\/api/, ''), options)).json().catch(() => null);
}
return {
  listRecordings: () => request('/recordings'),

  resolveRecording: (payload) =>
    request("/api/recordings/resolve", { method: "POST", body: payload }),

  getRecording: (recordingId) => request(`/api/recordings/${recordingId}`),

  deleteRecording: (recordingId) => request(`/recordings/${recordingId}`, { method: "DELETE" }),

  thumbnailUrl: (recordingId) => `/api${root}/recordings/${recordingId}/thumbnail`,

  getRecordingNotes: (recordingId, filters = {}) =>
    request(`/api/recordings/${recordingId}/notes${queryString(filters)}`),

  createNote: (recordingId, payload) =>
    request(`/api/recordings/${recordingId}/notes`, {
      method: "POST",
      body: payload,
    }),

  updateNote: (noteId, payload) =>
    request(`/api/notes/${noteId}`, { method: "PATCH", body: payload }),

  deleteNote: (noteId) =>
    request(`/api/notes/${noteId}`, { method: "DELETE" }),

  resolveNote: (noteId, resolved, resolvedBy) =>
    request(`/api/notes/${noteId}/resolve`, {
      method: "POST",
      body: { resolved, resolved_by: resolvedBy },
    }),

  createReply: (noteId, payload) =>
    request(`/api/notes/${noteId}/replies`, { method: "POST", body: payload }),

  linkDocument: (noteId, payload) =>
    request(`/api/notes/${noteId}/link-document`, {
      method: "POST",
      body: payload,
    }),

  unlinkDocument: (noteId) =>
    request(`/api/notes/${noteId}/link-document`, { method: "DELETE" }),

  createTask: (noteId, payload) =>
    request(`/api/notes/${noteId}/task`, { method: "POST", body: payload }),

  getTasks: (filters = {}) => request(`/api/tasks${queryString(filters)}`),

  updateTask: (taskId, payload) =>
    request(`/api/tasks/${taskId}`, { method: "PATCH", body: payload }),
};

}
