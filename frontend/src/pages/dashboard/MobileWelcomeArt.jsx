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

function ClockTower() {
    return <g>
        <Cypress x={233} y={99} scale={0.8} />
        <Cypress x={317} y={91} scale={0.93} />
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

    </g>;
}

function Greenhouse() {
    return <g>
        <Cypress x={321} y={97} scale={0.85} />
        <path fill="var(--wall)" d="M232 72h89v29h-89Z" />
        <path fill="var(--glass)" d="m227 73 15-19h68l15 19ZM237 76h79v20h-79Z" />
        <path stroke="var(--wall)" strokeWidth="1.7"
            d="m248 73 7-19m7 19 4-19m20 19-3-19m20 19-7-19M247 76v20m11-20v20m36-20v20m11-20v20M237 87h79" />
        <path fill="var(--trees)" d="M237 96v-6q5-5 9 2 3-7 8-3 4-9 9 2v5Zm50 0v-5q5-6 9 1 5-9 10-3 4-5 10 2v5Z" />
        <path fill="var(--ink)" d="M227 72h98v3h-98Zm35 29V87a12 12 0 0 1 24 0v14Z" />
        <path fill="var(--glass)" d="M266 100V87a8 8 0 0 1 16 0v13Z" />
        <path stroke="var(--wall)" strokeWidth="1.5" d="M274 79v21m-8-12h16" />
        <path fill="var(--wall)" d="M232 96h30v3h-30Zm54 0h35v3h-35Z" />
    </g>;
}

function StoneBridge() {
    return <g>
        <Cypress x={325} y={96} scale={0.7} />
        <path fill="var(--wall)" fillRule="evenodd"
            d="M192 100q26-15 55-17 34-7 62 1l31 11v14H192ZM232 110V99a9 9 0 0 0-18 0v11Zm44 0V98a18 18 0 0 0-36 0v12Zm26 0v-9a10 10 0 0 0-20 0v9Z" />
        <path stroke="var(--shade)" strokeWidth="1.5" d="m195 102 19-7m19-4 10-2m31-1 10 1m18 6 34 10m-137 1 11-4m94-2 24 8" />
        <path stroke="var(--ink)" strokeWidth="1.6" strokeLinecap="round"
            d="M192 99q57-43 148-6m-135-2v-6m16-1v-7m17 2v-7m20 3v-7m20 7v-7m20 10v-7m19 12v-6M205 85q52-30 112-8" />
    </g>;
}

function Boathouse() {
    return <g>
        <Cypress x={326} y={98} scale={0.82} />
        <path fill="var(--trees)" d="M246 101h88v5h-88Z" />
        <path fill="var(--ink)" d="M252 103h3v10h-3Zm23 0h3v9h-3Zm44 0h3v8h-3Z" />
        <path fill="var(--wall)" d="M261 76h57v25h-57Z" />
        <path fill="var(--shade)" d="M292 75h26v26h-26Z" />
        <path fill="var(--trees)" d="m254 77 17-19h34l19 19Z" />
        <path fill="var(--ink)" d="m271 58 19 19h-36Zm-17 18h70v3h-70Zm13 25V86h15v15Z" />
        <path fill="var(--glass)" d="M295 83h14v10h-14Z" />
        <path stroke="var(--wall)" strokeWidth="1.5" d="M302 83v10m-7-5h14" />
        <path stroke="var(--ink)" strokeWidth="1.2" d="M232 89v20" />
        <path fill="var(--wall)" d="m231 90-10 15h10Zm3 5v10h6Z" />
        <path fill="var(--ink)" d="M217 107h27l-4 4h-18Z" />
    </g>;
}

function Library() {
    return <g>
        <Cypress x={318} y={94} scale={0.88} />
        <path fill="var(--shade)" d="M226 68h99v34h-99Z" />
        <path fill="var(--wall)" d="M251 61h46v41h-46Z" />
        <path fill="var(--trees)" d="m221 69 10-10h88l12 10Zm25-8 28-16 28 16Z" />
        <path fill="var(--ink)" d="M221 68h29v3h-29Zm77 0h33v3h-33Zm-52-8h56v3h-56Z" />
        <path fill="var(--window)"
            d="M231 89V78h6v11Zm11 0V78h6v11Zm59 0V78h6v11Zm11 0V78h6v11ZM268 73v-5a6 6 0 0 1 12 0v5Z" />
        <path fill="var(--shade)" d="M254 77h40v3h-40Zm0 18h40v3h-40Z" />
        <path fill="var(--ink)" d="M260 96V82h4v14Zm10 0V82h8v14Zm14 0V82h4v14Z" />
        <path fill="var(--wall)" d="M251 98h46v4h-46Z" />
    </g>;
}

function Windmill() {
    return <g>
        <Cypress x={314} y={99} scale={0.64} />
        <path fill="var(--wall)" d="m260 101 5-48h20l6 48Z" />
        <path fill="var(--shade)" d="m276 53 9 1 6 47h-11Z" />
        <path fill="var(--trees)" d="m262 55 13-16 14 16Z" />
        <path fill="var(--ink)" d="M262 54h27v3h-27Zm8 47V90a4 4 0 0 1 8 0v11Z" />
        <path fill="var(--window)" d="M271 80v-7h6v7Z" />
        <g transform="translate(275 61) rotate(29)">
            <path stroke="var(--ink)" strokeWidth="1.8" d="M0-33V33m-33-33h66" />
            <path fill="var(--trees)" d="M0-32h8l-4 23H0Zm32 32v8L9 4V0ZM0 32h-8l4-23h4Zm-32-32v-8l23 4v4Z" />
            <path stroke="var(--wall)" strokeWidth=".75" d="M1-28h6m-6 5h5m22 24v6m-5-6v5m-24 22h-6m6-5h-5m-22-24v-6m5 6v-5" />
            <circle r="3" fill="var(--ink)" />
        </g>
    </g>;
}

function Observatory() {
    return <g>
        <Cypress x={317} y={98} scale={0.76} />
        <path fill="var(--shade)" d="M237 80h74v20h-74Z" />
        <path fill="var(--trees)" d="m230 81 12-12h63l12 12Z" />
        <path fill="var(--wall)" d="M250 74h48v27h-48Z" />
        <path fill="var(--glass)" d="M250 74a24 24 0 0 1 48 0Z" />
        <path fill="var(--trees)" d="M274 50q18 4 21 24h3a24 24 0 0 0-24-24Z" />
        <path fill="var(--ink)" d="m278 51 6 2-18 21h-9Z" />
        <path fill="var(--wall)" d="m270 57 10-10 4 4-10 10Z" />
        <path fill="var(--ink)" d="M247 73h54v4h-54Zm18 28V89a9 9 0 0 1 18 0v12Z" />
        <path fill="var(--window)" d="M239 86h7v9h-7Zm65 0h5v9h-5Zm-36 15V89a6 6 0 0 1 12 0v12Z" />
    </g>;
}

function LanternPavilion() {
    return <g>
        <Cypress x={324} y={99} scale={0.74} />
        <path fill="var(--trees)" d="M236 100h88v5h-88Z" />
        <path fill="var(--ink)" d="M241 104h3v7h-3Zm72 0h3v7h-3Z" />
        <path fill="var(--shade)" d="M250 74h56v26h-56Z" />
        <path fill="var(--ink)" d="M254 100V84h12v16Zm18 0V84h12v16Zm18 0V84h12v16Z" />
        <path fill="var(--trees)" d="M237 77q18-8 40-25 18 15 42 25Z" />
        <path fill="var(--glass)" d="M237 77q18-8 40-25l-11 24Z" />
        <path fill="var(--ink)" d="M237 76h82v3h-82Z" />
        <path stroke="var(--wall)" strokeWidth="1" d="M260 79v7m18-7v7m18-7v7" />
        <path fill="var(--window)"
            d="M257 85h6v7h-6Zm18 0h6v7h-6Zm18 0h6v7h-6Zm-35 23h6v1h-6Zm16 2h8v1h-8Zm18 2h8v1h-8Z" />
    </g>;
}

const landmarks = {
    morning: [ClockTower, Greenhouse],
    afternoon: [StoneBridge, Boathouse],
    evening: [Library, Windmill],
    night: [Observatory, LanternPavilion],
};

const sunlight = {
    morning: [[248, 52, 26], [248, 65, 24]],
    afternoon: [[294, 31, 18], [316, 29, 18]],
    evening: [[306, 65, 29], [251, 64, 27]],
};

function Sky({ period, alternate }) {
    if (period === 'night') {
        return <g fill="var(--sun)">
            <path transform={alternate ? 'translate(64 -1)' : undefined}
                d="M252 17a16 16 0 1 0 9 25 15 15 0 0 1-9-25Z" />
            <path d="m222 25 1 3 3 1-3 1-1 3-1-3-3-1 3-1Zm65-10 1 3 3 1-3 1-1 3-1-3-3-1 3-1Zm36 34 1 2 2 1-2 1-1 2-1-2-2-1 2-1Z" />
            <path opacity=".66" d="M232 50h2v2h-2Zm47-8h2v2h-2Zm26-17h2v2h-2Zm33-2h2v2h-2ZM210 43h1v1h-1Z" />
        </g>;
    }

    const [cx, cy, radius] = sunlight[period][Number(alternate)];
    return <g>
        <circle cx={cx} cy={cy} r={radius} fill="var(--sun)" />
        <g fill="var(--cloud)" opacity=".8">
            <path d="M206 53q2-4 7-3 6-8 14-1 5-1 9 2l14 2Z" />
            <path d="M306 36q4-3 7-2 7-10 17-2 6-1 9 2l14 2Z" />
        </g>
        <path stroke="var(--birds)" strokeWidth="1.3" strokeLinecap="round"
            d="M210 34q3 0 5 2 2-3 5-3M219 22q4-1 7 3 1-4 6-6M237 12q3 0 5 2 1-3 4-4" />
    </g>;
}

export default function MobileWelcomeArt({ className, period, alternate }) {
    const Landmark = landmarks[period][Number(alternate)];
    const waterfront = period === 'afternoon' || (period === 'night' && alternate);

    return <svg className={className} viewBox="0 0 360 120" fill="none" aria-hidden="true" focusable="false">
        <Sky period={period} alternate={alternate} />
        <path fill="var(--ridge)" d="M0 94q25-7 44-2t34 4l27-5 24 3 13-3 19 1 45-12 12-8 13-2 20-12 36 5 20-7 13 2 21-11 19 5v68H0Z" />
        <path fill="var(--hill)" d="M0 108q29-12 57-10c33 2 64 11 111-3l20-7 12-1 20-8 11 1 30-11 20 9 45-8 34-13v63H0Z" />
        <path fill="var(--trees)" opacity=".55" d="M136 110q11-9 23-7 7-9 19-6 4-9 15-9 8-9 21-3l17-4 39 16 90-26v49H136Z" />

        {waterfront && <>
            <path fill="var(--lake)" d="M0 111q36-5 79 0t80-2q40-12 80-11 67 1 121-12v34H0Z" />
            <path stroke="var(--cloud)" strokeWidth="1" strokeLinecap="round" opacity=".65"
                d="M147 115h32m8 1h15m-30-5h34m19 3h22m18 3h45m11-5h26m-196-9h17m146-7h18" />
        </>}
        <Landmark />

        {waterfront ? <>
            <Cypress x={350} y={106} scale={0.94} />
            <path fill="var(--ink)" d="M0 111q26-4 59 2t79 3l19 4H0Zm301 9q13-7 29-8 6-8 14-8 7-7 16-7v23Z" />
        </> : <>
            <path fill="var(--trees)" d="M0 111c35-13 78-2 112-1 68 2 98-15 164-10 31 2 53-6 84-7v27H0Z" />
            <path fill="var(--wall)" d="M270 100h9c-32 5 13 8-22 20h-43c78-14 10-11 56-20Z" />
            <Cypress x={207} y={107} scale={0.75} />
            <Cypress x={222} y={107} />
            <Cypress x={334} y={105} scale={1.25} />
            <Cypress x={349} y={103} scale={0.85} />
            <path fill="var(--ink)" d="M0 106c25-3 46 12 83 8s66 2 83-2q5-5 12-4 3-8 14-6 7-7 18-1 11-7 22 0 7-1 10 4-34 3-57 15H0Zm270 14q20-10 43-12 0-8 12-9 8-13 19-8 6-9 16-6v35Z" />
        </>}
    </svg>;
}
