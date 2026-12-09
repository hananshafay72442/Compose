import { useId } from 'react';

export default function MobileWelcomeArt({ className }) {
    const id = useId();
    const fill = name => `url(#${id}-${name})`;

    return <svg className={className} viewBox="0 0 184 152" fill="none" aria-hidden="true" focusable="false">
        <defs>
            <linearGradient id={id + '-platform'} x1="36" y1="85" x2="136" y2="147" gradientUnits="userSpaceOnUse">
                <stop stopColor="var(--welcome-art-paper)" />
                <stop offset="1" stopColor="var(--welcome-art-base)" />
            </linearGradient>
            <linearGradient id={id + '-paper'} x1="61" y1="49" x2="85" y2="110" gradientUnits="userSpaceOnUse">
                <stop stopColor="var(--welcome-art-paper)" />
                <stop offset="1" stopColor="var(--welcome-art-base)" />
            </linearGradient>
            <linearGradient id={id + '-cover'} x1="101" y1="46" x2="149" y2="102" gradientUnits="userSpaceOnUse">
                <stop stopColor="var(--brand-base)" />
                <stop offset=".54" stopColor="var(--brand-top)" />
                <stop offset="1" stopColor="var(--brand-spine)" />
            </linearGradient>
            <linearGradient id={id + '-light'} x1="100" y1="62" x2="130" y2="102" gradientUnits="userSpaceOnUse">
                <stop stopColor="white" stopOpacity=".38" />
                <stop offset="1" stopColor="white" stopOpacity="0" />
            </linearGradient>
        </defs>

        {/* The platform grounds the book and keeps its silhouette clear on both themes. */}
        <ellipse cx="96" cy="130" rx="76" ry="16" fill="var(--brand-spine)" opacity=".12" />
        <path d="M16 101v8q0 4 6 7l63 27q8 4 16 0l65-30q6-3 6-7v-8l-79 32Z"
            fill="var(--accent-highlight)" stroke="var(--accent-border)" />
        <path d="m22 95 65-29q6-3 12 0l67 28q12 5 0 11l-66 31q-7 3-14 0l-64-28q-13-6 0-13Z"
            fill={fill('platform')} stroke="var(--accent-border)" />
        <path d="m78 126 9 4q6 3 12 0l22-10" stroke="var(--brand-base)" strokeOpacity=".38"
            strokeLinecap="round" strokeWidth="1.4" />
        <path d="m37 104 56-24 56 23-54 25Z" fill="var(--brand-spine)" opacity=".11" />

        {/* Open folio, with offset page edges and a folded corner on the cover. */}
        <path d="M47 68q26-16 48-16 22 0 49 17v35q-25-9-49 14-26-10-48-5Z"
            fill="var(--brand-spine)" stroke="var(--brand-spine)" strokeLinejoin="round" />
        <path d="M50 64q22-17 45-13l2 61q-25-11-47-4Z"
            fill="var(--accent-highlight)" stroke="var(--brand-base)" strokeLinejoin="round" strokeWidth="1.35" />
        <path d="M50 59q23-19 45-12v62q-24-11-45-5Z"
            fill={fill('paper')} stroke="var(--brand-base)" strokeLinejoin="round" strokeWidth="1.35" />
        <path d="M95 47q23-11 46 9v36l-12 9q-17-2-34 8Z"
            fill={fill('cover')} stroke="var(--brand-spine)" strokeLinejoin="round" strokeWidth="1.35" />
        <path d="M95 47q23-11 46 9v36l-12 9q-17-2-34 8Z" fill={fill('light')} />
        <path d="M129 101v-8q0-2 3-2l9 1Z" fill="var(--brand-base)" stroke="var(--brand-spine)" strokeLinejoin="round" />
        <path d="M95 48v61" stroke="var(--brand-spine)" strokeWidth="1.4" />

        <path d="m59 65 3 2 5-6m-8 17 3 2 5-6"
            stroke="var(--accent-strong)" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M72 61q5-2 13-2m-13 15q5-2 13-1m-25 18q12-6 25-4"
            stroke="var(--brand-base)" strokeWidth="1.8" strokeLinecap="round" />
        <path d="m107 67 7-4 9 4-8 5Zm0 5 8 4 8-5v5l-8 5-8-4Z"
            fill="white" fillOpacity=".88" />

        {/* The floating note echoes Compose’s conversation and task tools. */}
        <g transform="rotate(10 147 40)">
            <path d="M131 22h34a6 6 0 0 1 6 6v16a6 6 0 0 1-6 6h-21l-8 5v-5h-5a6 6 0 0 1-6-6V28a6 6 0 0 1 6-6Z"
                fill="var(--brand-spine)" opacity=".12" transform="translate(1 3)" />
            <path d="M131 22h34a6 6 0 0 1 6 6v16a6 6 0 0 1-6 6h-21l-8 5v-5h-5a6 6 0 0 1-6-6V28a6 6 0 0 1 6-6Z"
                fill="var(--welcome-art-paper)" stroke="var(--accent-border)" />
            <circle cx="136" cy="36" r="5" fill="var(--accent-selection)" />
            <path d="m134 36 1.5 1.5 2.7-3" stroke="var(--accent-strong)" strokeWidth="1.2"
                strokeLinecap="round" strokeLinejoin="round" />
            <path d="M146 34h16m-16 5h11" stroke="var(--brand-base)" strokeWidth="1.6" strokeLinecap="round" />
        </g>
        <path d="M42 29v12m-6-6h12" stroke="var(--brand-top)" strokeWidth="1.5" strokeLinecap="round" />
        <circle cx="22" cy="65" r="2.4" fill="var(--brand-base)" />
        <circle cx="91" cy="22" r="2" fill="var(--brand-base)" />
    </svg>;
}
