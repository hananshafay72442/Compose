import { useState } from 'react';
import { changeAppearance } from './appearance';
import styles from './AccentSwatches.module.css';

const palettes = [['violet', 'Violet'], ['cobalt', 'Cobalt'], ['green', 'Pine green']];

export default function AccentSwatches({ className = '', open = true }) {
    const [palette, setPalette] = useState(() => document.documentElement.dataset.palette || 'violet');
    return palettes.map(([value, label]) => (
        <button key={value} type="button" className={`${styles.swatch} ${className}`}
            data-color={value} aria-label={label} aria-pressed={palette === value}
            tabIndex={open ? 0 : -1}
            onClick={event => changeAppearance(event.currentTarget, 'palette', value, setPalette)}>
            <span aria-hidden="true" style={{ backgroundColor: `var(--swatch-${value})` }}>
                {palette === value && <svg width="22" height="22" viewBox="0 0 24 24" fill="none"
                    stroke="currentColor" strokeWidth="2.7" strokeLinecap="round" strokeLinejoin="round">
                    <path d="m5 12.5 4.5 4.5L19 7" />
                </svg>}
            </span>
        </button>
    ));
}
