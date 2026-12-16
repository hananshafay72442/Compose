import { useId } from 'react';

export default function MobileWelcomeArt({ className }) {
    const id = useId();
    const paint = name => `url(#${id}-${name})`;
    const tint = 'var(--brand-base)';
    const accent = 'var(--brand-top)';
    const deep = 'var(--brand-spine)';
    const ink = 'color-mix(in srgb, var(--brand-spine) 55%, #14102e)';
    const lilac = 'color-mix(in srgb, var(--brand-base) 48%, white)';

    return <svg className={className} viewBox="0 0 184 152" fill="none" aria-hidden="true" focusable="false">
        <defs>
            <radialGradient id={id + '-shadow'}>
                <stop stopColor={ink} stopOpacity=".38" />
                <stop offset="1" stopColor={deep} stopOpacity="0" />
            </radialGradient>
            <linearGradient id={id + '-binding'} x2="0" y2="1">
                <stop stopColor={tint} />
                <stop offset=".16" stopColor={accent} />
                <stop offset=".74" stopColor={deep} />
                <stop offset="1" stopColor={ink} />
            </linearGradient>
            <linearGradient id={id + '-edges'} x2=".25" y2="1">
                <stop stopColor={tint} />
                <stop offset=".6" stopColor={lilac} />
                <stop offset="1" stopColor="white" />
            </linearGradient>
            <linearGradient id={id + '-pages'} x2="0" y2="1">
                <stop stopColor={lilac} />
                <stop offset=".33" stopColor="white" />
                <stop offset=".77" stopColor="#fcfbff" />
                <stop offset="1" stopColor={lilac} />
            </linearGradient>
            <linearGradient id={id + '-jacket'} x1=".25" y1="0" x2=".65" y2=".9">
                <stop stopColor={lilac} />
                <stop offset=".65" stopColor={tint} />
                <stop offset="1" stopColor={accent} />
            </linearGradient>
            <linearGradient id={id + '-ribbon'} x2="0" y2="1">
                <stop stopColor="#c46923" />
                <stop offset=".29" stopColor="#ffe398" />
                <stop offset=".65" stopColor="#ffc250" />
                <stop offset="1" stopColor="#ec8625" />
            </linearGradient>
            <linearGradient id={id + '-crown'}>
                <stop stopColor={deep} />
                <stop offset=".18" stopColor={accent} />
                <stop offset=".55" stopColor={deep} />
                <stop offset=".91" stopColor={ink} />
                <stop offset="1" stopColor={deep} />
            </linearGradient>
            <linearGradient id={id + '-cap'} x1=".15" y1=".2" x2=".8" y2=".85">
                <stop stopColor={lilac} />
                <stop offset=".32" stopColor={tint} />
                <stop offset=".75" stopColor={accent} />
                <stop offset="1" stopColor={deep} />
            </linearGradient>
            <linearGradient id={id + '-gold'}>
                <stop stopColor="#e48a24" />
                <stop offset=".28" stopColor="#ffdb73" />
                <stop offset=".5" stopColor="#ffbd42" />
                <stop offset="1" stopColor="#cb6013" />
            </linearGradient>
        </defs>

        <ellipse cx="93" cy="128" rx="91" ry="23" fill={paint('shadow')} />
        <ellipse cx="93" cy="130" rx="66" ry="15" fill={paint('shadow')} />

        {/* Hardback with a rounded spine, foil bands and the folded Compose C. */}
        <path d="M20 95 77 70l87 23v24q0 2-3 3l-54 22q-4 2-9 0l-78-21Z" fill={deep} />
        <path d="m103 119 61-26v3l-60 26Z" fill={ink} />
        <path d="m104 119 57-24q-3 11 0 21l-57 23q-9-10 0-20Z" fill={paint('edges')} />
        <path d="m108 125 51-21m-51 27 36-15" stroke={deep} opacity=".19" />
        <path d="m103 139 59-24q3-1 2 2l-60 25Z" fill={accent} />
        <path d="m18 96 56-25q3-1 7 0l81 21q5 1 0 3l-58 25Z" fill={paint('jacket')} />
        <g transform="matrix(1 .27 0 1 0 90)">
            <path d="M22 0h82q3 0 2 3c-7 2-7 19 0 20q1 3-2 3H22C7 26 7 0 22 0Z" fill={paint('binding')} />
            <path d="M14 5Q17 1 23 1h80" stroke="white" strokeOpacity=".42" strokeWidth="1.4" />
            <path d="M28 0c-6 5-6 21 0 26M34 0c-6 5-6 21 0 26M91 0c-6 5-6 21 0 26M97 0c-6 5-6 21 0 26"
                stroke={lilac} strokeWidth="1.6" opacity=".75" />
            <path d="m55 10 4-4h7l3 3-2.5 2.5L64 9h-3.5L58 12Zm0 1 3 2v1l-3 3Zm0 7 3-3 2.5 2.5H64l2.5-2.5 2.5 2.5-3 3h-7Z"
                fill="white" />
        </g>

        {/* The upper book faces the other way, with a ribbon tucked between the pages. */}
        <path d="M22 94 74 71l83 19-55 26q-3 1-7 0L22 99Z" fill={deep} opacity=".45" />
        <path d="m22 97 74 17q3 1 6-1l51-24c9-4 9-25-2-26L96 88 22 72Z" fill={paint('jacket')} />
        <path d="m21 92 78 17v5L21 97q-4-1 0-5Z" fill={accent} />
        <g transform="matrix(1 .22 0 1 0 68)">
            <path d="M23 4h74c7 0 7 17 0 17H23q3-8 0-17Z" fill={paint('pages')} />
            <path d="M25 11h33m11 0h29m-72 5h69" stroke={tint} strokeOpacity=".35" />
            <path d="M40 5h13q-3 4-3 10v19l-6-6-6 5V14q0-6 2-9Z" fill={deep} opacity=".22" />
            <path d="M38 5h13q-3 4-3 10v18l-6-6-7 6V15q0-7 3-10Z" fill={paint('ribbon')} />
            <path d="M36 30V14q0-5 2-8" stroke="white" strokeOpacity=".45" />
        </g>
        <path d="m20 69 52-23 81 18-52 27q-3 2-6 1L20 75q-3-2 0-6Z" fill={tint} />
        <path d="m20 69 50-23q3-2 7-1l74 17q6 1 1 4L102 88q-3 2-7 1L20 72q-4-1 0-3Z" fill={paint('edges')} />
        <path d="m21 72 74 17q4 1 7-1l49-22" stroke="white" strokeOpacity=".8" strokeWidth="1.4" />
        <path d="m106 93 44-20q4-2 5 3" stroke={lilac} strokeWidth="1.6" strokeLinecap="round" opacity=".58" />

        {/* Satin cap, with a cast shadow under the board and a narrow bevel. */}
        <ellipse cx="92" cy="69" rx="54" ry="16" fill={paint('shadow')} />
        <path d="M49 40h84l-3 23q0 6-9 10c-16 7-44 10-64-2q-5-3-5-7Z" fill={paint('crown')} />
        <path d="m49 42 84-3-2 14-33 14q-6 3-12 0L50 53Z" fill={ink} opacity=".38" />
        <path d="M53 64c2 9 39 22 72 6" stroke={tint} strokeOpacity=".48" strokeWidth="1.3" />
        <path d="M20 34v5q0 2 4 4l61 21q6 2 12 0l62-23q4-1 4-4v-5Z" fill={ink} />
        <path d="m20 34 72 23v8q-4 0-7-1L24 43q-4-2-4-4Z" fill={deep} />
        <path d="M24 31 86 9q5-2 11 0l62 20q8 3 0 6L97 59q-6 2-12 0L24 38q-8-4 0-7Z" fill={paint('cap')} />
        <path d="m24 37 61 21q6 2 12 0l62-24" stroke={lilac} strokeWidth="1.5" opacity=".74" strokeLinecap="round" />

        {/* Braided cord rolls over the brim into a weighted tassel. */}
        <path d="m91 34 42 12" stroke={ink} strokeWidth="4.5" opacity=".38" />
        <path d="m91 32 45 13q7 2 7 9l1 10" stroke="#cd6716" strokeWidth="4.4" />
        <path d="m91 31 45 13q8 2 8 10l1 10" stroke="#ffcf54" strokeWidth="3" />
        <path d="m93 30 43 13q9 2 9 11" stroke="#fff1b4" strokeWidth="1.2" />
        <ellipse cx="91" cy="33" rx="7" ry="3.8" fill={deep} opacity=".6" />
        <ellipse cx="91" cy="31" rx="6" ry="3.8" fill={paint('gold')} />
        <ellipse cx="91" cy="29.5" rx="4.7" ry="2.2" fill="#ffe389" />
        <g transform="translate(-3 -7) rotate(-8 147 70)">
            <path d="M142 69q0-5 6-5t6 6l-1 5q4 7 5 21-8 4-16 0 0-14 3-22Z" transform="translate(-3 3)" fill={ink} opacity=".18" />
            <path d="M144 74q-4 8-4 22 8 4 16 0-1-16-6-22Z" fill={paint('gold')} />
            <path d="M145 77q-2 9-2 18m5-18 1 19m1-17 3 16" stroke="#ffec9a" strokeWidth="1.35" opacity=".75" />
            <circle cx="147" cy="70" r="5.8" fill={paint('gold')} />
            <circle cx="145.5" cy="68.4" r="1.7" fill="#fff1ab" />
            <rect x="142" y="73" width="10" height="4.2" rx="2.1" fill="#cd6617" />
            <path d="M144 74.4h6" stroke="#ffe388" strokeWidth="1.4" strokeLinecap="round" />
        </g>

        <path d="M19 7q1 9 9 10-8 1-9 10-1-9-9-10 8-1 9-10Z" fill={accent} />
        <path d="M155 6q1 6 6 7-5 1-6 7-1-6-6-7 5-1 6-7Z" fill="#ffb132" />
        <path d="M171 51q1 8 8 9-7 1-8 9-1-8-8-9 7-1 8-9Z" fill={tint} />
    </svg>;
}
