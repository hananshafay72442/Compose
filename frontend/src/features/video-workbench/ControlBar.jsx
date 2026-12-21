import { useId, useRef, useState } from "react";
import PlaybackSettings from "./PlaybackSettings";
import MarkerPreview from "./MarkerPreview";
import { formatTime } from "./utils/time";

const icons = {
  play: <path d="m8 5 12 7-12 7Z" fill="currentColor" stroke="none" />,
  pause: <path d="M9 5v14m6-14v14" strokeWidth="3" />,
  volume: <><path d="M2 9h4l6-5v16l-6-5H2Z" fill="currentColor" stroke="none" /><path d="M15 8a5.5 5.5 0 0 1 0 8m3-11a9.4 9.4 0 0 1 0 14" /></>,
  mute: <><path d="M2 9h4l6-5v16l-6-5H2Z" fill="currentColor" stroke="none" /><path d="m16 9 6 6m0-6-6 6" /></>,
  cinema: <><rect x="2" y="5" width="20" height="14" rx="2" /><path d="m9 9-3 3 3 3m6-6 3 3-3 3" /></>,
  full: <path d="M4 10V4h6M4 4l6 6m10 4v6h-6m6 0-6-6" />,
  exit: <path d="M10 4v6H4m6 0L4 4m10 16v-6h6m-6 0 6 6" />,
};

function IconButton({ icon, label, title = label, shortcut, pressed, onClick, disabled }) {
  return (
    <button
      className="wb-playback-button"
      type="button"
      aria-label={label}
      aria-keyshortcuts={shortcut}
      aria-pressed={pressed}
      title={shortcut ? `${title} (${shortcut.replace(" ", " / ")})` : title}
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
  isFullscreen, cinemaMode, controlsActive, boosting, buffered = 0, volume, rate, rates, onSeek, onVolume, onRate,
  onTogglePlay, onToggleMute, onToggleCinema, onToggleFull,
}) {
  const [hoveredId, setHoveredId] = useState(null);
  const [focusedId, setFocusedId] = useState(null);
  const [previewTime, setPreviewTime] = useState(null);
  const [settingsPanel, setSettingsPanel] = useState(null);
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
    <div className="wb-control-deck" data-playing={isPlaying || undefined} data-controls-active={controlsActive || Boolean(settingsPanel) || undefined}
      onKeyDown={event => {
        if (event.key === "Escape") {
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
          aria-keyshortcuts="ArrowLeft ArrowRight J L Home End"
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
      <div className="wb-playback-row">
        <IconButton icon={isPlaying ? "pause" : "play"} label={isPlaying ? "Pause" : "Play"} shortcut="Space K" onClick={onTogglePlay} disabled={!ready && !canStart} />
        <div className="wb-playback-volume">
          <IconButton icon={isMuted ? "mute" : "volume"} label={isMuted ? "Unmute" : "Mute"} shortcut="M" onClick={onToggleMute} disabled={!ready} />
          <input className="wb-volume-range" type="range" min="0" max="100" value={isMuted ? 0 : volume} aria-label="Volume" aria-keyshortcuts="ArrowUp ArrowDown" disabled={!ready} onChange={event => onVolume(Number(event.target.value))} />
        </div>
        {boosting ? <span className="wb-playback-time wb-boost" role="status">{rate}×
          <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M1 3v10l7-5zm7 0v10l7-5z"/></svg>
        </span> : <span className="wb-playback-time" title={isPlaying && rates.includes(2) ? "Hold for 2× speed" : undefined}>{formatTime(position)} / {formatTime(total)}</span>}

        {compact && markerPreview}
        <div className="wb-playback-end">
          <PlaybackSettings open={settingsPanel} setOpen={setSettingsPanel} rate={rate} rates={rates}
            onRate={onRate} disabled={!ready} />
          {!isFullscreen && <IconButton icon="cinema" label="Cinema mode" shortcut="T" title={cinemaMode ? "Exit cinema mode" : "Cinema mode"} pressed={cinemaMode} onClick={onToggleCinema} />}
          <IconButton icon={isFullscreen ? "exit" : "full"} label={isFullscreen ? "Exit fullscreen" : "Fullscreen"} shortcut="F" onClick={onToggleFull} />
        </div>
      </div>
    </div>
  );
}
