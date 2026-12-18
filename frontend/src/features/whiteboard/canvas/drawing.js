const pathCache = new WeakMap();
const boundsCache = new WeakMap();

export function newActionKey() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
}

function arrowHead(start, end) {
  const angle = Math.atan2(end.y - start.y, end.x - start.x);
  const length = Math.min(18, Math.hypot(end.x - start.x, end.y - start.y) * 0.4);
  return [-Math.PI / 6, Math.PI / 6].map((offset) => ({
    x: end.x - length * Math.cos(angle + offset),
    y: end.y - length * Math.sin(angle + offset),
  }));
}

function buildPath({ points, tool }) {
  const path = new Path2D();
  const [start, end] = points;
  if (!end) return path;

  if (tool === 'rectangle') {
    path.rect(start.x, start.y, end.x - start.x, end.y - start.y);
  } else if (tool === 'ellipse') {
    path.ellipse(
      (start.x + end.x) / 2, (start.y + end.y) / 2,
      Math.abs(end.x - start.x) / 2, Math.abs(end.y - start.y) / 2,
      0, 0, Math.PI * 2,
    );
  } else if (tool === 'line' || tool === 'arrow') {
    path.moveTo(start.x, start.y);
    path.lineTo(end.x, end.y);
    if (tool === 'arrow') {
      const [left, right] = arrowHead(start, end);
      path.moveTo(left.x, left.y);
      path.lineTo(end.x, end.y);
      path.lineTo(right.x, right.y);
    }
  } else if (tool === 'polygon' || tool === 'polyline') {
    path.moveTo(start.x, start.y);
    for (const point of points.slice(1)) path.lineTo(point.x, point.y);
    if (tool === 'polygon') path.closePath();
  } else {
    path.moveTo(start.x, start.y);
    for (let index = 1; index < points.length - 1; index += 1) {
      const point = points[index];
      const next = points[index + 1];
      path.quadraticCurveTo(point.x, point.y, (point.x + next.x) / 2, (point.y + next.y) / 2);
    }
    const last = points.at(-1);
    path.lineTo(last.x, last.y);
  }
  return path;
}

function lineWidth(element) {
  return element.tool === 'eraser' ? element.strokeWidth * 4 : element.strokeWidth;
}

function drawRawElement(ctx, element, cache = true, inkColor) {
  if (element.tool === "sketch") {
    for (const part of element.parts) drawRawElement(ctx, part, cache, inkColor);
    return;
  }
  const { points, tool, color } = element;
  if (!points?.length) return;
  ctx.globalCompositeOperation = tool === 'eraser' ? 'destination-out' : 'source-over';
  ctx.strokeStyle = tool === 'eraser' ? '#000000' : inkColor ? inkColor(color) : color;
  ctx.fillStyle = ctx.strokeStyle;
  ctx.lineWidth = lineWidth(element);

  if (tool === 'text') {
    ctx.font = `${Math.max(16, element.strokeWidth * 6)}px system-ui`;
    ctx.textBaseline = 'top';
    ctx.fillText(element.text, points[0].x, points[0].y);
    return;
  }
  if (points.length === 1) {
    ctx.beginPath();
    ctx.arc(points[0].x, points[0].y, Math.max(ctx.lineWidth / 2, 1), 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  let path = cache ? pathCache.get(element) : null;
  if (!path) {
    path = buildPath(element);
    if (cache) pathCache.set(element, path);
  }
  if (element.fill && (tool === 'rectangle' || tool === 'ellipse' || tool === 'polygon')) {
    ctx.fillStyle = element.fill;
    ctx.fill(path);
  }
  ctx.stroke(path);
}

function hiddenTargets(elements) {
  const hidden = new Set();
  for (const element of elements) {
    if (element.active !== false && element.tool === 'stroke-erase') {
      for (const id of element.targets) hidden.add(id);
    }
  }
  return hidden;
}

const sceneCache = new WeakMap();
const layerCache = new WeakMap();

// Replay transformations rather than changing the original ink. Undoing a move
// therefore restores its position, and partial erasing travels with the object.
export function materializeElements(elements, cache = true) {
  if (cache && sceneCache.has(elements)) return sceneCache.get(elements);
  const objects = [];
  const byId = new Map();
  const hidden = hiddenTargets(elements);
  for (const element of elements) {
    if (element.active === false) continue;
    if (element.tool === 'move') {
      for (const id of element.targets) {
        const object = byId.get(id);
        if (object) { object.offset.x += element.dx; object.offset.y += element.dy; }
      }
    } else if (element.tool === 'eraser') {
      for (const object of objects) {
        if (overlaps(elementBounds(object), elementBounds(element))) {
          object.masks.push({ element, x: -object.offset.x, y: -object.offset.y });
        }
      }
    } else if (element.tool !== 'stroke-erase' && (element.points?.length || element.tool === 'sketch')) {
      const object = { ...element, base: element, offset: { x: 0, y: 0 }, masks: [] };
      objects.push(object);
      if (element.id != null) byId.set(element.id, object);
    }
  }
  const visible = objects.filter(object => !hidden.has(object.id));
  if (cache) sceneCache.set(elements, visible);
  return visible;
}

function drawObject(ctx, object, cache, inkColor) {
  ctx.save();
  ctx.translate(object.offset.x, object.offset.y);
  drawRawElement(ctx, object.base, cache, inkColor);
  for (const mask of object.masks) {
    ctx.save();
    ctx.translate(mask.x, mask.y);
    drawRawElement(ctx, mask.element, cache);
    ctx.restore();
  }
  ctx.restore();
}

export function drawBoard(ctx, elements, drafts = [], inkColor) {
  const all = drafts.length ? [...elements, ...drafts] : elements;
  const objects = materializeElements(all, !drafts.length);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const object of objects) {
    if (!object.masks.length) { drawObject(ctx, object, !drafts.length, inkColor); continue; }
    let layer = layerCache.get(ctx);
    if (!layer) {
      const surface = document.createElement('canvas');
      layer = { surface, context: surface.getContext('2d') };
      layerCache.set(ctx, layer);
    }
    const { surface, context } = layer;
    if (surface.width !== ctx.canvas.width) surface.width = ctx.canvas.width;
    if (surface.height !== ctx.canvas.height) surface.height = ctx.canvas.height;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, surface.width, surface.height);
    context.setTransform(ctx.getTransform());
    context.lineCap = 'round';
    context.lineJoin = 'round';
    drawObject(context, object, !drafts.length, inkColor);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(surface, 0, 0);
    ctx.restore();
  }
  ctx.globalCompositeOperation = 'source-over';
}

function getBounds(points, margin) {
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  for (const { x, y } of points) {
    left = Math.min(left, x);
    top = Math.min(top, y);
    right = Math.max(right, x);
    bottom = Math.max(bottom, y);
  }
  return { left: left - margin, top: top - margin, right: right + margin, bottom: bottom + margin };
}

export function elementBounds(element) {
  if (element.base) {
    const box = elementBounds(element.base);
    return { left: box.left + element.offset.x, right: box.right + element.offset.x,
      top: box.top + element.offset.y, bottom: box.bottom + element.offset.y };
  }
  if (element.tool === "sketch" && !boundsCache.has(element)) {
    const corners = element.parts.flatMap(part => {
      const { left, top, right, bottom } = elementBounds(part);
      return [{ x: left, y: top }, { x: right, y: bottom }];
    });
    boundsCache.set(element, getBounds(corners, 0));
  }
  if (!boundsCache.has(element)) {
    let points = element.tool === 'arrow'
      ? [...element.points, ...arrowHead(...element.points)] : element.points;
    if (element.tool === 'text') {
      const [start] = points;
      const size = Math.max(16, element.strokeWidth * 6);
      const ctx = document.createElement('canvas').getContext('2d');
      ctx.font = `${size}px system-ui`;
      points = [start, { x: start.x + ctx.measureText(element.text).width, y: start.y + size * 1.25 }];
    }
    boundsCache.set(element, getBounds(points, Math.max(lineWidth(element) / 2, 1)));
  }
  return boundsCache.get(element);
}

function overlaps(a, b) {
  return a.left <= b.right && a.right >= b.left && a.top <= b.bottom && a.bottom >= b.top;
}

// Marquee selection uses object bounds, including text and arrowheads. Hidden
// strokes and eraser actions are not selectable drawing objects.
export function selectableElements(elements) {
  return materializeElements(elements);
}

export function selectionBounds(from, to) {
  return getBounds([from, to], 0);
}

export function selectInArea(elements, from, to) {
  const region = selectionBounds(from, to);
  return selectableElements(elements).filter(element => overlaps(region, elementBounds(element)));
}

// Test the same composited ink the user sees, including any earlier partial erasing.
export function createStrokeHitTest() {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  return function collectHits(elements, targets, from, to, radius) {
    const region = getBounds([from, to], radius + 1);
    const objects = materializeElements(elements);
    const width = region.right - region.left;
    const height = region.bottom - region.top;
    const scale = Math.min(2, 112 / Math.max(width, height));
    canvas.width = Math.ceil(width * scale);
    canvas.height = Math.ceil(height * scale);

    for (let index = objects.length - 1; index >= 0; index -= 1) {
      const element = objects[index];
      if (overlaps(region, elementBounds(element)) && !targets.has(element.id) && hitsInk(element)) targets.add(element.id);
    }

    function hitsInk(element) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(scale, 0, 0, scale, -region.left * scale, -region.top * scale);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      drawObject(ctx, element);

      ctx.globalCompositeOperation = 'destination-in';
      ctx.fillStyle = '#000000';
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = radius * 2;
      ctx.beginPath();
      if (from.x === to.x && from.y === to.y) {
        ctx.arc(to.x, to.y, radius, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Draw the swept brush as a filled capsule for one compositing operation.
        const angle = Math.atan2(to.y - from.y, to.x - from.x);
        ctx.arc(from.x, from.y, radius, angle + Math.PI / 2, angle + Math.PI * 1.5);
        ctx.arc(to.x, to.y, radius, angle - Math.PI / 2, angle + Math.PI / 2);
        ctx.closePath();
        ctx.fill();
      }
      const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      for (let offset = 3; offset < pixels.length; offset += 4) {
        if (pixels[offset] > 20) return true;
      }
      return false;
    }
  };
}
