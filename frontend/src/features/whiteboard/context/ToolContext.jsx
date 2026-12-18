import { createContext, useContext, useState, useSyncExternalStore } from 'react';

const ToolContext = createContext(null);

function subscribePalette(onChange) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-palette', 'data-theme'] });
  return () => observer.disconnect();
}

function paletteInk() {
  // Use a concrete hex value: stored drawing data must not change when a
  // different viewer chooses another palette.
  const root = document.documentElement;
  const value = getComputedStyle(root).getPropertyValue('--brand-top').trim();
  return /^#[0-9a-f]{6}$/i.test(value) ? value : '#6452eb';
}

export function ToolProvider({ children }) {
  const [tool, setTool] = useState('pen');
  const defaultColor = useSyncExternalStore(subscribePalette, paletteInk, () => '#6452eb');
  const [chosenColor, setColor] = useState(null);
  const color = chosenColor ?? defaultColor;
  const [strokeWidth, setStrokeWidth] = useState(4);
  const [shape, setShape] = useState('rectangle');
  const [shapeFill, setShapeFill] = useState(null);
  const [eraserMode, setEraserMode] = useState('partial');

  return (
    <ToolContext.Provider value={{
      tool, setTool, color, setColor, strokeWidth, setStrokeWidth, shape, setShape, eraserMode, setEraserMode,
      shapeFill, setShapeFill,
    }}>
      {children}
    </ToolContext.Provider>
  );
}

// Context hooks share their provider module.
// eslint-disable-next-line react-refresh/only-export-components
export function useTool() {
  return useContext(ToolContext);
}
