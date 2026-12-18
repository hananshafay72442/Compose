import { elementBounds, selectableElements } from '../canvas/drawing.js';

const pointCounts = {
  line: [2, 2], arrow: [2, 2], rectangle: [2, 2], ellipse: [2, 2],
  polygon: [3, 16], polyline: [2, 16], text: [1, 1],
};

function markFromLegacyRow(row) {
  const [tool, x, y, a, b, color] = row;
  return tool === 'text'
    ? { tool, text: a, color: b, points: [{ x, y }] }
    : { tool, color, points: [{ x, y }, { x: a, y: b }] };
}

export function readGeneratedDrawing(shapes) {
  const unusable = 'The drawing server returned unusable shapes. Try again.';
  if (!Array.isArray(shapes) || !shapes.length || shapes.length > 32) throw new Error(unusable);

  // A running Flask process can still return the earlier coordinate rows after a frontend update.
  const legacy = shapes.some(Array.isArray);
  const marks = shapes.map(shape => {
    const mark = Array.isArray(shape) ? markFromLegacyRow(shape) : shape;
    if (!mark || !Object.hasOwn(pointCounts, mark.tool)) throw new Error(unusable);
    const [min, max] = pointCounts[mark.tool];
    if (!Array.isArray(mark.points) || mark.points.length < min || mark.points.length > max
      || mark.points.some(point => !Number.isFinite(point?.x) || !Number.isFinite(point?.y))
      || typeof mark.color !== 'string'
      || (mark.tool === 'text' && typeof mark.text !== 'string')) {
      throw new Error(unusable);
    }
    return mark;
  });
  return { marks, legacy };
}

// Camera coordinates are in CSS pixels. Leave room for the toolbar, chat and zoom controls.
export function placeSketch(marks, { camera, elements }, width, height, panelWidth, local) {
  const { zoom, x, y } = camera;
  const left = width <= 600 ? 18 : 85;
  const top = 78;
  const w = Math.max(60, width - left - 20 - panelWidth);
  const h = Math.max(60, height - top - (width <= 600 || height <= 525 ? 125 : 78));
  const points = marks.flatMap(mark => mark.points);
  const minX = Math.min(...points.map(p => p.x));
  const minY = Math.min(...points.map(p => p.y));
  const spanX = local ? Math.max(90, Math.max(...points.map(p => p.x)) - minX) : 600;
  const spanY = local ? Math.max(90, Math.max(...points.map(p => p.y)) - minY) : 400;
  const scale = Math.min(local ? 1.85 : 1, w * .9 / spanX, h * .9 / spanY);
  const boxes = selectableElements(elements).map(elementBounds);
  const positions = [[.5,.5],[0,0],[1,0],[0,1],[1,1],[0,.5],[1,.5],[.5,0],[.5,1]];
  const candidates = positions.map(([u,v]) => {
    const cx = left + spanX * scale / 2 + u * (w - spanX * scale);
    const cy = top + spanY * scale / 2 + v * (h - spanY * scale);
    const dx = (cx - x) / zoom, dy = (cy - y) / zoom;
    const rx = (spanX * scale / 2 + 10) / zoom, ry = (spanY * scale / 2 + 10) / zoom;
    const hits = boxes.filter(b => b.left < dx + rx && b.right > dx - rx && b.top < dy + ry && b.bottom > dy - ry).length;
    return { dx, dy, hits };
  });
  const { dx, dy } = candidates.sort((a,b) => a.hits - b.hits)[0];
  const centerX = local ? (minX + Math.max(...points.map(p => p.x))) / 2 : 300;
  const centerY = local ? (minY + Math.max(...points.map(p => p.y))) / 2 : 200;
  const parts = marks.map(mark => ({
    ...mark,
    strokeWidth: Math.max(1, Math.min(64, (mark.tool === 'text' ? 3.3 * scale : 2.7) / zoom)),
    points: mark.points.map(p => ({
      x: dx + (p.x - centerX) * scale / zoom,
      y: dy + (p.y - centerY) * scale / zoom,
    })),
  }));
  return { tool: 'sketch', points: [], parts };
}
