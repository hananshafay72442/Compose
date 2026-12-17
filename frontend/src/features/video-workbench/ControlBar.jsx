import { useId, useRef, useState } from "react";
import MarkerPreview from "./MarkerPreview";
import { formatTime } from "./utils/time";

const icons = {
  play: <path d="m8 5 12 7-12 7Z" fill="currentColor" stroke="none" />,
  pause: <path d="M9 5v14m6-14v14" strokeWidth="3" />,
  back: <><path d="M3 5v5h5m-5 0a9 9 0 0 1 16.1-2M21 13a9 9 0 0 1-15.5 5.5" /><text x="12.5" y="15.5" textAnchor="middle" fill="currentColor" stroke="none" fontSize="7.5">10</text></>,
  forward: <><path d="M21 5v5h-5m5 0a9 9 0 0 0-16.1-2M3 13a9 9 0 0 0 15.5 5.5" /><text x="11.5" y="15.5" textAnchor="middle" fill="currentColor" stroke="none" fontSize="7.5">10</text></>,
  volume: <><path d="M2 9h4l6-5v16l-6-5H2Z" fill="currentColor" stroke="none" /><path d="M15 8a5.5 5.5 0 0 1 0 8m3-11a9.4 9.4 0 0 1 0 14" /></>,
  mute: <><path d="M2 9h4l6-5v16l-6-5H2Z" fill="currentColor" stroke="none" /><path d="m16 9 6 6m0-6-6 6" /></>,
  settings: <><path d="m9.7 2-.6 2.5-2.1 1L4.5 5 2.3 9l1.9 1.8v2.4L2.3 15l2.2 4 2.5-.5 2.1 1 .6 2.5h4.6l.6-2.5 2.1-1 2.5.5 2.2-4-1.9-1.8v-2.4L21.7 9l-2.2-4-2.5.5-2.1-1-.6-2.5Z" /><circle cx="12" cy="12" r="3.1" /></>,
  cinema: <><rect x="2" y="5" width="20" height="14" rx="2" /><path d="m9 9-3 3 3 3m6-6 3 3-3 3" /></>,
  full: <path d="M4 10V4h6M4 4l6 6m10 4v6h-6m6 0-6-6" />,
  exit: <path d="M10 4v6H4m6 0L4 4m10 16v-6h6m-6 0 6 6" />,
};

function IconButton({ icon, label, title = label, shortcut, pressed, expanded, onClick, disabled }) {
  const hint = { ArrowLeft: "←", ArrowRight: "→" }[shortcut] || shortcut;
  return (
    <button
      className="wb-playback-button"
      type="button"
      aria-label={label}
      aria-keyshortcuts={shortcut}
      aria-pressed={pressed}
      aria-expanded={expanded}
      title={hint ? `${title} (${hint})` : title}
      disabled={disabled}
      onClick={onClick}
    >
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {icons[icon]}
      </svg>
    </button>
  );
}

export default function ControlBar({
  notes, currentTime, duration, activeNoteIds, ready, canStart, isPlaying, isMuted,
  isFullscreen, cinemaMode, controlsActive, buffered = 0, volume, rate, rates, onSeek, onVolume, onRate,
  onTogglePlay, onToggleMute, onToggleCinema, onToggleFull,
}) {
  const [hoveredId, setHoveredId] = useState(null);
  const [focusedId, setFocusedId] = useState(null);
  const [previewTime, setPreviewTime] = useState(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const markers = useRef(null);
  const tooltipId = useId();
  const compact = cinemaMode || isFullscreen;
  const total = Number.isFinite(duration) && duration > 0 ? duration : 0;
  const clampTime = time => Math.min(total, Math.max(0, Number(time) || 0));
  const position = clampTime(currentTime);
  const percent = time => total > 0 ? 100 * clampTime(time) / total : 0;
  const activeIds = new Set(activeNoteIds);
  const hovered = ready && total > 0 && notes.find(note => note.id === (hoveredId ?? focusedId));

  function previewSeek(event) {
    if (!ready || !total) return;
    const { left, width } = markers.current.getBoundingClientRect();
    if (!width) return;
    setHoveredId(null);
    setPreviewTime(clampTime((event.clientX - left) * total / width));
  }

  const markerPreview = hovered && (
    <MarkerPreview id={tooltipId} note={hovered} percent={percent(hovered.time)} compact={compact} />
  );

  return (
    <div className="wb-control-deck" data-playing={isPlaying || undefined} data-controls-active={controlsActive || settingsOpen || undefined}
      onKeyDown={event => {
        if (event.key === "Escape") {
          if (settingsOpen) event.currentTarget.querySelector('[aria-label="Playback settings"]').focus();
          setSettingsOpen(false);
          setHoveredId(null);
          setFocusedId(null);
          setPreviewTime(null);
        }
      }}>
      <div className="wb-player-track" style={{ "--seek-progress": `${percent(position)}%`, "--seek-buffered": `${100 * buffered}%` }}
        onPointerLeave={() => { setHoveredId(null); setPreviewTime(null); }}>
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
          onPointerMove={previewSeek}
          onPointerDown={previewSeek}
          onPointerUp={event => { if (event.pointerType === "touch") setPreviewTime(null); }}
          onChange={event => onSeek(Number(event.target.value))}
        />
        <div className="wb-player-markers" ref={markers}>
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
              aria-describedby={hovered?.id === note.id ? tooltipId : undefined}
              disabled={!ready}
              onPointerEnter={() => { setHoveredId(note.id); setPreviewTime(null); }}
              onPointerLeave={() => { if (compact) setHoveredId(null); }}
              onFocus={event => {
                if (event.currentTarget.matches(":focus-visible")) setFocusedId(note.id);
              }}
              onBlur={() => setFocusedId(null)}
              onClick={() => onSeek(note.time)}
            />
          ))}
        </div>
        {!compact && markerPreview}
        {!hovered && previewTime !== null && <span className="wb-seek-preview" aria-hidden="true"
          style={{ "--preview-position": `${percent(previewTime)}%` }}>{formatTime(previewTime)}</span>}
      </div>
      <div className="wb-playback-row" data-settings={settingsOpen || undefined}>
        <IconButton icon={isPlaying ? "pause" : "play"} label={isPlaying ? "Pause" : "Play"} shortcut="Space" onClick={onTogglePlay} disabled={!ready && !canStart} />
        <div className="wb-playback-volume">
          <IconButton icon={isMuted ? "mute" : "volume"} label={isMuted ? "Unmute" : "Mute"} onClick={onToggleMute} disabled={!ready} />
          <input className="wb-volume-range" type="range" min="0" max="100" value={isMuted ? 0 : volume} aria-label="Volume" disabled={!ready} onChange={event => onVolume(Number(event.target.value))} />
        </div>
        <span className="wb-playback-time">{formatTime(position)} / {formatTime(total)}</span>

        {compact && markerPreview}
        <div className="wb-playback-end" onBlur={event => {
          if (!event.currentTarget.contains(event.relatedTarget)) setSettingsOpen(false);
        }}>
          <IconButton icon="settings" label="Playback settings" expanded={settingsOpen} disabled={!ready} onClick={() => setSettingsOpen(open => !open)} />
          <div className="wb-playback-options" hidden={!settingsOpen}>
            <IconButton icon="back" label="Back 10 seconds" shortcut="ArrowLeft" disabled={!ready || !total} onClick={() => onSeek(clampTime(position - 10))} />
            <IconButton icon="forward" label="Forward 10 seconds" shortcut="ArrowRight" disabled={!ready || !total} onClick={() => onSeek(clampTime(position + 10))} />
            <label><span>Speed</span>
              <select className="wb-playback-button wb-playback-rate" aria-label="Playback speed" value={rate} disabled={!ready} onChange={event => onRate(Number(event.target.value))}>
                {rates.map(value => <option key={value} value={value}>{value}×</option>)}
              </select>
            </label>
          </div>
          {!isFullscreen && <IconButton icon="cinema" label="Cinema mode" shortcut="T" title={cinemaMode ? "Exit cinema mode" : "Cinema mode"} pressed={cinemaMode} onClick={onToggleCinema} />}
          <IconButton icon={isFullscreen ? "exit" : "full"} label={isFullscreen ? "Exit fullscreen" : "Fullscreen"} shortcut="F" onClick={onToggleFull} />
        </div>
      </div>
    </div>
  );
}
