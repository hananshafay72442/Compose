import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { VideoProvider, useVideo } from './VideoContext';
import Workbench from './Workbench';
import VideoLibraryLoading from './VideoLibraryLoading';
import getYoutubeId from './utils/youtube';
import './workbench.css';

export default function RoomVideos({ room, currentUser }) {
  return <VideoProvider room={room}><VideoLibrary room={room} currentUser={currentUser} /></VideoProvider>;
}

function VideoLibrary({ room, currentUser }) {
  const { api, admin, revision } = useVideo();
  const [recordings, setRecordings] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [params, setParams] = useSearchParams();
  const linkedId = Number(params.get('recording'));
  const [linkedRecording, setLinkedRecording] = useState(null);
  const [link, setLink] = useState('');
  const [version, setVersion] = useState(1);
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const canShare = !room.archived && (room.effectivePermissions?.share_videos ?? (room.settings.videoSharingMode === 'all' || (admin && room.settings.videoSharingMode === 'admins')));
  useEffect(() => {
    let stopped = false;
    let timer;
    async function poll() {
      try {
        const data = await api.listRecordings();
        if (!stopped) { setRecordings(data.recordings); setSelectedId(value => value || data.recordings[0]?.id || null); setError(''); }
      } catch (err) { if (!stopped) setError(err.message); }
      finally { if (!stopped) timer = setTimeout(poll, document.hidden ? 60000 : 15000); }
    }
    poll();
    return () => { stopped = true; clearTimeout(timer); };
  }, [api, revision]);
  useEffect(() => {
    if (!Number.isInteger(linkedId) || linkedId < 1 || linkedId > 2147483647) return;
    let active = true;
    api.getRecording(linkedId).then(result => { if (active) setLinkedRecording(result.recording); })
      .catch(err => { if (active) setError(err.message); });
    return () => { active = false; };
  }, [api, linkedId]);
  const available = linkedRecording?.id === linkedId && !recordings?.some(item => item.id === linkedId)
    ? [linkedRecording, ...(recordings || [])] : recordings;
  const selected = available?.find(item => item.id === (linkedId || selectedId)) || available?.[0];
  function chooseRecording(id) {
    setSelectedId(id);
    if (linkedId) setParams(current => { current.delete('recording'); current.delete('note'); return current; });
  }
  async function share(event) {
    event.preventDefault();
    const videoId = getYoutubeId(link.trim());
    if (!videoId) { setError('Paste a valid YouTube link.'); return; }
    setBusy(true); setError('');
    try {
      const { recording } = await api.resolveRecording({ external_id: videoId, source_url: link.trim(), version: Number(version), title: title.trim() });
      setRecordings(items => [recording, ...(items || []).filter(item => item.id !== recording.id)]);
      chooseRecording(recording.id); setLink(''); setTitle('');
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  return <div className="video-workbench wb-library">
    <div className="wb-card-head"><div><p className="wb-eyebrow">Room recordings</p><h2>Watch, annotate, discuss.</h2></div>
      {recordings && <span className="wb-version-pill">{recordings.length} shared</span>}</div>
    {canShare ? <form className="wb-load-form" onSubmit={share}>
      <label className="wb-field wb-load-link"><span>YouTube link</span><input type="url" required value={link} onChange={event => setLink(event.target.value)} placeholder="https://www.youtube.com/watch?v=…" maxLength={1000} disabled={busy} /></label>
      <label className="wb-field"><span>Title</span><input value={title} onChange={event => setTitle(event.target.value)} placeholder="e.g. Sprint review" maxLength={255} disabled={busy} /></label>
      <label className="wb-field wb-version-field"><span>Version</span><input type="number" required min="1" max="2147483647" step="1" value={version} onChange={event => setVersion(event.target.value)} disabled={busy} /></label>
      <button type="submit" className="wb-button wb-button-primary" disabled={busy}>{busy ? 'Sharing…' : 'Share video'}</button>
    </form> : <p className="wb-hint">{room.settings.videoSharingMode === 'disabled' ? 'Video sharing is paused.' : 'Your permissions do not allow sharing videos.'} You can watch shared recordings below.</p>}
    {error && <p className="wb-inline-error" role="alert">{error}</p>}
    {!recordings ? !error && <VideoLibraryLoading /> : !recordings.length ? <div className="wb-empty"><strong>Your room’s video library</strong><p>Share a recording to keep notes and questions attached to the exact moment. Each version keeps its own discussion.</p></div> : <>
      <label className="wb-field wb-library-select"><span>Shared recording</span><select value={selected?.id || ''} onChange={event => chooseRecording(Number(event.target.value))}>{available.map(item => <option key={item.id} value={item.id}>{item.title || item.external_id} · Version {item.version}</option>)}</select></label>
      {selected && <Workbench key={selected.id} initialRecording={selected} currentUser={currentUser}
        focusedNote={selected.id === linkedId ? Number(params.get('note')) : null} />}
    </>}
  </div>;
}
