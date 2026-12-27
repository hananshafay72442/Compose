import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import Modal from '../../../components/Modal';
import LibraryIcon from '../../library/LibraryIcon';
import { chatKey, recentImage, rememberImage } from '../chatCache';
import { messagingApi } from '../services/messagingApi';

export default function ChatImage({ message, userId, stamp, onDownload }) {
  const { roomId, groupId, attachment } = message;
  const { id, name } = attachment;
  const box = useRef(null);
  const [visible, setVisible] = useState(false);
  const [url, setUrl] = useState('');
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);

  // Ignore background tabs and fast scrolling. Release off-screen object URLs after a
  // short grace period so paging through a long chat doesn't pin every original.
  useEffect(() => {
    let timer, inView = false;
    function schedule() {
      clearTimeout(timer);
      const show = inView && !document.hidden;
      timer = setTimeout(() => setVisible(show), show ? 140 : 10000);
    }
    const observer = new IntersectionObserver(entries => {
      inView = entries.at(-1).isIntersecting;
      schedule();
    });
    observer.observe(box.current);
    document.addEventListener('visibilitychange', schedule);
    return () => {
      clearTimeout(timer);
      observer.disconnect();
      document.removeEventListener('visibilitychange', schedule);
    };
  }, []);

  const active = visible || open;
  useEffect(() => {
    if (!active || failed) return;
    const key = chatKey(userId, roomId, groupId);
    const controller = new AbortController();
    const { signal } = controller;
    let objectUrl;
    async function load() {
      try {
        let blob = recentImage(key, id);
        if (!blob) {
          blob = await messagingApi(roomId, groupId).readFile(id, signal);
          if (signal.aborted) return;
          if (!['image/png', 'image/jpeg'].includes(blob.type)) throw new Error('Invalid image');
          rememberImage(key, id, blob);
        }
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      } catch {
        if (!signal.aborted) setFailed(true);
      }
    }
    load();
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      setUrl('');
    };
  }, [active, failed, userId, roomId, groupId, id]);

  return <div className="rm-photo" ref={box}>
    {failed ? <button type="button" className="rm-photo-fallback" onClick={() => onDownload(attachment)}>
      <LibraryIcon name="download" size={22} />Download {name}
    </button> : <button className="rm-photo-open" type="button" disabled={!url} aria-haspopup="dialog"
      aria-label={`Open image ${name}`} onClick={() => setOpen(true)}>
      {url ? <img src={url} alt={name} draggable="false" decoding="async" onError={() => { setOpen(false); setFailed(true); }} />
        : <span className="rm-history-spinner" aria-hidden="true" />}
    </button>}
    {stamp}
    {open && <ImageViewer url={url} name={name} onClose={() => setOpen(false)} />}
  </div>;
}

export function ImageViewer({ url, name, onClose }) {
  const viewport = useRef(null);
  const [zoom, setZoom] = useState(1);
  const [ratio, setRatio] = useState(1);
  const center = useRef([0.5, 0.5]);

  function changeZoom(next) {
    const el = viewport.current;
    center.current = [(el.scrollLeft + el.clientWidth / 2) / el.scrollWidth,
      (el.scrollTop + el.clientHeight / 2) / el.scrollHeight];
    setZoom(next);
  }
  useLayoutEffect(() => {
    const el = viewport.current;
    el.scrollLeft = center.current[0] * el.scrollWidth - el.clientWidth / 2;
    el.scrollTop = center.current[1] * el.scrollHeight - el.clientHeight / 2;
  }, [zoom]);

  return <Modal className="rm-photo-viewer" title={name} onClose={onClose}>
    <div ref={viewport} className="rm-photo-stage" tabIndex={0} aria-label="Image preview"
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}
      onDoubleClick={() => changeZoom(zoom === 1 ? 2 : 1)}>
      <img src={url} alt={name} draggable="false" style={{ '--zoom': zoom, '--ratio': ratio }}
        onLoad={({ currentTarget }) => setRatio(currentTarget.naturalWidth / currentTarget.naturalHeight)} />
    </div>
    <div className="rm-photo-tools">
      <button type="button" aria-label="Zoom out" title="Zoom out" disabled={zoom === 1} onClick={() => changeZoom(zoom - 0.5)}>−</button>
      <button type="button" aria-label="Fit image" title="Fit image" onClick={() => changeZoom(1)}>{zoom * 100}%</button>
      <button type="button" aria-label="Zoom in" title="Zoom in" disabled={zoom >= 5} onClick={() => changeZoom(zoom + 0.5)}>+</button>
      <a href={url} download={name}><LibraryIcon name="download" size={20} />Download</a>
    </div>
  </Modal>;
}
