import { useCallback, useRef, useState } from 'react';
import { useTool } from '../context/ToolContext.jsx';
import { useBoard } from '../context/BoardContext.jsx';
import { useClickOutside } from '../hooks/useClickOutside.js';
import { EraserIcon, PenIcon, RedoIcon, StrokeWidthIcon, UndoIcon } from '../components/Icons.jsx';

const COLORS = ['#24332e', '#245c55', '#3a63cc', '#7d4cd1', '#bb385e', '#d34837', '#a26013', '#197755'];
const COLOR_NAMES = ['Charcoal', 'Teal', 'Blue', 'Purple', 'Rose', 'Red', 'Ochre', 'Green'];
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

function ToolButton({ title, label, selected, expanded, disabled, onClick, children, style }) {
  return (
    <button type="button" className="tool-btn" aria-label={label ?? title} title={title} aria-pressed={selected}
      aria-expanded={expanded} disabled={disabled} onClick={onClick} style={style}>
      {children}
    </button>
  );
}

export default function Menu() {
  const settings = useTool();
  const { undo, redo, canUndo, canRedo } = useBoard();
  const [panel, setPanel] = useState('');
  const rail = useRef(null);
  const close = useCallback(() => setPanel(''), []);
  useClickOutside(rail, close, Boolean(panel));

  function toggle(name) {
    setPanel((current) => current === name ? '' : name);
  }

  function select(name) {
    settings.setTool(name);
    close();
  }

  return (
    <aside className="toolbar" aria-label="Whiteboard tools" ref={rail}
      onKeyDown={(event) => { if (event.key === 'Escape') close(); }}>
      <div className="tool-group">
        <ToolButton label="Pan" title="Pan (V, right-click drag, middle-click drag or Space + drag)" selected={settings.tool === 'pan'} onClick={() => select('pan')}>
          <ToolIcon name="pan" />
        </ToolButton>
        <ToolButton label="Pen" title="Pen (P)" selected={settings.tool === 'pen'} onClick={() => select('pen')}
          style={{ color: settings.color }}>
          <PenIcon />
        </ToolButton>
        <ToolButton title="Select (A)" label="Select object" selected={settings.tool === 'select'} onClick={() => select('select')}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true"><path d="M4 4v15l5-5 5 6 2-2-5-6 7-2z" /></svg>
        </ToolButton>
        <ToolButton title="Text (T)" label="Text" selected={settings.tool === 'text'} onClick={() => select('text')}>T</ToolButton>
        <ToolButton label="Shapes" title="Shapes (S)" selected={settings.tool === 'shape'} expanded={panel === 'shape'}
          onClick={() => { settings.setTool('shape'); toggle('shape'); }}>
          <ToolIcon name={settings.shape} />
        </ToolButton>
        <ToolButton label="Eraser" title="Eraser (E)" selected={settings.tool === 'eraser'} expanded={panel === 'eraser'}
          onClick={() => { settings.setTool('eraser'); toggle('eraser'); }}>
          <EraserIcon />
        </ToolButton>
      </div>

      <div className="tool-group">
        <ToolButton title="Ink color" expanded={panel === 'color'} onClick={() => toggle('color')}>
          <span className="current-ink" style={{ '--ink': settings.color }} />
        </ToolButton>
        <ToolButton title="Stroke width" expanded={panel === 'width'} onClick={() => toggle('width')}>
          <StrokeWidthIcon />
        </ToolButton>
      </div>

      <div className="tool-group history-tools">
        <ToolButton title="Undo" disabled={!canUndo} onClick={undo}><UndoIcon /></ToolButton>
        <ToolButton title="Redo" disabled={!canRedo} onClick={redo}><RedoIcon /></ToolButton>
      </div>

      {panel === 'shape' && (
        <section className="tool-panel" aria-label="Choose a shape">
          <h2>Shapes</h2>
          <div className="shape-grid">
            {SHAPES.map(({ id, label }) => (
              <button key={id} type="button" className="panel-option" aria-pressed={settings.shape === id}
                onClick={() => { settings.setShape(id); select('shape'); }}>
                <ToolIcon name={id} />{label}
              </button>
            ))}
          </div>
        </section>
      )}
      {panel === 'eraser' && (
        <section className="tool-panel" aria-label="Eraser mode">
          <h2>Eraser mode</h2>
          <button type="button" className="panel-option eraser-option" aria-pressed={settings.eraserMode === 'partial'}
            onClick={() => { settings.setEraserMode('partial'); close(); }}>
            <strong>Partial eraser</strong><span>Erase the area you brush over</span>
          </button>
          <button type="button" className="panel-option eraser-option" aria-pressed={settings.eraserMode === 'full'}
            onClick={() => { settings.setEraserMode('full'); close(); }}>
            <strong>Whole stroke</strong><span>Remove the stroke or shape you touch</span>
          </button>
        </section>
      )}
      {panel === 'color' && (
        <section className="tool-panel" aria-label="Ink colors">
          <h2>Ink color</h2>
          <div className="palette">
            {COLORS.map((color, index) => (
              <button key={color} type="button" className="swatch" aria-label={COLOR_NAMES[index]}
                aria-pressed={settings.color === color} title={COLOR_NAMES[index]} style={{ '--ink': color }}
                onClick={() => { settings.setColor(color); close(); }} />
            ))}
          </div>
          <label className="custom-color">Custom color<input type="color" value={settings.color}
            onChange={(event) => settings.setColor(event.target.value)} /></label>
        </section>
      )}
      {panel === 'width' && (
        <section className="tool-panel" aria-label="Stroke widths">
          <h2>Stroke width</h2>
          {[2, 4, 6, 8, 12].map((width) => (
            <button key={width} type="button" className="panel-option width-option"
              aria-pressed={settings.strokeWidth === width}
              onClick={() => { settings.setStrokeWidth(width); close(); }}>
              <span style={{ height: width, backgroundColor: settings.color }} />{width} px
            </button>
          ))}
        </section>
      )}
    </aside>
  );
}
