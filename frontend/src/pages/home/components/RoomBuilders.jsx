import styles from './Hero.module.css';

export default function RoomBuilders() {
    return (
        <svg className={styles.scene} viewBox="0 0 640 510" width="640" height="510" aria-hidden="true" focusable="false">
            <g strokeLinecap="round" strokeLinejoin="round">
            {/* A two-color editorial field with an open edge. */}
                <path fill="var(--art-wash)" d="M80 158C126 85 232 61 338 67c120 7 208 58 229 137 20 74-12 155-82 199-77 49-229 61-335 14C67 380 27 286 48 209c6-21 17-37 32-51Z"/>
                <path fill="var(--art-lilac)" d="M371 75c103 14 176 61 196 129 20 74-12 155-82 199-39 25-94 39-152 43L464 287Z"/>
                <path fill="none" stroke="var(--art-violet)" strokeWidth="2" d="M102 124c17-15 36-27 57-34m360 287c29-24 47-52 54-84" opacity=".7"/>
                <path fill="var(--art-violet)" d="M75 184l6-15 6 15 15 6-15 6-6 15-6-15-15-6Zm454-59 4-11 4 11 11 4-11 4-4 11-4-11-11-4Z"/>
                <circle cx="563" cy="154" r="4" fill="var(--art-violet)"/>
                <path stroke="var(--art-indigo)" fill="none" strokeWidth="2" d="M66 431h538m-490 15h62m315 0h89" opacity=".7"/>

                {/* Compose workspace window. */}
                <rect x="103" y="155" width="412" height="242" rx="24" fill="var(--art-indigo)" opacity=".22"/>
                <rect x="92" y="143" width="412" height="242" rx="24" fill="var(--art-milk)"/>
                <path fill="var(--art-violet)" d="M92 167c0-13 11-24 24-24h364c13 0 24 11 24 24v20H92Z"/>
                <path fill="var(--art-milk)" d="M114 165a4 4 0 1 0 8 0 4 4 0 0 0-8 0Zm13 0a4 4 0 1 0 8 0 4 4 0 0 0-8 0Zm13 0a4 4 0 1 0 8 0 4 4 0 0 0-8 0Z"/>
                <path fill="none" stroke="var(--art-milk)" strokeWidth="3" d="M442 165h41" opacity=".75"/>
                <rect x="110" y="204" width="86" height="161" rx="13" fill="var(--art-wash)"/>
                <path fill="none" stroke="var(--art-indigo)" strokeWidth="4" d="m128 230 8-8h10l7 8-7 8h-10Zm22 0h-10" opacity=".8"/>
                <path fill="none" stroke="var(--art-line)" strokeWidth="3" d="M126 258h48m-48 19h44m-44 19h33"/>
                <g transform="translate(122 309)">
                  <rect width="60" height="40" rx="8" fill="var(--art-indigo)" />
                  <path d="M26 9q-2-1-2 1v12q0 2 2 1l10-6q2-1 0-2Z" fill="var(--art-milk)" />
                  <path d="M9 32h42" stroke="var(--art-milk)" opacity=".48" strokeWidth="2.5" />
                  <circle className={styles.playhead} cx="13" cy="32" r="3" fill="var(--art-lime)" />
                </g>
                <path fill="var(--art-lilac)" d="M112 270h5v14h-5Z"/>
                <rect x="211" y="204" width="272" height="160" rx="15" fill="var(--art-wash)"/>
                <path fill="none" stroke="var(--art-line)" strokeWidth="1.6" strokeDasharray="3 6" d="M290 266c28-5 34 55 66 24 12-11 18-17 35-18"/>
                <g transform="rotate(-8 267 266)">
                  <rect x="232" y="232" width="64" height="66" rx="10" fill="var(--art-lime)"/>
                  <path className={styles.check} pathLength="1" fill="none" stroke="var(--art-ink)" strokeWidth="3.4" d="m248 265 9 9 21-22"/>
                </g>
                <g transform="rotate(7 335 282)">
                  <rect x="308" y="254" width="55" height="63" rx="9" fill="var(--art-milk)"/>
                  <path fill="none" stroke="var(--art-indigo)" strokeWidth="2.5" d="M321 273h28m-28 9h22m-22 9h12"/>
                </g>
                <path fill="none" stroke="var(--art-line)" strokeWidth="2.8" d="M234 335h96"/>
                <path fill="var(--art-lilac)" d="M66 400h55v29H66z"/>
                <path fill="var(--art-violet)" d="M66 396h55v7H66z"/>
                <path fill="var(--art-lime)" d="m74 396 8-30 12 18 16-31 2 43Z"/>

                {/* Seated laptop user: narrow side profile, compact bun and one hanging leg. */}
                <g>
                  <path fill="#172136" d="M221 128c8-3 25-3 39-3 13 0 22 5 23 15 1 8-3 17-7 29l-8 24-7-1 3-27 3-19-27 2c-13 1-22-5-22-13 0-3 1-5 3-7Z"/>
                  <path fill="#28344f" d="M279 137c-3 5-8 10-15 13l3-4-25 2c-8 0-12-2-16-5 15 1 33-1 53-6Z"/>
                  <path fill="#f2d7c8" d="m261 191 7 1-1 5-7-1Z"/>
                  <path fill="#172136" d="m260 195 7 1c0 2 0 3 2 4l5 4c1 1 0 3-2 2l-11-4c-2-1-3-2-2-4Z"/>

                  <path fill="#f2d7c8" d="M232 78c0-3 1-6 4-7l8 3-1 12 3 7-13 2-3-7Z"/>
                  <path fill="var(--art-milk)" d="M233 85c6-1 11 1 15 7 6 8 7 17 9 25l5 11c-14 0-28 2-42 8-3-8-1-18 1-28s5-19 12-23Z"/>
                  <path fill="#d3c7e7" d="M230 102c3 12 13 23 23 26l-7 1c-10-5-18-14-18-22Z"/>
                  <path fill="#f2d7c8" d="M225 66c3-7 10-10 17-8 6 2 8 7 8 12l2 4-2 2-1 4c-1 3-5 4-9 3-6-1-13-7-15-17Z"/>
                  <path fill="#172136" d="M229 65c-6 2-10 0-11-4-2-5 2-8 7-8 4 0 7 2 9 5Z"/>
                  <path fill="#172136" d="M225 73c-3-4-4-9-1-14 4-6 12-9 19-6 7 2 10 7 8 12-5 3-9 2-13-1-2 5-5 9-10 13Z"/>

                  <path fill="#f2d7c8" d="M245 110c3 4 5 8 9 12l14 5 6-1c2 0 3 1 3 3-1 2-5 4-9 3l-18-5c-6-2-10-8-14-13Z"/>
                  <path fill="var(--art-milk)" d="M239 92c5-1 7 4 9 9l4 12-10 4-7-10c-4-7-3-13 4-15Z"/>
                  <path fill="none" stroke="#d3c7e7" strokeWidth="1.6" d="M234 102c2 5 4 9 8 13"/>
                  <path fill="#28344f" d="m277 130 13-22 16 1-13 22Z"/>
                  <path fill="var(--art-lilac)" d="m280 129 11-19 12 1-11 18Z"/>
                  <path fill="#172136" d="M271 130h23v2l-4 2h-19Z"/>
                </g>

                {/* A long, offset stride supports the weight of the card. */}
                <rect x="450" y="405" width="154" height="26" rx="8" fill="var(--art-lilac)"/>
                <path stroke="var(--art-violet)" strokeWidth="2" d="M458 429h138" opacity=".6"/>
                <g>
                  <path fill="#28344f" d="M533 324c5-1 14 0 18 4-4 12-3 20-1 26 5 13 16 27 29 39l-5 7c-18-10-37-24-44-41-4-10-4-22 3-35Z"/>
                  <path fill="#172136" d="M529 320c5 1 13 4 18 9-4 13-14 25-26 36l-45 37-6-5 39-43c6-7 11-17 16-29Z"/>
                  <path fill="#f2d7c8" d="m472 396 6 4-5 4-6-2Zm103 1 4-5 5 4-2 6Z"/>
                  <path fill="var(--art-milk)" d="m468 399 7 4-2 3h-14c-2 0-3-1-2-2l7-2Zm111-1 4-3c2 1 4 3 4 5l-1 6h-12c-2 0-3-2-1-3l5-2Z"/>
                  <path stroke="#d3c7e7" fill="none" strokeWidth="1.2" d="M458 405h14m103 0h10"/>

                  {/* Far arm crosses behind the front of the card, completing the upper reach. */}
                  <path fill="#f2d7c8" d="m519 244-8-6-1-5c0-2 3-3 4-1l2 4 7 4Z"/>
                  <path fill="var(--art-milk)" d="M556 275c-16-6-31-17-42-34l5-5c13 14 28 23 44 26l4 9Z"/>
                  <path fill="#d3c7e7" d="M560 269c-16-5-31-15-41-27 10 16 23 27 37 33Z"/>

                  <path fill="#f2d7c8" d="m559 253 10 2-1 14-11 3-3-7Z"/>
                  <path fill="var(--art-milk)" d="M556 265c8-3 16 1 20 8 4 10-1 22-6 31l-21 31c-8 1-18-2-26-10l9-19c4-17 9-32 24-41Z"/>
                  <path fill="#d3c7e7" d="M569 292c-5 18-12 30-20 43l-6-1c9-10 16-24 20-39Z"/>
                  <path fill="#f2d7c8" d="M554 246c3-7 8-10 14-8 7 2 10 8 8 15-2 6-6 10-12 10-5 0-8-3-10-7l-2-3 2-2Z"/>
                  <path fill="#172136" d="M555 246c-1-4 0-8 3-11 4-5 11-4 16 0 5 3 6 9 3 14l-3 5-2-7c-6 0-10-3-13-6Z"/>
                </g>

                {/* The graphic being added to the workspace. */}
                <g transform="rotate(-9 459 273)">
                  <path fill="var(--art-ink)" d="M402 233h104c12 0 20 8 20 19v44c0 11-8 19-20 19h-55l-23 17 5-17h-31c-12 0-20-8-20-19v-44c0-11 8-19 20-19Z" opacity=".22"/>
                  <path fill="var(--art-violet)" d="M397 226h104c12 0 20 8 20 19v44c0 11-8 19-20 19h-55l-23 17 5-17h-31c-12 0-20-8-20-19v-44c0-11 8-19 20-19Z"/>
                  <g className={styles.dots} fill="var(--art-milk)">
                    <circle cx="418" cy="268" r="6" />
                    <circle cx="449" cy="268" r="6" />
                    <circle cx="480" cy="268" r="6" />
                  </g>
                </g>

                {/* Near arm curves around the lower edge; the grip sits in front of the card. */}
                <path fill="#f2d7c8" d="M490 301c-2-2-4-3-5-2-2 2 2 6 3 8l7 3 3-6Z"/>
                <path fill="var(--art-milk)" d="M555 272c6-1 10 5 9 10-3 14-11 23-25 30-13 6-31 3-46-3l3-8c14 4 28 5 38-1 7-4 11-11 13-20 1-4 4-7 8-8Z"/>
                <path fill="none" stroke="#d3c7e7" strokeWidth="1.6" d="M558 286c-3 10-11 17-21 21"/>
              </g>
        </svg>
    );
}
