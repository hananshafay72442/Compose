import { useEffect, useId, useRef, useState } from "react";
import { formatTime } from "./utils/time";

const icons = {
  play: <path d="m8 5 12 7-12 7Z" fill="currentColor" stroke="none" />,
  pause: <path d="M9 5v14m6-14v14" strokeWidth="3" />,
  back: <><path d="M3 5v5h5m-5 0a9 9 0 0 1 16.1-2M21 13a9 9 0 0 1-15.5 5.5" /><text x="12.5" y="15.5" textAnchor="middle" fill="currentColor" stroke="none" fontSize="7.5">10</text></>,
  forward: <><path d="M21 5v5h-5m5 0a9 9 0 0 0-16.1-2M3 13a9 9 0 0 0 15.5 5.5" /><text x="11.5" y="15.5" textAnchor="middle" fill="currentColor" stroke="none" fontSize="7.5">10</text></>,
  volume: <path d="M3 9h4l5-4v14l-5-4H3zM15 9a4 4 0 0 1 0 6m3-9a8 8 0 0 1 0 12" />,
  mute: <path d="M3 9h4l5-4v14l-5-4H3zm13 0 5 6m0-6-5 6" />,
  cinema: <><rect x="3" y="6" width="18" height="12" rx="1.5" /><path d="M4 9h16M4 15h16" opacity=".5" /></>,
  full: <path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5" />,
  exit: <path d="M4 9h5V4m6 0v5h5m0 6h-5v5m-6 0v-5H4" />,
};

function IconButton({ icon, label, title = label, pressed, onClick, disabled }) {
  return (
    <button
      className="wb-playback-button"
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      title={title}
      disabled={disabled}
      onClick={onClick}
    >
      <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {icons[icon]}
      </svg>
    </button>
  );
}

export default function ControlBar({
  notes, currentTime, duration, activeNoteIds, ready, canStart, isPlaying, isMuted,
  isFullscreen, cinemaMode, volume, rate, rates, onSeek, onVolume, onRate,
  onTogglePlay, onToggleMute, onToggleCinema, onToggleFull,
}) {
  const [hoveredId, setHoveredId] = useState(null);
  const [focusedId, setFocusedId] = useState(null);
  const [touchActive, setTouchActive] = useState(false);
  const touchTimer = useRef(null);
  const tooltipId = useId();
  const total = Number.isFinite(duration) && duration > 0 ? duration : 0;
  const clampTime = time => Math.min(total, Math.max(0, Number(time) || 0));
  const position = clampTime(currentTime);
  const percent = time => total > 0 ? 100 * clampTime(time) / total : 0;
  const activeIds = new Set(activeNoteIds);
  const hovered = ready && total > 0 && notes.find(note => note.id === (focusedId ?? hoveredId));

  useEffect(() => () => clearTimeout(touchTimer.current), []);

  function revealOnTouch(event) {
    if (event.pointerType === "mouse") return;
    setTouchActive(true);
    clearTimeout(touchTimer.current);
    touchTimer.current = setTimeout(() => setTouchActive(false), 1200);
  }

  return (
    <div className="wb-control-deck" data-playing={isPlaying || undefined} data-touch-active={touchActive || undefined} onPointerDown={revealOnTouch}>
      <div className="wb-player-track" style={{ "--seek-progress": `${percent(position)}%` }}>
        <input
          type="range"
          className="wb-seek-range"
          aria-label="Playback position"
          aria-valuetext={`${formatTime(position)} of ${formatTime(total)}`}
          min="0"
          max={total || 1}
          step="any"
          value={position}
          disabled={!ready || !total}
          onChange={event => onSeek(Number(event.target.value))}
        />
        <div className="wb-player-markers">
          {total > 0 && notes.map(note => (
            <button
              key={note.id}
              type="button"
              className="wb-player-marker"
              data-kind={note.kind}
              data-resolved={Boolean(note.resolved)}
              data-active={activeIds.has(note.id) || undefined}
              style={{ left: `${percent(note.time)}%` }}
              aria-label={`Jump to ${note.kind === "question" ? "question" : "note"} at ${formatTime(note.time)}${note.title ? `: ${note.title}` : ""}`}
              aria-describedby={!isFullscreen && hovered?.id === note.id ? tooltipId : undefined}
              title={isFullscreen ? `${note.title || (note.kind === "question" ? "Question" : "Note")} · ${formatTime(note.time)}` : undefined}
              disabled={!ready}
              onPointerEnter={() => setHoveredId(note.id)}
              onPointerLeave={() => setHoveredId(null)}
              onFocus={event => {
                if (event.currentTarget.matches(":focus-visible")) setFocusedId(note.id);
              }}
              onBlur={() => setFocusedId(null)}
              onClick={() => onSeek(note.time)}
            />
          ))}
        </div>
        {hovered && !isFullscreen && (
          <div
            id={tooltipId}
            className="wb-player-marker-tooltip"
            role="tooltip"
            style={{ "--marker-position": `${percent(hovered.time)}%` }}
          >
            <strong>{hovered.title || (hovered.kind === "question" ? "Question" : "Note")}</strong>
            <p>{hovered.content}</p>
            <small>{formatTime(hovered.time)} · {hovered.author}</small>
          </div>
        )}
      </div>
      <div className="wb-playback-collapse">
        <div className="wb-playback-clip">
          <div className="wb-playback-row">
            <IconButton icon={isPlaying ? "pause" : "play"} label={isPlaying ? "Pause" : "Play"} onClick={onTogglePlay} disabled={!ready && !canStart} />
            <IconButton icon="back" label="Back 10 seconds" disabled={!ready || !total} onClick={() => onSeek(clampTime(position - 10))} />
            <IconButton icon="forward" label="Forward 10 seconds" disabled={!ready || !total} onClick={() => onSeek(clampTime(position + 10))} />
            <span className="wb-playback-time"><strong>{formatTime(position)}</strong> / {formatTime(total)}</span>

            <div className="wb-playback-end">
              <div className="wb-playback-volume">
                <IconButton icon={isMuted ? "mute" : "volume"} label={isMuted ? "Unmute" : "Mute"} onClick={onToggleMute} disabled={!ready} />
                <input className="wb-volume-range" type="range" min="0" max="100" value={isMuted ? 0 : volume} aria-label="Volume" disabled={!ready} onChange={event => onVolume(Number(event.target.value))} />
              </div>
              <select className="wb-playback-button wb-playback-rate" aria-label="Playback speed" title="Playback speed" value={rate} disabled={!ready} onChange={event => onRate(Number(event.target.value))}>
                {rates.map(value => <option key={value} value={value}>{value}×</option>)}
              </select>
              {!isFullscreen && <IconButton icon="cinema" label="Cinema mode" title={cinemaMode ? "Exit cinema mode" : "Cinema mode"} pressed={cinemaMode} onClick={onToggleCinema} />}
              <IconButton icon={isFullscreen ? "exit" : "full"} label={isFullscreen ? "Exit fullscreen" : "Fullscreen"} onClick={onToggleFull} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
