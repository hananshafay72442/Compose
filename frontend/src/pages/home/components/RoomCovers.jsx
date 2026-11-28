import styles from './LandingCases.module.css';

// Two screen-printed covers. Only the loose sheet and the pencil move.
function ProjectPrint() {
    return <>
        <path className={styles.construction} d="M16 155 196 53l253 143M73 202 301 71M36 180l178 100m150-184 108 60" />
        <g transform="translate(228 145) matrix(.88 .32 -.66 .53 0 0)">
            <g stroke="#22233a" strokeWidth="2.8" strokeLinejoin="round">
                <rect x="-110" y="-59" width="238" height="152" rx="5" fill="#24243c" />
                <rect x="-110" y="-67" width="238" height="152" rx="5" fill="#adaaed" />
                <path d="M-98 69H116M-98 60H40" stroke="#66638d" />
            </g>
        </g>
        <g className={styles.loose}>
            <g transform="translate(226 99) matrix(.88 .32 -.66 .53 0 0)" stroke="#202239" strokeWidth="2.8" strokeLinejoin="round">
                <rect x="-110" y="-73" width="238" height="155" rx="5" fill="#24243c" />
                <rect x="-110" y="-78" width="238" height="155" rx="5" fill="#fffcf3" />
                <path d="M-110-55h238" />
                <path d="M-94-66h5m7 0h5m7 0h5" strokeWidth="4" strokeLinecap="round" />
                <path d="M-95-41H0v75h-95z" fill="#bbb3ff" />
                <path d="m-88 26 28-32 15 15 18-25 20 42Z" fill="#49448e" stroke="none" />
                <circle cx="-76" cy="-24" r="7" fill="#fff8d6" stroke="none" />
                <path d="M14-36h83m-83 13h63" strokeWidth="6" />
                <path d="M14-1h97M14 9h78M14 19h89M-94 52h156" strokeWidth="3" />
            </g>
        </g>
        <g className={styles.tool} transform="translate(0 0)">
            <path d="m321 124 10 43 10-13 16-4z" fill="#ffd08b" stroke="#24243c" strokeWidth="3" strokeLinejoin="round" />
        </g>
    </>;
}

function StudyPrint() {
    return <>
        <path className={styles.construction} d="M42 185c38-39 71-31 52-7-17 18-21-18 33-22M347 74q29-32 70-19" />
        <g transform="rotate(-13 226 120)" stroke="#292c39" strokeLinejoin="round">
            <path d="m121 58 166-10 24 150-169 11z" fill="#313443" strokeWidth="3" />
            <path d="m119 52 167-9 22 148-169 11z" fill="#f7efe0" strokeWidth="2.5" />
            <path d="m132 176 170-9m-169 15 171-9" fill="none" />
            <g className={styles.loose}>
                <path d="m119 52 168-10 20 139-169 11z" fill="#a3b9f6" strokeWidth="2.5" />
                <path d="m144 51 20 138" fill="none" strokeWidth="2" />
                <path d="m168 71 92-5 5 36-91 5z" fill="#fff8dd" strokeWidth="2" />
                <path d="m182 82 52-3m-50 14 65-4" strokeWidth="3" />
                <path d="m230 132 14-10 14 6 2 14-13 10-14-5z" fill="#6b62b3" strokeWidth="2" />
                {[69, 92, 115, 138, 161].map((y, i) => <path key={y} d={`M${136 + i * 3} ${y}c-25 5-32-14-11-16`} fill="none" strokeWidth="4.5" strokeLinecap="round" />)}
            </g>
        </g>
        <g className={styles.tool}>
            <g transform="translate(329 114) rotate(26)" stroke="#292c39" strokeWidth="2.3" strokeLinejoin="round">
                <path d="M-6-70q6-4 12 0v13H-6z" fill="#e4a7a1" />
                <path d="M-6-59H6v108L0 67l-6-18z" fill="#ffd278" />
                <path d="M-6-57H6v9H-6z" fill="#eff1e9" />
                <path d="M0-48v94m-6 3h12" fill="none" />
                <path d="m-2 60 2 7 2-7z" fill="#292c39" />
            </g>
        </g>
    </>;
}

export default function RoomCover({ study }) {
    return <svg viewBox="0 0 440 218" className={styles.print} fill="none" aria-hidden="true" focusable="false">
        <g transform="translate(19 8) scale(.91)">{study ? <StudyPrint /> : <ProjectPrint />}</g>
    </svg>;
}
