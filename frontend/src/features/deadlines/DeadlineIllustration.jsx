import styles from './Deadlines.module.css';

export default function DeadlineIllustration() {
    return <svg className={styles.illustration} viewBox="0 0 320 210" fill="none" aria-hidden="true">
        <g stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
            <path d="M18 185h282" />
            <path d="m38 184 10-130h150l9 130" fill="var(--surface)" />
            <path d="M48 54h150v31H46" fill="var(--accent-soft)" />
            <path d="M70 45v19m99-19v19" strokeWidth="5" />
            <path d="M63 103h17m22 0h17m22 0h17M61 128h17m23 0h17M59 152h17m23 0h17" stroke="var(--text-muted)" />
            <rect x="134" y="117" width="38" height="39" rx="7" fill="var(--accent)" stroke="var(--accent)" />
            <path className={styles.inkCheck} d="m144 136 6 6 13-16" stroke="var(--text-on-accent)" strokeWidth="3" />
            <path d="m195 158 17-54 52 16-17 54Z" fill="var(--surface)" />
            <path d="m217 119 28 9m-31 1 21 6m-24 4 17 6" stroke="var(--text-muted)" />
            <g className={styles.pencil}>
                <path d="m241 80 13-15 12 10-13 15-43 52-15 9 6-17Z" fill="var(--accent-soft)" />
                <path d="m201 134 9 8m-15 9 7-4m51-57-12-10m6-7 13 10" />
            </g>
            <circle cx="255" cy="43" r="27" fill="var(--surface)" />
            <path d="M255 23v3m20 17h-3m-17 20v-3m-20-17h3" stroke="var(--text-muted)" />
            <path d="M255 43v-11" strokeWidth="3" />
            <path className={styles.clockHand} d="M255 43h14" stroke="var(--accent)" strokeWidth="3" />
            <path d="M27 76h9m-4.5-4.5v9M281 140h10m-5-5v10" stroke="var(--text-muted)" />
            <path d="m212 51 7-9m-6 25 10-2" stroke="var(--accent)" />
            <path d="M228 184v-7h50v7m-44-7v-6h35v6" fill="var(--accent-soft)" />
        </g>
    </svg>;
}
