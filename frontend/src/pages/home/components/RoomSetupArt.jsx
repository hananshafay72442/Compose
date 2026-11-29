import styles from './RoomSetupArt.module.css';

export default function RoomSetupArt({ step }) {
    const scene = step ?? 0;

    return (
        <svg className={styles.drawing} viewBox="0 0 450 245" data-scene={scene} aria-hidden="true" focusable="false">
            <g className={styles.linework}>
                <path className={styles.softInk} d="M35 217c19-3 30-4 43-3m99 9c21 2 43 1 64-1m67-4c23-2 52-2 77 2m-75 10c13-2 28-2 38-1m-291-4 22-2" />

                {/* The edge lines are intentionally uneven, like a pen drawing. */}
                <path className={styles.arch} d="M248 214c2-29 1-71 1-105-1-26 20-44 49-45 30-2 56 16 56 44l1 106Z" />
                <path className={styles.inside} d="M259 213c1-35 0-72 1-104 0-21 16-34 39-35 24-1 44 13 45 35l1 104Z" />
                <path className={styles.softInk} d="M271 205c19-7 42-8 67-5m-65-13c18-4 43-4 59-2m-16 16 10 10m-38-9-7 9M359 210l-1-86m-7-39c-12-17-32-24-53-23" />

                <g className={styles.creation}>
                    <path className={styles.faintPaper} d="M291 129c8-2 17-2 24 1l5 6c-1 7 0 15 0 22-9 2-23 2-32 0l1-24Z" />
                    <path className={styles.thinInk} d="M289 138c10-1 20 0 29 0m-22 10 5 4 10-10" />
                </g>

                <g className={styles.work}>
                    <path className={styles.faintPaper} d="M275 108c17-2 38-1 55 0l1 48c-20 1-37 1-56-1Z" />
                    <path className={styles.softInk} d="M302 111l1 43m-23-32 16-1m13 22 15-1m-44 5 12-1" />
                    <path className={styles.doorColor} d="m283 127 14 1-1 12-14-1Z" />
                    <path className={styles.paper} d="m308 117 16-1 1 14-14 2Z" />
                    <path className={styles.thinInk} d="m312 123 3 3 5-6" />
                    <circle className={styles.inkFill} cx="305" cy="107" r="2.5" />
                </g>

                <path className={styles.inkFill} d="M248 213c28-3 80-3 106 0l10 8c-25 4-86 4-124 0Z" />
                <path className={styles.doorstep} d="M249 212c38-2 73-2 105 0l7 6c-37 3-77 2-116 0Z" />

                <g key={`door-${scene}`} className={styles.door}>
                    <path className={styles.inkFill} d="m256 91-42-19 1 148 8 5 34-12Z" />
                    <path className={styles.doorColor} d="M255 94c-15-7-27-12-43-18l1 146c17-4 28-7 43-9Z" />
                    <path className={styles.panelInset} d="m219 91 29 12 1 40c-10-1-20-3-29-5Zm1 55 29 5-1 55-28 6Z" />
                    <path className={styles.thinInk} d="m225 107 15 6m-14 1 9 4m-9 79 12-3" />
                    <ellipse className={styles.paper} cx="246" cy="163" rx="3.1" ry="3.9" />
                    <path className={styles.thinInk} d="m253 111 3 2m-3 86 3-1" />
                </g>

                {/* Fox, tail and reaching paw. */}
                <path className={styles.inkFill} d="M113 213c18-4 46-1 88-2l24 6c-27 10-81 10-113 2Z" />
                <path className={styles.paper} d="M153 203c-17 14-48 18-78 8-24-8-35-23-34-41 1-12 7-20 17-25 0 15 13 23 30 25 31 3 52 4 65 33Z" />
                <path className={styles.inkFill} d="M58 145c-12 6-17 16-17 27 1 18 11 27 23 34 4-8 10-10 8-16 8 1 12-3 13-7 1-5 1-9 4-13-16-2-28-12-31-25Z" />
                <path className={styles.softInk} d="M79 195c10 5 25 9 40 5m-83-34-8-5m11 21-11-1" />
                <path className={styles.paper} d="M163 132c19 0 39 15 43 34 1 5 4 14 7 21 4 8 13 10 14 19 2 7-2 11-9 11l-54 1c-17 0-33-11-33-28-1-19 10-51 32-58Z" />
                <path className={styles.faintPaper} d="M180 148c4 15-9 23-11 36-2 14 7 27 15 33l34 1c8 0 11-4 8-10-3-8-14-14-16-23-4-16-8-34-30-37Z" />
                <path className={styles.thinInk} d="M147 206c-4-12 4-22 14-23 16-1 20 14 11 24l-2 7m39-5 1 7m8-7 1 6m-6-16 6 1" />
                <path className={styles.paper} d="M145 113c-7-13-9-28-6-37 1-4 5-4 8-1 10 8 17 14 23 25 4-14 10-25 17-31 4-4 7-2 8 2 4 12 1 23-2 33 9 5 14 14 20 19 5 4 11 4 17 6 3 2 0 6-3 8-14 10-30 15-44 16-22 1-44-9-47-25-1-5 3-11 9-15Z" />
                <path className={styles.inkFill} d="M139 77c2-4 5-3 8-1l11 10c-4 2-10 4-16 3Zm40 1 8-9c4-4 7-2 8 2 2 5 2 9 2 12-7-2-12-3-18-5Z" />
                <path className={styles.thinInk} d="M150 94c0 5 2 10 4 13m29-8 6-8m17 31c-3-4-9-5-13-1m11 20c4-1 8-2 12-5m-62 3c3 0 7 2 8 5" />
                <path className={styles.inkFill} d="M225 127c5 0 8 1 7 4-1 5-5 5-8 4-3-2-2-7 1-8Z" />
                <circle className={styles.inkFill} cx="199" cy="128" r="2.1" />
                <path className={styles.softInk} d="m170 137 6 3m-3-7 5 3" />
                <path className={styles.paper} d="M191 176c12-8 27-13 39-15 5-1 9 1 9 4 0 5-6 7-11 8-8 1-18 6-25 11" />
                <path className={styles.thinInk} d="M229 163l3 3m2-4 2 3" />

                <g key={`cue-${scene}`} className={styles.cue}>
                    {scene === 0 && <g className={styles.spark}>
                        <path className={styles.doorColor} d="M226 39c3 10 6 12 15 14-9 2-12 5-14 15-2-10-5-13-15-15 9-2 12-5 14-14Z" />
                        <path className={styles.thinInk} d="m207 47-3-4m13 21-4 3M244 42l3-5" />
                    </g>}
                    {scene === 1 && <>
                        <path className={styles.flightPath} d="M283 53c14-15 21-16 23-9 3 14-31 15-30 5 1-13 26-21 59-18" />
                        <g className={styles.airplane}>
                            <path className={styles.paper} d="m329 30 61-15-23 39-12-14-16 5 4-12Z" />
                            <path className={styles.doorColor} d="m339 45 4-12 40-15-28 22Z" />
                        </g>
                    </>}
                    {scene === 2 && <g className={styles.spark}>
                        <path className={styles.doorColor} d="M369 105c1-6 6-11 13-11 7 0 12 5 12 12 0 7-5 12-12 12-7 0-13-5-13-13Z" />
                        <path className={styles.thinInk} d="m376 106 4 4 8-9m-19-12-4-4m27 4 4-5m3 27 6 1" />
                    </g>}
                    {scene === 3 && <g transform="translate(360 88)">
                        <g className={styles.spark}>
                            <path className={styles.doorColor} d="M5 14 30 5l1 31-26-8Z" />
                            <path className={styles.paper} d="M5 15c-6 0-7 12 0 13l7 1 1-15Z" />
                            <path className={styles.thinInk} d="m10 30 3 8 5-1-2-5m22-19 6-3m-6 11 8 1m-8 7 5 3" />
                        </g>
                    </g>}
                    {scene === 4 && <g transform="translate(361 89)">
                        <g className={styles.spark}>
                            <path className={styles.paper} d="M1 8c11-2 25-2 35 0l1 28c-11 2-27 2-37-1Z" />
                            <path className={styles.doorColor} d="M1 8c11-2 25-2 35 0l1 8-36 1Z" />
                            <path className={styles.thinInk} d="m10 3-1 9M27 3v9m-14 14 4 4 8-9m17 1 4-3" />
                        </g>
                    </g>}
                    {scene === 5 && <g transform="translate(361 91)">
                        <g className={styles.spark}>
                            <path className={styles.paper} d="M1 6c13-1 27-1 39 0l1 24H0Z" />
                            <path className={styles.doorColor} d="m17 11 11 7-11 7Z" />
                            <path className={styles.thinInk} d="m1 37 39-1m-6-3v6m-32-38 5-3m29 2 4-4" />
                            <circle className={styles.doorColor} cx="34" cy="36" r="2.8" />
                        </g>
                    </g>}
                </g>

                <path className={styles.softInk} d="M384 201c-1-5-5-9-8-12m10 12c1-7 4-13 8-16m-7 17c4-3 8-4 12-3M53 224l-7 4m182 5 3 5" />
            </g>
        </svg>
    );
}
