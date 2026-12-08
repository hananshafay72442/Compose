export default function MobileWelcomeArt({ className }) {
    return <svg className={className} viewBox="0 0 168 146" fill="none" aria-hidden="true" focusable="false">
        <ellipse cx="83" cy="128" rx="61" ry="13" fill="var(--brand-base)" opacity=".17" />
        <g stroke="var(--accent-strong)" strokeWidth="1.05" strokeLinejoin="round" strokeLinecap="round">
            {/* Cutaway walls and the raised floor. */}
            <path d="M12 99 83 139 155 99v-6H12Z" fill="var(--accent-highlight)" />
            <path d="M12 48 83 8v45L12 93Z" fill="var(--surface)" />
            <path d="m83 8 72 40v45L83 53Z" fill="var(--accent-selection)" />
            <path d="m12 93 71-40 72 40-72 40Z" fill="var(--accent-soft)" />
            <path d="m31 104 71-40m-53 50 72-40m-53 50 71-40m-108-1 72 40M49 72l72 40M67 62l72 40"
                opacity=".19" />

            {/* Open door and the notes pinned to the far wall. */}
            <path d="m28 53 35-20v31L28 84Z" fill="var(--brand-spine)" />
            <path d="m28 53 24 4v31l-24-4Z" fill="var(--brand-top)" />
            <path d="m54 70 12 7-15 9-13-2Z" fill="var(--brand-base)" opacity=".25" stroke="none" />
            <path d="M46 71v4" stroke="white" strokeWidth="1.9" />
            <path d="m102 33 38 22v23l-38-22Z" fill="var(--surface)" />
            <path d="m107 41 13 7m-13-2 9 5m-9 0 13 7" opacity=".58" />
            <path d="m125 48 10 6v10l-10-6Z" fill="var(--brand-base)" stroke="none" />
            <path d="m126 59 7 4" opacity=".58" />

            {/* Shared desk, laptop and chairs. */}
            <path d="M74 91v19m27-3v18m25-37v22" strokeWidth="1.8" />
            <path d="m70 88 27-16 31 18v4l-27 16-31-18Z" fill="var(--accent-highlight)" />
            <path d="m70 88 27-16 31 18-27 16Z" fill="var(--surface)" />
            <path d="m84 86 11-7 14 8-11 7Z" fill="var(--accent-selection)" />
            <path d="m84 86-2-11 11-7 2 11Z" fill="var(--brand-spine)" />
            <path d="m84 77 7-4" stroke="var(--brand-base)" />
            <path d="m103 97 8-5 8 4-8 5Z" fill="var(--brand-base)" stroke="none" />
            <path d="M51 102v12m13-5v12m11-19v11" />
            <path d="m49 101 12-7 15 8-12 7Z" fill="var(--brand-base)" />
            <path d="m49 101-2-11 4-2 2 11Z" fill="var(--accent-highlight)" />
            <path d="M127 108v12m12-19v12m9-6v11" />
            <path d="m126 108 12-7 11 6-12 7Z" fill="var(--brand-base)" />
            <path d="m145 105 2-10 4 2-2 10Z" fill="var(--accent-highlight)" />
        </g>
        <path d="M19 25v10m-5-5h10m132-3v8m-4-4h8" stroke="var(--accent-strong)"
            strokeWidth="1.25" strokeLinecap="round" opacity=".7" />
        <circle cx="46" cy="19" r="2" fill="var(--brand-base)" />
        <circle cx="163" cy="60" r="2.3" fill="var(--brand-base)" />
    </svg>;
}
