import { MinusIcon, PlusIcon } from "./components/Icons.jsx";
import { useBoard } from "./context/BoardContext.jsx";

export default function BoardZoom() {
  const { camera, zoomAt, resetView } = useBoard();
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
    </div>
  );
}
