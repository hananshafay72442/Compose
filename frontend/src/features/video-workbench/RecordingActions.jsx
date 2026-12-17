import { useState } from 'react';
import Modal from '../../components/Modal';
import LibraryIcon from '../library/LibraryIcon';
import ShareDialog from '../sharing/ShareDialog';
import { useVideo } from './VideoContext';

export default function RecordingActions({ room, groups, recording, canShare, onDeleted }) {
  const { api, admin } = useVideo();
  const [dialog, setDialog] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const title = recording.title || 'Workbench video';

  async function remove() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await api.deleteRecording(recording.id);
      onDeleted(recording.id);
    } catch (failure) {
      if (failure.status === 404) onDeleted(recording.id);
      else setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  if (room.archived || (!admin && !canShare)) return null;
  return <>
    {canShare && <button type="button" className="wb-button wb-back-button" onClick={() => { setSent(false); setDialog('share'); }}>
      <LibraryIcon name="share" /> Share to group
    </button>}
    {admin && <button type="button" className="wb-button wb-remove-button" aria-label="Delete video" title="Delete video"
      onClick={() => { setError(''); setDialog('delete'); }}>
      <LibraryIcon name="trash" />
    </button>}
    {sent && <small role="status">Shared to group</small>}
    {canShare && dialog === 'share' && <ShareDialog room={room} groups={groups}
      source={{ kind: 'video', id: recording.id, title, version: recording.version }}
      onSent={() => setSent(true)} onClose={() => setDialog(null)} />}
    {admin && dialog === 'delete' && <Modal title="Delete video?" busy={busy} onClose={() => setDialog(null)} className="wb-delete-dialog">
      <p>Delete <strong>{title}</strong> (version {recording.version}) from this room’s Video Workbench?</p>
      <p>This permanently removes its notes, replies and note tasks. The YouTube video and other versions stay available.</p>
      {error && <p role="alert">{error}</p>}
      <div className="wb-video-actions">
        <button type="button" className="wb-button wb-back-button" disabled={busy} onClick={() => setDialog(null)}>Cancel</button>
        <button type="button" className="wb-button wb-remove-button" disabled={busy} onClick={remove}>{busy ? 'Deleting…' : 'Delete video'}</button>
      </div>
    </Modal>}
  </>;
}
