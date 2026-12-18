import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTool } from '../context/ToolContext.jsx';
import { useBoard } from '../context/BoardContext.jsx';
import { useClickOutside } from '../hooks/useClickOutside.js';
import { EraserIcon, PenIcon, RedoIcon, UndoIcon } from '../components/Icons.jsx';

const COLORS = ['#24332e', '#245c55', '#3a63cc', '#7d4cd1', '#bb385e', '#d34837', '#a26013', '#197755'];
const COLOR_NAMES = ['Charcoal', 'Teal', 'Blue', 'Purple', 'Rose', 'Red', 'Ochre', 'Green'];
const FILL_COLORS = ['#ffffff', ...COLORS.slice(1)];
const FILL_COLOR_NAMES = ['White', ...COLOR_NAMES.slice(1)];
const SHAPES = [
  { id: 'rectangle', label: 'Rectangle' },
  { id: 'ellipse', label: 'Ellipse' },
  { id: 'line', label: 'Line' },
  { id: 'arrow', label: 'Arrow' },
];

const SHAPE_ICONS = {
  rectangle: <rect x="4" y="5" width="16" height="14" rx="1" />,
  ellipse: <ellipse cx="12" cy="12" rx="8" ry="7" />,
  line: <path d="m5 19 14-14" />,
  arrow: <path d="M6 18 18 6m-8 0h8v8" />,
};

function ToolIcon({ name }) {
  return (
    <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" strokeWidth="1.6"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {SHAPE_ICONS[name] ?? <path d="M8 13V6a1.5 1.5 0 0 1 3 0v4-6a1.5 1.5 0 0 1 3 0v6-4a1.5 1.5 0 0 1 3 0v5-2a1.5 1.5 0 0 1 3 0v5c0 4-2 6-5 6h-2c-2 0-3-1-4-2l-4-5a1.5 1.5 0 0 1 2-2l1 2z" />}
    </svg>
  );
}

function ToolButton({ title, label, selected, expanded, disabled, onClick, onPointerEnter, onPointerDown, panelName, children, style }) {
  return (
    <button type="button" className="tool-btn" aria-label={label ?? title} title={title} aria-pressed={selected}
      aria-expanded={expanded} data-panel-trigger={panelName} disabled={disabled} onClick={onClick} onPointerEnter={onPointerEnter} onPointerDown={onPointerDown} style={style}>
      {children}
    </button>
  );
}

export default function Menu() {
  const settings = useTool();
  const { undo, redo, canUndo, canRedo } = useBoard();
  const [panel, setPanel] = useState('');
  const rail = useRef(null);
  const closeTimer = useRef(null);
  const pointerType = useRef('');
  const stopClose = useCallback(() => clearTimeout(closeTimer.current), []);
  const close = useCallback(() => {
    stopClose();
    setPanel('');
  }, [stopClose]);
  useClickOutside(rail, close, Boolean(panel));
  useEffect(() => () => stopClose(), [stopClose]);

  useLayoutEffect(() => {
    if (!panel) return;
    const toolbar = rail.current;
    const trigger = toolbar?.querySelector('[data-panel-trigger="' + panel + '"]');
    const dropdown = toolbar?.querySelector('.tool-panel');
    const app = toolbar?.closest('.app');
    if (!trigger || !dropdown || !app) return;

    const horizontal = window.matchMedia('(max-width: 600px), (max-height: 525px)');
    const clamp = (value, min, max) => Math.max(min, Math.min(value, Math.max(min, max)));
    function positionPanel() {
      const railBox = toolbar.getBoundingClientRect();
      const anchor = trigger.getBoundingClientRect();
      const board = app.getBoundingClientRect();
      const header = app.querySelector('.board-header')?.getBoundingClientRect();
      const topEdge = Math.max(board.top, header?.bottom ?? board.top) + 8;
      const bottomEdge = board.bottom - 8;
      const rightEdge = board.right - 8;
      const leftEdge = board.left + 8;
      const gap = 6;
      const above = horizontal.matches;
      const panelRightStart = railBox.right + gap;
      const maxWidth = above ? rightEdge - leftEdge : rightEdge - panelRightStart;
      const maxHeight = (above ? railBox.top - gap : bottomEdge) - topEdge;

      dropdown.style.maxWidth = Math.max(1, maxWidth) + 'px';
      dropdown.style.maxHeight = Math.max(1, Math.min(400, maxHeight)) + 'px';
      const { width, height } = dropdown.getBoundingClientRect();
      const left = above
        ? clamp(anchor.left + (anchor.width - width) / 2, leftEdge, rightEdge - width)
        : panelRightStart;
      // Center the dropdown on its own tool, clamping only at canvas edges.
      const top = above
        ? railBox.top - gap - height
        : clamp(anchor.top + (anchor.height - height) / 2, topEdge, bottomEdge - height);

      // Absolute positioning is relative to the toolbar's padding box.
      dropdown.style.left = (left - railBox.left - toolbar.clientLeft) + 'px';
      dropdown.style.top = (top - railBox.top - toolbar.clientTop) + 'px';
    }

    positionPanel();
    const observer = new ResizeObserver(positionPanel);
    observer.observe(app);
    observer.observe(toolbar);
    observer.observe(dropdown);
    horizontal.addEventListener('change', positionPanel);
    window.addEventListener('resize', positionPanel);
    return () => {
      observer.disconnect();
      horizontal.removeEventListener('change', positionPanel);
      window.removeEventListener('resize', positionPanel);
    };
  }, [panel]);

  function hover(event, name) {
    if (event.pointerType !== 'mouse') return;
    stopClose();
    setPanel(name);
  }

  function leave(event) {
    if (event.pointerType !== 'mouse') return;
    stopClose();
    // Leave a short grace period to cross the gap into the floating panel.
    closeTimer.current = setTimeout(() => {
      // Do not dismiss the native custom-color picker while it has focus.
      if (rail.current?.contains(document.activeElement) && document.activeElement?.type === 'color') return;
      close();
    }, 250);
  }

  function openToolPanel(event) {
    const name = event.currentTarget.dataset.panelTrigger;
    stopClose();
    settings.setTool(name);
    // Hover already opened the panel for mouse users. Keyboard and touch
    // users can toggle it explicitly without needing hover.
    if (event.detail > 0 && pointerType.current === 'mouse') setPanel(name);
    else setPanel(current => current === name ? '' : name);
  }

  function hoverToolPanel(event) {
    hover(event, event.currentTarget.dataset.panelTrigger);
  }

  function recordPointerType(event) {
    pointerType.current = event.pointerType;
  }

  function select(name) {
    settings.setTool(name);
    close();
  }

  return (
    <aside className="toolbar" aria-label="Whiteboard tools" ref={rail}
      onPointerEnter={stopClose} onPointerLeave={leave}
      onBlur={event => { if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) close(); }}
      onKeyDown={(event) => { if (event.key === 'Escape') close(); }}>
      <div className="tool-group">
        <ToolButton label="Pan" title="Pan (V, right-click drag, middle-click drag or Space + drag)" selected={settings.tool === 'pan'} onPointerEnter={event => hover(event, '')} onClick={() => select('pan')}>
          <ToolIcon name="pan" />
        </ToolButton>
        <ToolButton label="Pen" title="Pen (P) · Color and stroke width" selected={settings.tool === 'pen'} panelName="pen"
          expanded={panel === 'pen'} onPointerEnter={hoverToolPanel} onPointerDown={recordPointerType} onClick={openToolPanel}
          style={{ color: settings.color }}>
          <PenIcon />
        </ToolButton>
        <ToolButton title="Select (A) · Drag to select an area · Shift to add" label="Select objects" selected={settings.tool === 'select'} onPointerEnter={event => hover(event, '')} onClick={() => select('select')}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true"><path d="M4 4v15l5-5 5 6 2-2-5-6 7-2z" /></svg>
        </ToolButton>
        <ToolButton title="Text (T)" label="Text" selected={settings.tool === 'text'} onPointerEnter={event => hover(event, '')} onClick={() => select('text')}>T</ToolButton>
        <ToolButton label="Shapes" title="Shapes (S)" selected={settings.tool === 'shape'} panelName="shape"
          expanded={panel === 'shape'} onPointerEnter={hoverToolPanel} onPointerDown={recordPointerType} onClick={openToolPanel}>
          <ToolIcon name={settings.shape} />
        </ToolButton>
        <ToolButton label="Eraser" title="Eraser (E)" selected={settings.tool === 'eraser'} panelName="eraser"
          expanded={panel === 'eraser'} onPointerEnter={hoverToolPanel} onPointerDown={recordPointerType} onClick={openToolPanel}>
          <EraserIcon />
        </ToolButton>
      </div>

      <div className="tool-group history-tools">
        <ToolButton title="Undo" disabled={!canUndo} onPointerEnter={event => hover(event, '')} onClick={() => { close(); undo(); }}><UndoIcon /></ToolButton>
        <ToolButton title="Redo" disabled={!canRedo} onPointerEnter={event => hover(event, '')} onClick={() => { close(); redo(); }}><RedoIcon /></ToolButton>
      </div>

      {panel === 'shape' && (
        <section className="tool-panel" aria-label="Choose a shape" onPointerEnter={stopClose}>
          <h2>Shapes</h2>
          <div className="shape-grid">
            {SHAPES.map(({ id, label }) => (
              <button key={id} type="button" className="panel-option" aria-pressed={settings.shape === id}
                onClick={() => { settings.setShape(id); settings.setTool('shape'); }}>
                <ToolIcon name={id} />{label}
              </button>
            ))}
          </div>
          {(settings.shape === 'rectangle' || settings.shape === 'ellipse') && (
            <div className="shape-fill">
              <div className="shape-fill-heading">
                <h3>Fill</h3>
                <button type="button" className="panel-option" aria-pressed={!settings.shapeFill}
                  onClick={() => { settings.setShapeFill(null); settings.setTool('shape'); }}>No fill</button>
              </div>
              <div className="palette" aria-label="Fill colors" role="group">
                {FILL_COLORS.map((color, index) => (
                  <button key={color} type="button" className="swatch" aria-label={`${FILL_COLOR_NAMES[index]} fill`}
                    aria-pressed={settings.shapeFill === color} style={{ '--ink': color }}
                    onClick={() => { settings.setShapeFill(color); settings.setTool('shape'); }} />
                ))}
              </div>
              <label className="custom-color">Custom fill color<input type="color" value={settings.shapeFill ?? '#ffffff'}
                onChange={event => { settings.setShapeFill(event.target.value); settings.setTool('shape'); }} /></label>
            </div>
          )}
        </section>
      )}
      {panel === 'eraser' && (
        <section className="tool-panel" aria-label="Eraser mode" onPointerEnter={stopClose}>
          <h2>Eraser mode</h2>
          <button type="button" className="panel-option eraser-option" aria-pressed={settings.eraserMode === 'partial'}
            onClick={() => { settings.setEraserMode('partial'); select('eraser'); }}>
            <strong>Partial eraser</strong><span>Erase the area you brush over</span>
          </button>
          <button type="button" className="panel-option eraser-option" aria-pressed={settings.eraserMode === 'full'}
            onClick={() => { settings.setEraserMode('full'); select('eraser'); }}>
            <strong>Whole stroke</strong><span>Remove the stroke or shape you touch</span>
          </button>
        </section>
      )}
      {panel === 'pen' && (
        <section className="tool-panel pen-panel" aria-label="Pen settings" onPointerEnter={stopClose}>
          <h2>Pen</h2>
          <h3>Ink color</h3>
          <div className="palette">
            {COLORS.map((color, index) => (
              <button key={color} type="button" className="swatch" aria-label={COLOR_NAMES[index]}
                aria-pressed={settings.color === color} title={COLOR_NAMES[index]} style={{ '--ink': color }}
                onClick={() => { settings.setTool('pen'); settings.setColor(color); }} />
            ))}
          </div>
          <label className="custom-color">Custom color<input type="color" value={settings.color}
            onChange={(event) => { settings.setTool('pen'); settings.setColor(event.target.value); }} /></label>
          <h3 className="pen-width-heading">Stroke width</h3>
          <div className="pen-width-control">
            <div className="pen-width-value">
              <span>Size</span>
              <output htmlFor="pen-stroke-width">{settings.strokeWidth}px</output>
            </div>
            <input
              id="pen-stroke-width"
              className="pen-width-slider"
              type="range"
              min="1"
              max="40"
              step="1"
              value={settings.strokeWidth}
              aria-label="Stroke width"
              onChange={event => {
                settings.setTool('pen');
                settings.setStrokeWidth(Number(event.target.value));
              }}
              style={{ '--range-progress': `${((settings.strokeWidth - 1) / 39) * 100}%`, '--ink': settings.color }}
            />
            <div className="pen-width-limits"><span>1 px</span><span>40 px</span></div>
            <div className="pen-width-preview" aria-hidden="true">
              <i style={{ width: settings.strokeWidth, height: settings.strokeWidth, backgroundColor: settings.color }} />
            </div>
          </div>
        </section>
      )}
    </aside>
  );
}
