import styles from './RoomPage.module.css';

export default function RoomsHeaderArt() {
    return <svg className={styles.headerArt} viewBox="0 0 260 140" fill="none" aria-hidden="true">
        <g stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <path className={styles.connection} d="M58 80h48m48-31h40m-64 7v55h64" stroke="var(--accent)" strokeDasharray="3 5" />
            <g className={styles.chatTile}><rect x="15" y="46" width="63" height="60" rx="12" fill="var(--surface)" /><path d="M31 62h30v22H44l-9 6v-6h-4V62Zm7 7h16m-16 7h11" /></g>
            <rect x="103" y="20" width="55" height="67" rx="9" fill="var(--accent-soft)" /><path d="M118 87V34h25v53m-8-27h3" />
            <g className={styles.planTile}><rect x="190" y="27" width="51" height="44" rx="8" fill="var(--surface)" /><path d="M201 38h29v22h-29Zm10 0v22m10-22v22" /></g>
            <rect x="184" y="92" width="62" height="32" rx="8" fill="var(--surface)" /><path className={styles.artCheck} d="m195 108 4 4 8-9" stroke="var(--accent)" strokeWidth="2" /><path d="M216 104h19m-19 8h13" stroke="var(--text-muted)" />
        </g>
    </svg>;
}
