import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from 'react';
import Modal from '../../components/Modal';
import { useBoard } from './context/BoardContext.jsx';
import { useTool } from './context/ToolContext.jsx';
import { createStrokeHitTest, drawBoard, elementBounds, newActionKey, selectableElements, selectInArea, selectionBounds } from './canvas/drawing.js';

const MAX_POINTS = 5000;
const BRUSH_RADIUS = { partial: 12, full: 7 };

function pointAt(event, rect, camera) {
  return {
    x: (event.clientX - rect.left - camera.x) / camera.zoom,
    y: (event.clientY - rect.top - camera.y) / camera.zoom,
  };
}

function validShape(gesture) {
  const { tool, points } = gesture.element;
  if (!gesture.shape) return true;
  const [a, b] = points;
  if (tool === 'line' || tool === 'arrow') return Math.hypot(a.x - b.x, a.y - b.y) >= 1;
  return Math.abs(a.x - b.x) >= 1 && Math.abs(a.y - b.y) >= 1;
}

function legibleDarkInk(ink) {
  if (typeof ink !== 'string' || !ink.startsWith('#')) return ink;
  const hex = ink.slice(1);
  const expanded = hex.length < 5 ? [...hex].map(digit => digit + digit).join('') : hex;
  const channels = expanded.slice(0, 6).match(/.{2}/g).map(pair => Number.parseInt(pair, 16));
  const luminance = .2126 * channels[0] + .7152 * channels[1] + .0722 * channels[2];
  if (luminance >= 154) return ink;
  const amount = (154 - luminance) / (255 - luminance);
  return '#' + channels.map(value => Math.round(value + (255 - value) * amount).toString(16).padStart(2, '0')).join('')
    + expanded.slice(6);
}

export default function WhiteboardV2({ adaptiveInk = false }) {
  const board = useBoard();
  const settings = useTool();
  const canvas = useRef(null);
  const cursor = useRef(null);
  const gesture = useRef(null);
  const hitTest = useRef(null);
  const touches = useRef(new Map());
  const pinch = useRef(null);
  const frame = useRef(0);
  const holdingSpace = useRef(false);
  const scene = useRef(null);
  const [textAt, setTextAt] = useState(null);
  const [panning, setPanning] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);
  const selected = useMemo(() => settings.tool === 'select' && selectedIds.length
    ? selectableElements(board.elements).filter(item => selectedIds.includes(item.id)) : [], [settings.tool, selectedIds, board.elements]);

  const paint = useCallback(() => {
    const surface = canvas.current;
    const current = scene.current;
    if (!surface || !current) return;

    const ctx = surface.getContext('2d');
    const { camera, elements, pending, previews } = current;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, surface.width, surface.height);
    ctx.setTransform(dpr * camera.zoom, 0, 0, dpr * camera.zoom, dpr * camera.x, dpr * camera.y);
    const drafts = [
      ...Object.values(previews).map(({ element }) => element),
      ...pending.map(({ element }) => element),
    ];
    if (gesture.current?.element) drafts.push(gesture.current.element);
    // Preserve the shared color and export while keeping dark ink readable on a dark canvas.
    const darkInk = adaptiveInk && document.documentElement.dataset.theme === 'dark' ? legibleDarkInk : undefined;
    drawBoard(ctx, elements, drafts, darkInk);
    const ink = getComputedStyle(surface).getPropertyValue('--board-selection-ink').trim() || '#5579e2';
    ctx.save();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.5 / camera.zoom;
    const margin = 4 / camera.zoom;
    const visibleSelected = selectableElements(drafts.length ? [...elements, ...drafts] : elements)
      .filter(item => current.selected.some(selected => selected.id === item.id));
    for (const item of visibleSelected) {
      const { left, right, top, bottom } = elementBounds(item);
      ctx.strokeRect(left - margin, top - margin, right - left + 2 * margin, bottom - top + 2 * margin);
    }
    const marquee = gesture.current?.selection;
    if (marquee && marquee.dragging) {
      const { left, right, top, bottom } = selectionBounds(marquee.start, marquee.end);
      ctx.fillStyle = ink;
      ctx.globalAlpha = 0.12;
      ctx.fillRect(left, top, right - left, bottom - top);
      ctx.globalAlpha = 1;
      ctx.setLineDash([5 / camera.zoom, 3 / camera.zoom]);
      ctx.strokeRect(left, top, right - left, bottom - top);
    }
    ctx.restore();
  }, [adaptiveInk]);

  const requestPaint = useCallback(() => {
    if (frame.current) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      paint();
    });
  }, [paint]);

  useLayoutEffect(() => {
    scene.current = { ...board, selected };
    requestPaint();
  }, [board, selected, requestPaint]);

  useLayoutEffect(() => {
    const surface = canvas.current;
    function resize() {
      const rect = surface.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      surface.width = Math.max(1, Math.round(rect.width * dpr));
      surface.height = Math.max(1, Math.round(rect.height * dpr));
      scene.current?.setCanvasSize(rect.width, rect.height);
      requestPaint();
    }

    const observer = new ResizeObserver(resize);
    observer.observe(surface);
    const appearanceObserver = new MutationObserver(requestPaint);
    appearanceObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-palette', 'data-theme'] });
    window.addEventListener('resize', resize);
    resize();
    return () => {
      observer.disconnect();
      appearanceObserver.disconnect();
      window.removeEventListener('resize', resize);
      cancelAnimationFrame(frame.current);
      frame.current = 0;
    };
  }, [requestPaint]);

  function updateEraserCursor(event) {
    const canShow = event.pointerType !== 'touch' && settings.tool === 'eraser' && !holdingSpace.current && !gesture.current?.pan;
    cursor.current.hidden = !canShow;
    if (canShow) {
      const rect = canvas.current.getBoundingClientRect();
      cursor.current.style.transform = `translate(${event.clientX - rect.left}px, ${event.clientY - rect.top}px) translate(-50%, -50%)`;
    }
  }

  function addSample(current, point, force = false) {
    if (current.move) {
      current.element.dx = point.x - current.move.start.x;
      current.element.dy = point.y - current.move.start.y;
      return;
    }
    if (current.targets) {
      hitTest.current ??= createStrokeHitTest();
      const last = current.last;
      // Keep a fast drag detailed enough to hit thin or nearly parallel marks.
      const segments = Math.min(40, Math.max(1, Math.ceil(Math.hypot(point.x - last.x, point.y - last.y) / (current.radius * 6))));
      let previous = last;
      for (let index = 1; index <= segments; index += 1) {
        const fraction = index / segments;
        const next = { x: last.x + (point.x - last.x) * fraction, y: last.y + (point.y - last.y) * fraction };
        hitTest.current(board.elements, current.targets, previous, next, current.radius);
        previous = next;
      }
      current.last = point;
      current.element.targets = [...current.targets];
      return;
    }
    if (current.shape) {
      current.element.points[1] = point;
      return;
    }

    const { points } = current.element;
    const last = points.at(-1);
    const distance = Math.hypot(point.x - last.x, point.y - last.y);
    if (distance < (force ? 0.01 : 0.7 / board.camera.zoom)) return;
    if (points.length < MAX_POINTS) points.push(point);
    else points[MAX_POINTS - 1] = point;
  }

  function broadcast(current, force = false) {
    if (current.targets && !current.element.targets.length) return;
    if (!validShape(current)) return;
    const now = performance.now();
    if (force || now - current.lastBroadcast >= 32) {
      current.lastBroadcast = now;
      board.preview(current.key, current.element);
    }
  }

  function pointerDown(event) {
    if (event.pointerType === 'touch') {
      touches.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
      canvas.current.setPointerCapture(event.pointerId);
      if (touches.current.size >= 2) {
        event.preventDefault();
        const previous = gesture.current;
        if (previous?.key) board.preview(previous.key, null);
        gesture.current = null;
        const [a, b] = [...touches.current.values()];
        const rect = canvas.current.getBoundingClientRect();
        const screen = { x: (a.x + b.x) / 2 - rect.left, y: (a.y + b.y) / 2 - rect.top };
        pinch.current = { distance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), zoom: board.camera.zoom,
          world: { x: (screen.x - board.camera.x) / board.camera.zoom, y: (screen.y - board.camera.y) / board.camera.zoom } };
        setPanning(true);
        requestPaint();
        return;
      }
    }
    if (pinch.current || gesture.current || ![0, 1, 2].includes(event.button)) return;
    // Right and middle drag temporarily pan without changing the active tool.
    const pan = event.button === 2 || event.button === 1 || settings.tool === 'pan' || holdingSpace.current;
    const rect = canvas.current.getBoundingClientRect();
    const point = pointAt(event, rect, board.camera);
    if (!pan && settings.tool === 'select') {
      event.preventDefault();
      canvas.current.setPointerCapture(event.pointerId);
      hitTest.current ??= createStrokeHitTest();
      const hits = new Set();
      hitTest.current(board.elements, hits, point, point, 9 / board.camera.zoom);
      const hit = hits.values().next().value;
      const boxes = selected.map(elementBounds);
      const insideSelection = boxes.length && point.x >= Math.min(...boxes.map(b => b.left))
        && point.x <= Math.max(...boxes.map(b => b.right)) && point.y >= Math.min(...boxes.map(b => b.top))
        && point.y <= Math.max(...boxes.map(b => b.bottom));
      const moving = !event.shiftKey && (hit != null || insideSelection);
      if (moving) {
        const targets = selectedIds.includes(hit) || insideSelection ? selected.map(item => item.id) : [hit];
        setSelectedIds(targets);
        if (!board.readOnly && board.connection === 'live') {
          gesture.current = { pointerId: event.pointerId, key: newActionKey(), lastBroadcast: -Infinity,
            move: { start: point }, element: { tool: 'move', targets, dx: 0, dy: 0 } };
        }
        return;
      }
      gesture.current = {
        pointerId: event.pointerId,
        selection: {
          start: point, end: point, dragging: false,
          additive: event.shiftKey,
        },
      };
      if (!event.shiftKey) setSelectedIds([]);
      requestPaint();
      return;
    }
    if (!pan && (board.connection !== 'live' || board.readOnly)) return;
    if (!pan && settings.tool === 'text') {
      if (event.pointerType === 'touch') gesture.current = { pointerId: event.pointerId, text: point };
      else setTextAt(point);
      return;
    }

    event.preventDefault();
    canvas.current.setPointerCapture(event.pointerId);
    if (pan) {
      gesture.current = {
        pointerId: event.pointerId,
        pan: { x: event.clientX - board.camera.x, y: event.clientY - board.camera.y },
        panButton: event.pointerType === 'mouse' ? ({0: 1, 1: 4, 2: 2})[event.button] : 0,
      };
      cursor.current.hidden = true;
      setPanning(true);
      return;
    }

    const isShape = settings.tool === 'shape';
    const isEraser = settings.tool === 'eraser';
    const fullErase = isEraser && settings.eraserMode === 'full';
    const radius = isEraser ? BRUSH_RADIUS[settings.eraserMode] / board.camera.zoom : 0;
    const tool = isShape ? settings.shape : fullErase ? 'stroke-erase' : settings.tool;
    const current = {
      pointerId: event.pointerId,
      key: newActionKey(),
      shape: isShape,
      radius,
      last: point,
      lastBroadcast: -Infinity,
      targets: fullErase ? new Set() : null,
      element: {
        tool, color: settings.color,
        strokeWidth: isEraser ? radius / 2 : settings.strokeWidth,
        points: fullErase ? [] : isShape ? [point, point] : [point],
        ...(fullErase ? { targets: [] } : {}),
        ...(isShape && settings.shapeFill && (tool === 'rectangle' || tool === 'ellipse')
          ? { fill: settings.shapeFill } : {}),
      },
    };
    if (fullErase) addSample(current, point);
    gesture.current = current;
    updateEraserCursor(event);
    broadcast(current, true);
    requestPaint();
  }

  function pointerMove(event) {
    if (touches.current.has(event.pointerId)) touches.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pinch.current) {
      const [a, b] = [...touches.current.values()];
      if (a && b) {
        const rect = canvas.current.getBoundingClientRect();
        board.pinchTo(pinch.current.zoom * Math.hypot(a.x - b.x, a.y - b.y) / pinch.current.distance,
          pinch.current.world, { x: (a.x + b.x) / 2 - rect.left, y: (a.y + b.y) / 2 - rect.top });
      }
      return;
    }
    updateEraserCursor(event);
    const current = gesture.current;
    if (!current || current.pointerId !== event.pointerId) return;
    if (current.text) return;
    if (current.pan) {
      // Pointer Events may report a released button through pointermove when
      // another mouse button is still down. Never leave the camera stuck.
      if (current.panButton && !(event.buttons & current.panButton)) {
        endGesture(event, true);
        return;
      }
      board.panTo(event.clientX - current.pan.x, event.clientY - current.pan.y);
      return;
    }

    const rect = canvas.current.getBoundingClientRect();
    if (current.selection) {
      const selection = current.selection;
      selection.end = pointAt(event, rect, board.camera);
      if (Math.hypot(selection.end.x - selection.start.x, selection.end.y - selection.start.y) * board.camera.zoom >= 4) selection.dragging = true;
      requestPaint();
      return;
    }
    const samples = current.shape ? [] : event.nativeEvent.getCoalescedEvents?.();
    for (const sample of samples?.length ? samples : [event]) addSample(current, pointAt(sample, rect, board.camera));
    broadcast(current);
    requestPaint();
  }

  function endGesture(event, cancel = false) {
    touches.current.delete(event.pointerId);
    if (pinch.current) {
      if (touches.current.size < 2) { pinch.current = null; setPanning(false); }
      if (canvas.current.hasPointerCapture(event.pointerId)) canvas.current.releasePointerCapture(event.pointerId);
      return;
    }
    const current = gesture.current;
    if (!current || current.pointerId !== event.pointerId) return;
    gesture.current = null;
    if (canvas.current.hasPointerCapture(event.pointerId)) canvas.current.releasePointerCapture(event.pointerId);
    if (current.text) {
      if (!cancel) setTextAt(current.text);
      return;
    }
    if (current.pan) {
      setPanning(false);
      if (!cancel) board.panTo(event.clientX - current.pan.x, event.clientY - current.pan.y);
      return;
    }
    if (current.selection) {
      if (!cancel) {
        const selection = current.selection;
        const end = pointAt(event, canvas.current.getBoundingClientRect(), board.camera);
        const dragged = selection.dragging || Math.hypot(end.x - selection.start.x, end.y - selection.start.y) * board.camera.zoom >= 4;
        let ids;
        if (dragged) {
          ids = selectInArea(board.elements, selection.start, end).map(item => item.id);
        } else {
          hitTest.current ??= createStrokeHitTest();
          const hits = new Set();
          hitTest.current(board.elements, hits, end, end, 9 / board.camera.zoom);
          const id = hits.values().next().value;
          ids = id == null ? [] : [id];
        }
        setSelectedIds(previous => selection.additive
          ? [...new Set([...previous, ...ids])] : ids);
      }
      requestPaint();
      return;
    }
    if (!current.element) return;

    if (!cancel) addSample(current, pointAt(event, canvas.current.getBoundingClientRect(), board.camera), true);
    if (cancel || (current.move && Math.hypot(current.element.dx, current.element.dy) * board.camera.zoom < 1) || (current.targets && !current.targets.size) || !validShape(current)) {
      board.preview(current.key, null);
    } else {
      board.commit(current.key, current.element);
    }
    requestPaint();
  }

  function removeSelected() {
    if (!selected.length || board.readOnly || board.connection !== 'live') return;
    board.commit(newActionKey(), { tool: 'stroke-erase', targets: selected.map(item => item.id) });
    setSelectedIds([]);
  }

  function saveText(event) {
    event.preventDefault();
    const text = new FormData(event.currentTarget).get('label').trim();
    if (!text || board.readOnly || board.connection !== 'live') return;
    board.commit(newActionKey(), { tool: 'text', color: settings.color,
      strokeWidth: settings.strokeWidth, points: [textAt], text });
    setTextAt(null);
  }

  function snapshot() {
    const surface = canvas.current;
    const image = document.createElement('canvas');
    image.width = surface.width;
    image.height = surface.height;
    const ctx = image.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, image.width, image.height);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const { zoom, x, y } = board.camera;
    const ink = document.createElement('canvas');
    ink.width = image.width;
    ink.height = image.height;
    const paint = ink.getContext('2d');
    paint.setTransform(dpr * zoom, 0, 0, dpr * zoom, dpr * x, dpr * y);
    drawBoard(paint, board.elements, []);
    ctx.drawImage(ink, 0, 0);
    const link = document.createElement('a');
    link.download = 'compose-whiteboard.png';
    link.href = image.toDataURL('image/png');
    link.click();
  }

  const wheel = useEffectEvent((event) => {
    event.preventDefault();
    if (gesture.current || pinch.current) return;
    if (event.ctrlKey || event.metaKey) {
      const rect = canvas.current.getBoundingClientRect();
      board.zoomAt(Math.exp(-event.deltaY * 0.002), { x: event.clientX - rect.left, y: event.clientY - rect.top });
    } else board.panBy(-event.deltaX, -event.deltaY);
  });

  const keyDown = useEffectEvent((event) => {
    if (event.target.closest?.('input, textarea, select, [contenteditable="true"]')) return;
    if (event.code === 'Space' && !event.target.closest?.('button')) {
      event.preventDefault();
      holdingSpace.current = true;
    }
    const key = event.key.toLowerCase();
    if (event.ctrlKey || event.metaKey) {
      if (key === 'z' || key === 'y') {
        event.preventDefault();
        if (key === 'y' || event.shiftKey) board.redo();
        else board.undo();
      }
      return;
    }

    if (key === 'escape') {
      setSelectedIds([]);
      const current = gesture.current;
      if (current?.selection || current?.move) {
        if (current.key) board.preview(current.key, null);
        gesture.current = null;
        if (canvas.current.hasPointerCapture(current.pointerId)) canvas.current.releasePointerCapture(current.pointerId);
        requestPaint();
      }
    }
    if (key === 'delete') removeSelected();
    const tool = { p: 'pen', e: 'eraser', s: 'shape', v: 'pan', a: 'select', t: 'text' }[key];
    if (tool && !gesture.current) {
      if (tool !== 'select') setSelectedIds([]);
      settings.setTool(tool);
    }
    if (key === '+' || key === '=') board.zoomAt(1.2);
    if (key === '-') board.zoomAt(1 / 1.2);
    if (key === '0') board.resetView();
  });

  useEffect(() => {
    const surface = canvas.current;
    const onWheel = (event) => wheel(event);
    const onKeyDown = (event) => keyDown(event);
    const clearSpace = () => { holdingSpace.current = false; };
    const keyUp = (event) => { if (event.code === 'Space') clearSpace(); };
    surface.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', keyUp);
    window.addEventListener('blur', clearSpace);
    return () => {
      surface.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', keyUp);
      window.removeEventListener('blur', clearSpace);
    };
  }, []);

  const spacing = 28 * board.camera.zoom;
  return (
    <section
      className={`whiteboard whiteboard--${settings.tool}`}
      aria-label="Whiteboard canvas"
      data-panning={panning}
      style={{
        '--grid-spacing': `${Math.max(spacing, 5)}px`,
        '--grid-x': `${board.camera.x % spacing}px`,
        '--grid-y': `${board.camera.y % spacing}px`,
        '--grid-color': spacing < 10 ? 'transparent' : 'var(--board-grid)',
      }}
    >
      <canvas
        ref={canvas}
        aria-label="Drawing surface"
        onContextMenu={(event) => event.preventDefault()}
        onPointerDown={pointerDown}
        onPointerMove={pointerMove}
        onPointerUp={endGesture}
        onPointerCancel={(event) => endGesture(event, true)}
        onLostPointerCapture={(event) => endGesture(event, true)}
        onPointerLeave={() => { cursor.current.hidden = true; }}
      />
      <span
        ref={cursor}
        className="brush-cursor"
        style={{ '--brush-diameter': `${BRUSH_RADIUS[settings.eraserMode] * 2}px` }}
        aria-hidden="true"
        hidden
      />
      <div className="board-selection" aria-label="Selection actions">
        {selected.length > 0 && <>
          <span className="selection-count" role="status" aria-label={selected.length + " selected"}>{selected.length}</span>
          {!board.readOnly && (
            <button type="button" className="selection-action" aria-label="Delete selection" data-tooltip="Delete selection"
              onClick={removeSelected} disabled={board.connection !== 'live'}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6m4-6v6M6.5 7l1 13h9l1-13M9 7V4h6v3" /></svg>
            </button>
          )}
          <button type="button" className="selection-action" aria-label="Clear selection" data-tooltip="Clear selection"
            onClick={() => setSelectedIds([])}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 7 10 10M17 7 7 17" /><circle cx="12" cy="12" r="9" /></svg>
          </button>
        </>}
        <button type="button" className="selection-action" aria-label="Save as PNG" data-tooltip="Save as PNG" onClick={snapshot}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M5 17v4h14v-4" /></svg>
        </button>
      </div>
      {textAt && <Modal title="Add whiteboard text" onClose={() => setTextAt(null)}>
        <form className="board-text-form" onSubmit={saveText}>
          <label>Text<input name="label" required maxLength={160} autoFocus /></label>
          <button type="submit" disabled={board.readOnly || board.connection !== 'live'}>Add text</button>
        </form>
      </Modal>}
    </section>
  );
}
