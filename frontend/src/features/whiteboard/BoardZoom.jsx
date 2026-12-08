import { useEffect, useRef } from "react";
import { MinusIcon, PlusIcon } from "./components/Icons.jsx";
import { useBoard } from "./context/BoardContext.jsx";

export default function BoardZoom({ fitControl, autoFit }) {
  const { camera, zoomAt, resetView, fitDrawing, elements } = useBoard();
  const fitted = useRef(false);
  useEffect(() => {
    if (!autoFit) {
      fitted.current = false;
      return;
    }
    if (fitted.current) return;
    const frame = requestAnimationFrame(() => {
      fitDrawing();
      fitted.current = true;
    });
    return () => cancelAnimationFrame(frame);
  }, [autoFit, fitDrawing]);
  return (
    <div className="zoom" aria-label="Canvas zoom">
      <button
        type="button"
        aria-label="Zoom out"
        title="Zoom out (−)"
        onClick={() => zoomAt(1 / 1.2)}
        disabled={camera.zoom <= 0.1}
      >
        <MinusIcon size={17} />
      </button>
      <button
        type="button"
        className="zoom-value"
        aria-label="Reset view"
        title="Reset view (0)"
        onClick={resetView}
      >
        {Math.round(camera.zoom * 100)}%
      </button>
      <button
        type="button"
        aria-label="Zoom in"
        title="Zoom in (+)"
        onClick={() => zoomAt(1.2)}
        disabled={camera.zoom >= 4}
      >
        <PlusIcon size={17} />
      </button>
      {fitControl && <button type="button" aria-label="Fit drawing" title="Fit drawing"
        onClick={fitDrawing} disabled={!elements.length}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"
          strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5M9 9h6v6H9z" />
        </svg>
      </button>}
    </div>
  );
}
