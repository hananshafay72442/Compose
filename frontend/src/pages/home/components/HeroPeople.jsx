import styles from './Hero.module.css';

// Solid shapes, two profiles and a single shared work surface.
export default function HeroPeople() {
    return (
        <g strokeLinejoin="round" strokeLinecap="round" data-hero-people>
            <ellipse cx="317" cy="387" rx="214" ry="13" fill="var(--hero-shadow)" opacity=".65" />

            {/* Left collaborator, looking down at the notes. */}
            <path d="M137 334l21-82c6-26 27-41 59-41h15c30 0 49 16 59 41l30 81Z" fill="var(--brand-top)" />
            <path d="M158 252c8-26 30-41 59-41h15c20 0 34 7 44 18l-51 89-81-8Z" fill="var(--brand-base)" />
            <path d="m205 186-5 29c7 16 26 18 39 4l-5-31Z" fill="#a45f49" />
            <path d="M186 150c0-26 24-44 48-32 12 6 19 18 20 34l8 11-9 6c-1 17-12 28-28 27-18-1-39-19-39-46Z" fill="#e3a578" />
            <path d="M187 175c-9-7-16-20-15-33 0-19 13-33 29-36 15-12 34-7 46 0 5 3 11 3 16 2-2 18-14 24-26 22-7-1-12-5-18-6-3 15-10 24-22 28l-1 20Z" fill="var(--hero-hair)" />
            <path d="M181 137c4-10 12-17 21-19m8-7c13-3 21 3 31 5" stroke="#fff" opacity=".23" strokeWidth="2" />
            <path d="M195 154c-8-5-12 5-5 11l6 4" fill="#e3a578" />
            <path d="m207 153 20-3m0-3 28-1-2 9c-.5 5-4 8-12 8-8 0-12-3-13-8Z" stroke="#342843" strokeWidth="2" />
            <path d="m244 152 .3 1.5m-11 24c4 2 8 2 12 0" stroke="#573427" strokeWidth="2.4" />
            <path d="M197 218c10 16 30 20 44 4" stroke="var(--hero-deep)" strokeWidth="2.5" opacity=".6" />

            {/* Right collaborator, leaning in to point at the screen. */}
            <path d="m308 330 24-70c11-33 34-50 65-51h23c32 1 54 18 61 43l23 82Z" fill="var(--hero-teal)" />
            <path d="M427 211c30 5 48 20 54 41l23 82h-60l-38-54Z" fill="var(--hero-teal-deep)" />
            <path d="m377 185-5 29c9 14 28 14 40 0l-7-33Z" fill="#8d5349" />
            <path d="M361 141c7-27 37-33 56-14 12 12 9 28 5 40-7 18-25 29-40 26-11-3-17-14-19-27l-9-5 7-10Z" fill="#bc8064" />
            <path d="M412 161c-5-7-8-19-7-29-15 8-35 9-46 2-6-4-8-13-4-20 6-8 15-10 23-9 11-10 26-11 39-5 17 6 26 22 21 38-2 8-8 15-14 21Z" fill="var(--hero-hair)" />
            <path d="M364 121c10 6 22 2 31-1m13-12c11 2 18 9 20 16" stroke="#fff" opacity=".23" strokeWidth="2" />
            <path d="M412 157c10-8 15 2 8 9l-8 4" fill="#bc8064" />
            <path d="m369 152 .2 2m-2 20c4 2 8 1 12-1" stroke="#573427" strokeWidth="2.4" />
            <path d="M370 217c12 16 35 17 45-1" stroke="var(--hero-teal-deep)" strokeWidth="3" />

            <path d="M130 321h375l51 47c4 5 2 11-6 11H91c-8 0-11-6-6-11Z" fill="var(--hero-shadow)" />
            <path d="M130 313h375l51 47c4 5 2 11-6 11H91c-8 0-11-6-6-11Z" fill="var(--surface)" stroke="var(--hero-line)" strokeWidth="1.5" />
            <path d="M165 334c26-8 53-6 71 1 15-6 33-6 48-2l-8 24c-16-4-27-3-40 1-23-6-51-5-78-1Z" fill="var(--hero-paper-edge)" stroke="var(--hero-line)" strokeWidth="1.5" />
            <path d="m236 335-.5 22m-62-12c20-4 35-3 48 0m25 2c10-3 18-3 27-2" stroke="var(--hero-ink)" opacity=".48" strokeWidth="1.5" />

            <path d="m157 269 24 13 9 27 35 13-7 16-52-11c-10-2-16-10-17-21Z" fill="var(--brand-base)" stroke="var(--hero-fold-edge)" />
            <g className={styles.pencilHand}>
                <path d="M221 322c10-3 18-1 28 7 3 3 0 7-4 5l-10-4 5 6c2 3-1 5-4 4l-17-5Z" fill="#e3a578" />
                <path d="m230 345 18-34" stroke="#412f42" strokeWidth="3.1" />
                <path d="m230 345 3-6" stroke="#eab977" strokeWidth="2.4" />
            </g>
            <path d="m461 272 13 26c4 12-2 23-14 27l-58 12-7-17 51-18-6-17" fill="var(--hero-teal)" stroke="var(--hero-teal-deep)" strokeWidth="1.5" />
            <path d="m278 275 103-2q6 0 7 6l8 58H287l-14-55q-1-6 5-7Z" fill="var(--hero-shadow)" stroke="var(--hero-ink)" strokeWidth="1.6" />
            <path d="m277 276 100-2q6 0 7 6l8 54H287l-14-52q-1-5 4-6Z" fill="var(--hero-note)" stroke="var(--hero-ink)" strokeWidth="1.6" />
            <path d="M287 334h106l9 7c0 3-2 5-6 5H285c-5 0-7-2-7-5Z" fill="var(--hero-paper-edge)" stroke="var(--hero-ink)" strokeWidth="1.5" />
            <path d="M279 341h122m-74-4h25" stroke="var(--hero-ink)" strokeWidth="1" opacity=".55" />
            <path d="m327 297 7-6h10l6 5-4 4-4-3h-6l-4 4Zm0 3 4 3v3l-4 4Zm0 12 5-4 4 4h6l4-3 4 4-6 5h-10Z" fill="var(--hero-ink)" />
            <g className={styles.pointingHand}>
                <path d="m400 321-11-3-16 5c-4 1-4 6 1 6l12-2-4 5c-2 3 1 5 5 4l15-4Z" fill="#bc8064" />
            </g>
        </g>
    );
}
