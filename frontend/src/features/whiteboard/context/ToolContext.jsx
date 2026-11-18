import { createContext, useContext, useState } from 'react';

const ToolContext = createContext(null);

export function ToolProvider({ children }) {
  const [tool, setTool] = useState('pen');
  const [color, setColor] = useState('#6452eb');
  const [strokeWidth, setStrokeWidth] = useState(4);
  const [shape, setShape] = useState('rectangle');
  const [eraserMode, setEraserMode] = useState('partial');

  return (
    <ToolContext.Provider value={{
      tool, setTool, color, setColor, strokeWidth, setStrokeWidth, shape, setShape, eraserMode, setEraserMode,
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
