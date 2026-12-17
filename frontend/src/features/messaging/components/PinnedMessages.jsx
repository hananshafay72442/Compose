import { useEffect, useState } from 'react';

export default function PinnedMessages({ pins, onJump }) {
  const [index, setIndex] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [paused, setPaused] = useState(false);
  const count = pins.length;
  const pin = pins[index];

  useEffect(() => {
    if (count < 2 || paused || hovered || focused) return;
    const timer = setInterval(() => setIndex(i => (i + 1) % count), 6000);
    return () => clearInterval(timer);
  }, [count, hovered, focused, paused]);

  return <div className="rm-pins" role="group" aria-label="Pinned messages"
    onPointerEnter={e => { if (e.pointerType === 'mouse') setHovered(true); }}
    onPointerLeave={() => setHovered(false)}
    onFocus={e => setFocused(e.target.matches(':focus-visible'))} onBlur={() => setFocused(false)}>
    <button type="button" className="rm-pin-jump" onClick={() => onJump(pin.id)}
      aria-label={`Go to pinned message ${index + 1} of ${count} from ${pin.senderName}: ${pin.text}`}>
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
        <path d="M7 3h10m-9 0 1 7-3 3v2h12v-2l-3-3 1-7M12 15v6" />
      </svg>
      <span key={pin.id} className="rm-pin-copy">
        <strong>Pinned · <bdi>{pin.senderName}</bdi></strong>
        <span dir="auto">{pin.text}</span>
      </span>
    </button>
    {count > 1 && <>
      <button type="button" className="rm-pin-pause" aria-label={paused ? 'Resume pin rotation' : 'Pause pin rotation'}
        onClick={() => setPaused(value => !value)}>
        <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
          {paused ? <path d="M6 4l10 6-10 6Z" /> : <path d="M7 5v10M13 5v10" />}
        </svg>
      </button>
      <button type="button" className="rm-pin-next" onClick={() => setIndex(i => (i + 1) % count)}
        aria-label={`Next pinned message, showing ${index + 1} of ${count}`}>
        {index + 1}/{count}
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="m6 4 4 4-4 4" /></svg>
      </button>
    </>}
  </div>;
}
