function Cypress({ x, y, scale = 1 }) {
    return <g transform={`translate(${x} ${y}) scale(${scale})`}>
        <path fill="var(--trees)" d="M0-52C-3-48-8-28-7-16-7-9-4-5 0-4 5-5 8-10 7-21 6-33 3-47 0-52Z" />
        <path fill="var(--ink)" d="M0-52C1-41-3-35 0-24l-4-6 3 13-3-3 3 10-1 10h3v-5c10-3 6-30-1-47Z" />
    </g>;
}

function Arcade({ x, y, count }) {
    return <g transform={`translate(${x} ${y})`} fill="var(--ink)">
        {Array.from({ length: count }, (_, i) =>
            <path key={i} transform={`translate(${i * 10} 0)`} d="M0 15V4a3 3 0 0 1 6 0v11Z" />)}
    </g>;
}

export default function MobileWelcomeArt({ className }) {
    return <svg className={className} viewBox="0 0 360 120" fill="none" aria-hidden="true" focusable="false">
        <circle cx="248" cy="52" r="26" fill="var(--sun)" />
        <g fill="var(--cloud)" opacity=".8">
            <path d="M206 53q2-4 7-3 6-8 14-1 5-1 9 2l14 2Z" />
            <path d="M306 36q4-3 7-2 7-10 17-2 6-1 9 2l14 2Z" />
        </g>
        <path stroke="var(--birds)" strokeWidth="1.3" strokeLinecap="round"
            d="M210 34q3 0 5 2 2-3 5-3M219 22q4-1 7 3 1-4 6-6M237 12q3 0 5 2 1-3 4-4" />

        {/* Distant ridges and the tree line above the quad. */}
        <path fill="var(--ridge)" d="M0 94q25-7 44-2t34 4l27-5 24 3 13-3 19 1 45-12 12-8 13-2 20-12 36 5 20-7 13 2 21-11 19 5v68H0Z" />
        <path fill="var(--hill)" d="M0 108q29-12 57-10c33 2 64 11 111-3l20-7 12-1 20-8 11 1 30-11 20 9 45-8 34-13v63H0Z" />
        <path fill="var(--trees)" opacity=".55" d="M136 110q11-9 23-7 7-9 19-6 4-9 15-9 8-9 21-3l17-4 39 16 90-26v49H136Z" />

        <Cypress x={233} y={99} scale={0.8} />
        <Cypress x={317} y={91} scale={0.93} />

        {/* Sunlit arcade, pitched roofs and the clock tower. */}
        <path fill="var(--wall)" d="M221 80h116v24H221Z" />
        <path fill="var(--shade)" d="M221 81h116v5H221Zm64 0 25 21h-25Z" />
        <path fill="var(--trees)" d="m216 81 13-11h99l13 11Z" />
        <path fill="var(--ink)" d="M216 81h125v2H216Zm61-11h19l11 11h-30Z" />
        <Arcade x={225} y={86} count={4} />
        <Arcade x={292} y={86} count={4} />
        <path fill="var(--wall)" d="M264 39h21v60h-21Z" />
        <path fill="var(--shade)" d="M285 39h7v60h-7Zm-21 0h21v8l-21-4Z" />
        <path fill="var(--ink)" d="M261 38h34v3h-34Zm3 25h28v2h-28Z" />
        <path fill="var(--trees)" d="m261 38 16-17 18 17Z" />
        <path fill="var(--ink)" d="m277 21 18 17h-11Z" />
        <path stroke="var(--ink)" strokeWidth="1.4" d="M277 24V9" />
        <path fill="var(--trees)" d="M277 9q5 2 8 1t7 1l-4 2 3 3q-3-1-6 0t-8-1Z" />
        <circle cx="274.5" cy="52.5" r="6.5" fill="var(--wall)" stroke="var(--ink)" strokeWidth="1.6" />
        <path stroke="var(--ink)" strokeWidth="1.5" strokeLinecap="round" d="m271.5 51 3 1.5 2-3.5" />
        <path fill="var(--trees)" d="M269 72v-3a2 2 0 0 1 4 0v3Zm7 0v-3a2 2 0 0 1 4 0v3Z" />
        <path fill="var(--wall)" d="M258 83 274 73l16 10v19h-32Z" />
        <path fill="var(--trees)" d="m255 83 19-10 19 10Z" />
        <path fill="var(--ink)" d="M255 83h38v2h-38Zm13 18v-8a6 6 0 0 1 12 0v8Z" />
        <path fill="var(--shade)" d="M262 85h3v16h-3Zm21 0h3v16h-3Z" />

        {/* A path leads from the foreground to the main entrance. */}
        <path fill="var(--trees)" d="M0 111c35-13 78-2 112-1 68 2 98-15 164-10 31 2 53-6 84-7v27H0Z" />
        <path fill="var(--wall)" d="M270 100h9c-32 5 13 8-22 20h-43c78-14 10-11 56-20Z" />
        <Cypress x={207} y={107} scale={0.75} />
        <Cypress x={222} y={107} />
        <Cypress x={334} y={105} scale={1.25} />
        <Cypress x={349} y={103} scale={0.85} />
        <path fill="var(--ink)" d="M0 106c25-3 46 12 83 8s66 2 83-2q5-5 12-4 3-8 14-6 7-7 18-1 11-7 22 0 7-1 10 4-34 3-57 15H0Zm270 14q20-10 43-12 0-8 12-9 8-13 19-8 6-9 16-6v35Z" />
    </svg>;
}
