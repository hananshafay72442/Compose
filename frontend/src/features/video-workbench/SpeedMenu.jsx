import { useEffect, useId, useLayoutEffect, useRef } from "react";
import { nextRate, speedPresets } from "./utils/speed";

export default function SpeedMenu({ open, setOpen, rate, rates, onRate, disabled, compact }) {
  const id = useId();
  const root = useRef(null);
  const button = useRef(null);
  const panel = useRef(null);
  const slower = nextRate(rates, rate, -1);
  const faster = nextRate(rates, rate, 1);
  const index = Math.max(0, rates.indexOf(rate));

  useLayoutEffect(() => {
    if (open && !compact) {
      panel.current.scrollIntoView({ block: "nearest", inline: "nearest", container: "nearest" });
    }
  }, [open, compact]);

  useEffect(() => {
    if (!open) return;
    function closeOutside(event) {
      if (!root.current?.contains(event.target)) setOpen(false);
    }
    function close() { setOpen(false); }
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
    <div className="wb-speed" ref={root} onKeyDown={event => {
      if (open && event.key === "Escape") {
        event.preventDefault();
        button.current.focus({ preventScroll: true });
        setOpen(false);
      }
    }}>
      <button type="button" className="wb-playback-button" ref={button}
        aria-label="Playback settings" title={`Playback speed · ${rate}× (< / >)`}
        aria-expanded={open} aria-controls={open ? id : undefined} disabled={disabled}
        onClick={() => setOpen(!open)}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
          <path d="m9.7 2-.6 2.5-2.1 1L4.5 5 2.3 9l1.9 1.8v2.4L2.3 15l2.2 4 2.5-.5 2.1 1 .6 2.5h4.6l.6-2.5 2.1-1 2.5.5 2.2-4-1.9-1.8v-2.4L21.7 9l-2.2-4-2.5.5-2.1-1-.6-2.5Z" />
          <circle cx="12" cy="12" r="3.1" />
        </svg>
      </button>
      {open && <div className="wb-speed-panel" id={id} ref={panel} data-above={compact || undefined}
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
              {value === 1 && <small>Normal</small>}
            </button>
          ))}
        </div>
      </div>}
    </div>
  );
}
