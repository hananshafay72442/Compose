function Svg({ size = 21, children, ...props }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      {children}
    </svg>
  );
}

export function UndoIcon(props) {
  return (
    <Svg {...props}>
      <path d="M4.5 8.5H14a5.5 5.5 0 0 1 0 11H8.5" />
      <path d="M9 3.5 4.5 8.5 9 13.5" />
    </Svg>
  );
}

export function RedoIcon(props) {
  return (
    <Svg {...props}>
      <g transform="translate(24 0) scale(-1 1)">
        <path d="M4.5 8.5H14a5.5 5.5 0 0 1 0 11H8.5" />
        <path d="M9 3.5 4.5 8.5 9 13.5" />
      </g>
    </Svg>
  );
}

export function PenIcon(props) {
  return (
    <Svg {...props}>
      <path d="M15.7 3.9a2.1 2.1 0 0 1 3 0l1.4 1.4a2.1 2.1 0 0 1 0 3L8.6 19.8 3.8 20.6l.8-4.8z" />
      <path d="m13.5 6.1 4.4 4.4" />
    </Svg>
  );
}

export function StrokeWidthIcon(props) {
  return (
    <Svg {...props}>
      <path d="M4 7.5h16" strokeWidth="1" />
      <path d="M4 12h16" strokeWidth="2" />
      <path d="M4 17h16" strokeWidth="3" />
    </Svg>
  );
}

export function EraserIcon(props) {
  return (
    <Svg {...props}>
      <path d="M8.6 19.5 4 14.9a2 2 0 0 1 0-2.9l7.3-7.3a2 2 0 0 1 2.9 0l4.4 4.4a2 2 0 0 1 0 2.9l-6.6 6.6z" />
      <path d="m8.2 10.5 6.1 6.1" />
      <path d="M9.5 19.5h9" />
    </Svg>
  );
}

export function MinusIcon(props) {
  return (
    <Svg {...props}>
      <path d="M5 12h14" />
    </Svg>
  );
}

export function PlusIcon(props) {
  return (
    <Svg {...props}>
      <path d="M5 12h14" />
      <path d="M12 5v14" />
    </Svg>
  );
}

export function LinkIcon(props) {
  return (
    <Svg {...props}>
      <path d="M10 13.8a4 4 0 0 0 5.7 0l2.6-2.6a4 4 0 0 0-5.7-5.7l-1.4 1.4" />
      <path d="M14 10.2a4 4 0 0 0-5.7 0l-2.6 2.6a4 4 0 0 0 5.7 5.7l1.4-1.4" />
    </Svg>
  );
}

