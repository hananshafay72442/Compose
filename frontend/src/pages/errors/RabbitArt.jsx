import styles from './ErrorPage.module.css';

function ProfileFace() {
    return <>
        <path className={styles.fur} d="M195 91c19-7 43-5 58 7 9 7 10 16 17 20l13 6c6 4 7 10 3 18-10 17-35 27-63 24-26-2-44-14-50-31-5-17 5-36 22-44Z" />
        <path className={styles.muzzle} d="M233 147c9-4 13-12 22-14 9-3 21-1 29 4-7 16-31 28-58 27-4-4-2-13 7-17Z" />
        <path className={styles.detail} d="M230 109c4-3 9-3 13-1m27 27c-1 6-5 10-12 11m11-7c3 2 6 2 9 0m-55 6-8 1m8 3-7 3" />
        <ellipse className={styles.ink} cx="237" cy="119" rx="3.9" ry="4.9" />
        <circle className={styles.glint} cx="238" cy="117.6" r="1.1" />
        <path className={styles.ink} d="M267 129c1-3 7-4 11-3 3 1 2 3 0 5-4 4-9 3-11-2Z" />
        <ellipse className={styles.blush} cx="221" cy="137" rx="7" ry="3.4" />
    </>;
}

function FacingFace({ front, waiting }) {
    return <>
        <path className={styles.fur} d={front ?
            'M185 104c8-11 23-17 42-17 19 0 35 7 43 18 8 11 9 26 4 38-6 15-23 23-46 23s-42-8-48-24c-5-13-4-27 5-38Z' :
            'M185 105c9-13 25-19 44-18 20 1 34 9 41 23 6 12 11 18 9 28-3 18-23 31-45 31-23 1-45-8-53-25-6-12-5-26 4-39Z'} />
        <path className={styles.muzzle} d={front ?
            'M207 145c0-8 9-13 20-13s20 5 20 13c0 10-11 16-20 16s-20-6-20-16Z' :
            'M214 149c0-9 10-15 22-15 12-1 21 4 22 12 1 10-12 16-23 16-11 0-21-5-21-13Z'} />
        <path className={styles.detail} d={front ?
            'M199 111c3-2 7-3 11-2m34 0c4-1 8 0 11 2m-27 28v5m-10 4c4 2 8 0 10-4 2 4 6 6 10 4m-36-4-8 1m9 3-8 3m57-7 8 1m-9 3 8 3' :
            'M202 111c4-2 8-2 12-1m31 2c4-1 7 0 10 2m-18 25v5m-9 5c4 2 7 0 9-5 2 4 5 5 9 4m-39-10-9 1m10 3-8 2m60 1 7 1'} />
        {waiting ? <path className={styles.detail} d="M201 122q6 5 12 0m29 0q6 5 12 0" /> : <>
            <ellipse className={styles.ink} cx={front ? 207 : 210} cy="121" rx="3.6" ry="4.8" />
            <ellipse className={styles.ink} cx={front ? 247 : 249} cy={front ? 121 : 123} rx="3.5" ry="4.6" />
            <circle className={styles.glint} cx={front ? 208 : 211} cy="119.6" r="1" />
            <circle className={styles.glint} cx={front ? 248 : 250} cy={front ? 119.6 : 121.6} r="1" />
        </>}
        <ellipse className={styles.blush} cx={front ? 198 : 201} cy="134" rx="5.8" ry="2.9" />
        <ellipse className={styles.blush} cx={front ? 256 : 261} cy="135" rx="5.6" ry="2.9" />
        <path className={styles.ink} d={front ? 'M222 135q6-4 12 0-2 7-6 7t-6-7Z' : 'M231 135q6-3 12 0-1 6-5 7t-7-7Z'} />
    </>;
}

function Rabbit({ scene }) {
    const profile = ['folder', 'letter', 'door'].includes(scene);
    const front = scene === 'clock' || scene === 'papers';
    const reach = ['folder', 'key', 'letter'].includes(scene);
    const fold = scene === 'clock' || scene === 'door';

    return <>
        <path className={styles.light} d="M155 219c-14-5-24 2-24 13 1 13 13 18 28 12l9-7Z" />
        <path className={styles.fur} d="M202 151c-23 4-45 28-49 60-3 26 8 44 36 45l47 1c11 0 18-8 15-21-4-17-14-23-13-38l3-26Z" />
        <path className={styles.fur} d="M188 252c-3-14 0-26 7-34 8-9 20-10 28-3 7 6 7 15 4 24 12-1 23 1 26 9 2 7-6 12-24 12h-22" />
        <path className={styles.detail} d="M237 252v5m7-6v4m-78-22c-4-8-5-16-3-23" />
        <g className={scene === 'cable' || scene === 'papers' ? styles.earTilt : undefined}>
            <path className={styles.fur} d="M201 101c-15-5-28-19-36-34-11-19-10-39-1-44 9-5 21 7 28 20 7 14 10 28 11 39 2-19 9-39 19-53 8-11 16-15 22-11 9 6 5 24-2 43-5 13-11 24-20 37Z" />
            <path className={styles.ear} d="M193 84c-10-8-18-21-22-32-4-10-5-19-2-21 4-2 11 9 16 21 4 10 7 21 8 32Zm19 2c4-17 9-32 14-43 6-12 11-17 14-15 3 2 0 15-6 28-6 12-13 24-22 30Z" />
        </g>
        {profile ? <ProfileFace /> : <FacingFace front={front} waiting={scene === 'clock'} />}
        {reach ? <path className={styles.fur} d="M219 186c18-11 35-16 56-18 9-1 15 2 15 7 1 5-4 9-12 10-17 3-28 8-43 18" />
            : fold ? <path className={styles.fur} d="M222 178c9 3 21 5 30 10 9 6 3 16-5 16-12 1-20-5-26-7" />
                : <path className={styles.fur} d="M228 179c14 4 22 11 34 16 8 3 16 5 16 11-1 8-12 10-23 5-11-4-19-9-26-12" />}
        <path className={styles.detail} d={reach ? 'm275 172 4 4m3-5 4 4' : fold ? 'm246 194 4 3' : 'm265 201 4 4m3-2 3 4'} />
    </>;
}

function Folder() {
    return <>
        <path className={styles.light} d="m279 124 38-8 19 13 77-14c7-2 13 2 15 8l17 99-146 29-24-117c-1-5 0-8 4-10Z" />
        <path className={styles.paper} d="m348 100 24-6 19 14 15 68-48 10-17-77c-1-4 2-8 7-9Z" />
        <path className={styles.detail} d="m372 94 3 17 15-3m-34 12 23-6m-21 14 18-4m-16 12 25-5" />
        <path className={styles.accent} d="M289 179c-1-6 3-9 9-10l43-8 10-9 76-14c7-2 11 2 12 8l10 85c1 7-3 11-9 12l-129 25c-7 1-12-2-13-7Z" />
        <path className={styles.light} d="m385 201 31-6 3 13-31 6Z" />
        <path className={styles.detail} d="m394 205 14-3m-111-21 13 76 125-24" />
    </>;
}

function Scene({ scene }) {
    switch (scene) {
        case 'folder':
            return <Folder />;
        case 'letter':
            return <>
                <path className={styles.accent} d="m293 165 75-12 38 19 11 63-117 19-12-74Z" />
                <path className={styles.paper} d="m303 135 34-7 7 13 11-15 15 8 9-10 13 60-77 15Z" />
                <path className={styles.detail} d="m317 152 46-9m-44 18 28-5m-26 13 48-9" />
                <path className={styles.light} d="m290 173 57 19 59-20 12 63-118 19Z" />
                <path className={styles.detail} d="m301 243 36-44m68 31-44-35" />
            </>;
        case 'key':
            return <>
                <path className={styles.warm} d="M278 168c-8-13-3-28 9-35 13-7 28-3 35 10 4 7 4 14 1 21l57 28-6 12-12-6-5 10-11-5 5-10-35-17c-12 10-29 6-38-8Z" />
                <circle className={styles.paper} cx="296" cy="151" r="8" />
                <path className={styles.detail} d="m319 168 53 27" />
                <path className={styles.light} d="m328 235 79-8 2 27-79 9Z" />
                <path className={styles.detail} d="m342 247 50-5m-38 11 23-3" />
            </>;
        case 'door':
            return <>
                <path className={styles.light} d="m305 256 3-103c1-27 18-44 45-45 27 0 49 18 49 41l5 104Z" />
                <path className={styles.accent} d="m316 253 3-101c1-20 16-33 35-33 21 0 36 13 37 33l4 101Z" />
                <path className={styles.detail} d="M329 240v-86c1-13 12-23 25-23 15 0 26 11 27 25l3 82Z" />
                <path className={styles.warm} d="M345 179v-6c0-12 18-13 19-1v7m-23 1 27-1 1 22-28 1Z" />
                <path className={styles.detail} d="M355 187v6m-54 64 111-3" />
            </>;
        case 'clock':
            return <>
                <path className={styles.light} d="m319 234-9 19h64l-8-19m19-2 15 20-20 2-7-14" />
                <circle className={styles.accent} cx="352" cy="190" r="51" />
                <circle className={styles.paper} cx="352" cy="190" r="41" />
                <path className={styles.detail} d="M352 157v6m0 55v5m-33-33h6m55 0h5m-33-20v20l18 9" />
                <circle className={styles.warm} cx="352" cy="190" r="3.5" />
            </>;
        case 'papers':
            return <>
                <path className={styles.accent} d="m314 229 96-19 9 27-97 20Z" />
                <path className={styles.paper} d="m303 213 92-30 9 26-92 28Z" />
                <path className={styles.light} d="m321 187 78-49 15 22-80 53Z" />
                <path className={styles.paper} d="m344 134 28-40 32 21-17 42Z" />
                <path className={styles.detail} d="m358 128 24 16m-18-23 20 13m-48 56 54-35m-55 59 47-15m-41 43 45-10" />
                <path className={styles.warm} d="m406 188 10-4 9 20-7-2-4 7Z" />
            </>;
        case 'repair':
            return <>
                <path className={styles.warm} d="M351 170v-8c0-8 7-13 15-13s15 5 15 13v8h-7v-8c0-4-3-7-8-7s-8 3-8 7v8Z" />
                <path className={styles.accent} d="m313 169 91-2 16 18 1 62-107 4-9-16Z" />
                <path className={styles.light} d="m304 192 116-6 1 22-115 5Z" />
                <path className={styles.warm} d="m354 202 15-1v14l-15 1Z" />
                <path className={styles.detail} d="m318 239 88-4m-98-53 101-2" />
            </>;
        default:
            return <>
                <path d="M304 201c-18 13-12 37 8 48 27 15 47-3 60-14 9-8 21-8 35-3" strokeWidth="4" />
                <path className={styles.accent} d="m289 171 25-3 19 13-17 22-24-8Z" />
                <path className={styles.warm} d="m324 173 13-12 4 5-12 13m1 7 13-12 5 5-11 12" />
                <path className={styles.light} d="m405 216 29 4-3 25-29-3Z" />
                <path className={styles.detail} d="m419 227-1 4m6-3-1 4" />
            </>;
    }
}

export default function RabbitArt({ scene }) {
    return (
        <svg viewBox="0 0 540 290" className={styles.rabbit} data-scene={scene} aria-hidden="true" focusable="false" fill="none">
            <ellipse className={styles.ground} cx="279" cy="262" rx="187" ry="16" />
            <g className={styles.illustration}>
                <path className={styles.light} d="m89 219 39-6 14 12-1 24-37 9-17-13Z" />
                <path className={styles.detail} d="m89 219 15 12 38-6m-38 6v27" />
                <Scene scene={scene} />
                <g transform={scene === 'papers' ? 'rotate(-8 205 251)' : scene === 'cable' ? 'rotate(5 205 251)' : undefined}>
                    <Rabbit scene={scene} />
                </g>
                <g className={styles.marks}>
                    {scene === 'folder' ? <>
                        <path d="M307 90c-2-8 4-15 12-15 8 0 13 4 13 10 0 9-12 12-12 19m0 7v2" className={styles.signal} />
                        <path d="m297 101-7-5m52-18 7-5m-2 17 7 1" className={styles.detail} />
                    </> : <path className={styles.warm} d="M406 91c2 7 4 9 11 10-7 2-9 4-11 11-1-7-4-9-10-11 6-1 9-3 10-10Z" />}
                    <path className={styles.detail} d="m462 218 7-3m-6 11 8 1m-383-29 6 3m-7 5 5 1" />
                </g>
            </g>
        </svg>
    );
}
