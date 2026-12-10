import { useState } from 'react';
import { useVideo } from './VideoContext';

export default function VideoThumbnail({ recordingId, lazy = false }) {
  const { api } = useVideo();
  const src = api.thumbnailUrl(recordingId);
  const [failedSrc, setFailedSrc] = useState(null);

  return (
    <span className="wb-thumbnail" aria-hidden="true">
      <svg className="wb-thumbnail-fallback" width="34" height="34" viewBox="0 0 24 24" fill="none"
        stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <rect x="2.5" y="5" width="19" height="14" rx="3" />
        <path d="m10 9 5 3-5 3Z" />
      </svg>
      {failedSrc !== src && <img src={src} alt="" loading={lazy ? 'lazy' : 'eager'} decoding="async"
        onError={() => setFailedSrc(src)} />}
    </span>
  );
}
