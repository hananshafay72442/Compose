import { useEffect, useId, useRef, useState } from "react";
import { nextRate, speedPresets } from "./utils/speed";

export default function PlaybackSettings({ open, setOpen, rate, rates, onRate, disabled }) {
  const id = useId();
  const root = useRef(null);
  const button = useRef(null);
  const audioButton = useRef(null);
  const [audioVisited, setAudioVisited] = useState(false);
  const audio = open === "audio";
  const speed = open === "speed";
  const slower = nextRate(rates, rate, -1);
  const faster = nextRate(rates, rate, 1);
  const index = Math.max(0, rates.indexOf(rate));

  useEffect(() => {
    if (!open) return;
    function closeOutside(event) {
      if (!root.current?.contains(event.target)) setOpen(null);
    }
    function close() { setOpen(null); }
    document.addEventListener("pointerdown", closeOutside, true);
    document.addEventListener("focusin", closeOutside);
    window.addEventListener("blur", close);
    return () => {
      document.removeEventListener("pointerdown", closeOutside, true);
      document.removeEventListener("focusin", closeOutside);
      window.removeEventListener("blur", close);
    };
  }, [open, setOpen]);

  return (
    <div className="wb-settings" ref={root} onKeyDown={event => {
      if (open && event.key === "Escape") {
        event.preventDefault();
        (audio ? audioButton : button).current.focus({ preventScroll: true });
        setOpen(null);
      }
    }}>
      {/* Only YouTube knows the active track. After opening the guide, avoid
          implying that the original track is still selected. */}
      {!speed && <button type="button" className="wb-playback-button wb-audio" ref={audioButton}
        disabled={disabled} aria-expanded={audio} aria-controls={audio ? id : undefined}
        aria-label="YouTube audio tracks" title="Change audio in YouTube settings"
        onClick={() => {
          setAudioVisited(true);
          setOpen(audio ? null : "audio");
        }}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <path d="M3 10v4m4.5-8v12M12 3v18m4.5-14v10m4.5-7v4" />
        </svg>
        <span>{audioVisited ? "Audio track" : "Original Audio"}</span>
      </button>}
      {audio && <div className="wb-audio-guide" id={id} role="status">
        <strong>YouTube settings → Audio track</strong>
        <span>Use the gear in the video if other tracks are available.</span>
      </div>}
      <button type="button" className="wb-playback-button" ref={button}
        aria-label="Playback settings" title={`Playback speed · ${rate}× (< / >)`}
        aria-expanded={speed} aria-controls={speed ? id : undefined} disabled={disabled}
        onClick={() => setOpen(speed ? null : "speed")}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
          <path d="m9.7 2-.6 2.5-2.1 1L4.5 5 2.3 9l1.9 1.8v2.4L2.3 15l2.2 4 2.5-.5 2.1 1 .6 2.5h4.6l.6-2.5 2.1-1 2.5.5 2.2-4-1.9-1.8v-2.4L21.7 9l-2.2-4-2.5.5-2.1-1-.6-2.5Z" />
          <circle cx="12" cy="12" r="3.1" />
        </svg>
      </button>
      {speed && <div className="wb-speed-panel" id={id}
        role="group" aria-label="Playback speed">
        <output>{rate.toFixed(2)}×</output>
        <div className="wb-speed-adjust">
          <button type="button" aria-label="Decrease speed" disabled={!slower} onClick={() => onRate(slower)}>−</button>
          <input type="range" min="0" max={rates.length - 1} step="1" value={index}
            aria-label="Playback speed" aria-valuetext={`${rate}×`} disabled={rates.length === 1}
            style={{ "--speed-level": `${100 * index / Math.max(1, rates.length - 1)}%` }}
            onChange={event => onRate(rates[Number(event.target.value)])} />
          <button type="button" aria-label="Increase speed" disabled={!faster} onClick={() => onRate(faster)}>+</button>
        </div>
        <div className="wb-speed-presets">
          {speedPresets(rates).map(value => (
            <button type="button" key={value} aria-pressed={value === rate} aria-label={value === 1 ? "Normal speed" : `${value}× speed`}
              onClick={() => onRate(value)}>
              {Number.isInteger(value) ? value.toFixed(1) : value}
            </button>
          ))}
        </div>
      </div>}
    </div>
  );
}
