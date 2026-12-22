import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useSearchParams } from 'react-router';
import { VideoProvider, useVideo } from './VideoContext';
import RecordingActions from './RecordingActions';
import Workbench from './Workbench';
import VideoLibraryLoading from './VideoLibraryLoading';
import VideoThumbnail from './VideoThumbnail';
import getYoutubeId from './utils/youtube';
import './workbench.css';

const desktopVideoQuery = '(min-width: 801px)';
function subscribeDesktop(notify) { const media=matchMedia(desktopVideoQuery); media.addEventListener('change',notify); return ()=>media.removeEventListener('change',notify); }
function isDesktop() { return matchMedia(desktopVideoQuery).matches; }

export default function RoomVideos({ room, groups, currentUser }) {
  return <VideoProvider room={room}><VideoLibrary room={room} groups={groups} currentUser={currentUser} /></VideoProvider>;
}

function VideoLibrary({ room, groups, currentUser }) {
  const { api, admin, revision } = useVideo();
  const desktop = useSyncExternalStore(subscribeDesktop,isDesktop);
  const [query,setQuery] = useState('');
  const [showShare,setShowShare] = useState(false);
  const [recordings, setRecordings] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [params, setParams] = useSearchParams();
  const linkedId = Number(params.get('recording'));
  const [unavailableId, setUnavailableId] = useState(null);
  const [link, setLink] = useState('');
  const [version, setVersion] = useState(1);
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const headingRef = useRef(null);
  const returningToLibrary = useRef(false);
  const canShare = !room.archived && (room.effectivePermissions?.share_videos ?? (room.settings.videoSharingMode === 'all' || (admin && room.settings.videoSharingMode === 'admins')));
  useEffect(() => {
    let stopped = false;
    let timer;
    async function poll() {
      try {
        const { recordings: items } = await api.listRecordings();
        if (stopped) return;
        // A shared version may be older than the library's first page.
        let extra = null;
        if (Number.isInteger(linkedId) && linkedId > 0 && linkedId <= 2147483647 && !items.some(item => item.id === linkedId)) {
          try {
            extra = (await api.getRecording(linkedId)).recording;
          } catch (err) {
            if (err.status !== 404) throw err;
          }
        }
        if (!stopped) {
          const available = extra ? [extra, ...items] : items;
          setRecordings(available);
          setUnavailableId(linkedId && !available.some(item => item.id === linkedId) ? linkedId : null);
          setError('');
        }
      } catch (err) { if (!stopped) setError(err.message); }
      finally { if (!stopped) timer = setTimeout(poll, document.hidden ? 60000 : 15000); }
    }
    poll();
    return () => { stopped = true; clearTimeout(timer); };
  }, [api, revision, linkedId]);
  const selected = desktop || linkedId ? recordings?.find(item => item.id === linkedId)
    : recordings?.find(item => item.id === selectedId) || recordings?.[0];
  const detail = Boolean(desktop && linkedId);
  const visible = (recordings || []).filter(item => String(item.title || item.external_id).toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  useEffect(() => {
    if (!detail && returningToLibrary.current) {
      returningToLibrary.current = false;
      headingRef.current?.focus();
    }
  }, [detail]);

  function chooseRecording(id) {
    setSelectedId(id);
    if (desktop || linkedId) setParams(current => {
      const next=new URLSearchParams(current);
      if (desktop) next.set('recording',String(id)); else next.delete('recording');
      next.delete('note'); return next;
    });
  }
  function backToVideos() {
    returningToLibrary.current = true;
    setSelectedId(null);
    setParams(current=>{const next=new URLSearchParams(current);next.delete('recording');next.delete('note');return next;});
  }
  async function share(event) {
    event.preventDefault();
    const videoId = getYoutubeId(link.trim());
    if (!videoId) { setError('Paste a valid YouTube link.'); return; }
    setBusy(true); setError('');
    try {
      const { recording } = await api.resolveRecording({ external_id: videoId, source_url: link.trim(), version: Number(version), title: title.trim() });
      setRecordings(items => [recording, ...(items || []).filter(item => item.id !== recording.id)]);
      chooseRecording(recording.id); setLink(''); setTitle(''); setShowShare(false);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  function onDeleted(id) {
    setRecordings(items => items.filter(item => item.id !== id));
    backToVideos();
  }
  const actions = selected && !room.archived && (admin || canShare) && <RecordingActions key={selected.id} room={room} groups={groups} recording={selected}
    canShare={canShare} onDeleted={onDeleted} />;
  const heading = cinemaButton => <div className="wb-card-head wb-library-heading">
      {desktop ? <div>
        <h2 ref={headingRef} tabIndex={-1}>{detail ? (selected?.title || 'YouTube video') : 'Video Workbench'}</h2>
        <p className="wb-hint">{detail ? (selected && `Version ${selected.version} · Video Workbench`) : 'Review YouTube videos and capture timestamped notes.'}</p>
      </div> : <h2>Video Workbench</h2>}
      {detail ? <div className="wb-video-actions">{cinemaButton}{actions}<button type="button" className="wb-button wb-back-button" onClick={backToVideos}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M19 12H5m7-7-7 7 7 7" />
        </svg>
        Back to videos
      </button></div> : canShare ? <button type="button" className="wb-button wb-button-primary" aria-expanded={showShare} onClick={()=>setShowShare(value=>!value)}>{showShare ? 'Cancel' : desktop ? 'Add YouTube video' : 'Add video'}</button> : recordings && <span className="wb-version-pill">{recordings.length} shared</span>}</div>;
  const showReviewHeading = detail && Boolean(recordings && selected);

  return <div className="video-workbench wb-library" data-desktop-video={desktop || undefined} data-video-detail={detail || undefined}>
    {!showReviewHeading && heading()}
    {canShare && showShare && !detail ? <form className="wb-load-form" onSubmit={share}>
      <label className="wb-field wb-load-link"><span>YouTube link</span><input type="url" required value={link} onChange={event => setLink(event.target.value)} placeholder="https://www.youtube.com/watch?v=…" maxLength={1000} disabled={busy} /></label>
      <label className="wb-field"><span>Title</span><input value={title} onChange={event => setTitle(event.target.value)} placeholder="e.g. Sprint review" maxLength={255} disabled={busy} /></label>
      <label className="wb-field wb-version-field"><span>Version</span><input type="number" required min="1" max="2147483647" step="1" value={version} onChange={event => setVersion(event.target.value)} disabled={busy} /></label>
      <button type="submit" className="wb-button wb-button-primary" disabled={busy}>{busy ? 'Adding…' : 'Add to Workbench'}</button>
    </form> : !canShare && <p className="wb-hint">{room.settings.videoSharingMode === 'disabled' ? 'Video sharing is paused.' : 'Your permissions do not allow sharing videos.'} You can watch shared YouTube videos.</p>}
    {error && <p className="wb-inline-error" role="alert">{error}</p>}
    {linkedId && unavailableId === linkedId && !selected ? <div className="wb-empty" role="status">
      <strong>This video is no longer available in this room.</strong>
      {!desktop && <button type="button" className="wb-button wb-back-button" onClick={backToVideos}>Back to videos</button>}
    </div> : !recordings ? !error && <VideoLibraryLoading detail={detail} /> : !recordings.length ? <div className="wb-empty"><strong>Your room’s video library</strong><p>Share a YouTube link to keep notes and questions attached to the exact moment. Each version keeps its own discussion.</p></div> : <>
      {desktop && !detail ? <>
        <label className="wb-field wb-video-search"><span>Search YouTube videos</span><input type="search" value={query} placeholder="Search videos…" onChange={event=>setQuery(event.target.value)}/></label>
        <div className="wb-video-grid">{visible.map(item=><button type="button" className="wb-video-card" key={item.id} onClick={()=>chooseRecording(item.id)}>
          <span className="wb-video-card-preview"><VideoThumbnail recordingId={item.id} lazy /></span>
          <span className="wb-video-card-copy"><strong>{item.title || item.external_id}</strong><small>Version {item.version}</small><span>Open video →</span></span>
        </button>)}</div>
        {!visible.length && <p className="wb-hint" role="status">No videos match your search.</p>}
      </> : <>
        {!desktop && <label className="wb-field wb-library-select"><span>Workbench video</span><select value={selected?.id || ''} onChange={event => chooseRecording(Number(event.target.value))}>{recordings.map(item => <option key={item.id} value={item.id}>{item.title || item.external_id} (Version {item.version})</option>)}</select></label>}
        {!selected && <p role="status" className="wb-hint">Loading video…</p>}
        {selected && <Workbench key={selected.id} initialRecording={selected} currentUser={currentUser}
          renderReviewHeading={showReviewHeading ? heading : cinemaButton => <div className="wb-video-actions">{cinemaButton}{actions}</div>}
          focusedNote={selected.id === linkedId ? Number(params.get('note')) : null} />}
      </>}
    </>}
  </div>;
}
