import { useId } from 'react';
import styles from './ComposeAvatar.module.css';

/**
 * Front-facing vector interpretation of the Compose robot.
 * size: CSS width in pixels (number) or any CSS length (string).
 * label: set to an empty string when the avatar is purely decorative.
 * showPassword: true closes his eyes; false looks toward the form.
 * Leave it null for the normal idle animation.
 * companionMotion: adds a greeting using the articulated arm joints.
 */
export default function ComposeAvatar({
  size = 240,
  animated = true,
  showPassword = null,
  showShadow = true,
  companionMotion = false,
  label = 'Compose robot',
  className = '',
  style,
}) {
  const id = useId();
  const titleId = `${id}-title`;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="32 28 296 600"
      fill="none"
      width="296"
      height="600"
      className={`${styles.avatar} ${className}`}
      style={{ '--avatar-size': typeof size === 'number' ? `${size}px` : size, ...style }}
      data-animated={animated ? 'true' : 'false'}
      data-companion-motion={companionMotion || undefined}
      data-password-visible={showPassword === null ? undefined : showPassword}
      role={label ? 'img' : undefined}
      aria-labelledby={label ? titleId : undefined}
      aria-hidden={label ? undefined : true}
      focusable="false"
    >
      {label && <title id={titleId}>{label}</title>}
      <defs>
        <linearGradient id={`${id}-white`} x1="0" y1="0" x2="1" y2="1"><stop stopColor="var(--avatar-shell, #fff)"/><stop offset=".65" stopColor="var(--avatar-shell, #fff)"/><stop offset="1" stopColor="var(--avatar-shell-shade, #e6e7ed)"/></linearGradient>
        <linearGradient id={`${id}-armor`} x1="0" y1="0" x2="1" y2="1"><stop stopColor="var(--avatar-violet-light, var(--avatar-armor-light, #594765))"/><stop offset=".6" stopColor="var(--avatar-violet, var(--avatar-armor, #443454))"/><stop offset="1" stopColor="var(--avatar-violet-dark, var(--avatar-armor-shadow, #35283f))"/></linearGradient>
        <linearGradient id={`${id}-joint`} x1="0" y1="0" x2="1" y2="0"><stop stopColor="#373841"/><stop offset="1" stopColor="#22232a"/></linearGradient>
        <clipPath id={`${id}-visor`}>
          <path d="M127 63H233L243 73V94L229 106H131L117 94V73Z" />
        </clipPath>
      </defs>
      {/* Grounding shadow can be hidden independently. */}
      {showShadow && <ellipse className={styles.shadow} cx="180" cy="606" rx="102" ry="7" fill="var(--brand-spine, #25262d)" opacity=".14"/>}
      <g className={styles.body} stroke="var(--avatar-ink, #25262d)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round">
        {/* Neck and flexible waist. */}
        <path d="M158 109H202V148Q180 158 158 148Z" fill={`url(#${id}-joint)`}/>
        <path d="M153 133Q180 142 207 133V147Q180 159 153 147Z" fill="#fff"/>
        <path d="M132 247H228L225 301Q180 319 135 301Z" fill={`url(#${id}-joint)`}/>
        <path d="M133 264Q180 274 227 264M135 285Q180 295 225 285" stroke="#17181e"/>
        <path d="M138 268Q180 278 222 268M140 289Q180 298 220 289" stroke="#53535d" strokeWidth="1"/>
        {/* Legs: independent shells, knee pivots and planted feet. */}
        <g className={styles.legs}>
          <path d="M122 324L171 334L170 421L153 441L113 424Z" fill={`url(#${id}-joint)`}/>
          <path d="M189 334L238 324L247 424L207 441L190 421Z" fill={`url(#${id}-joint)`}/>
          <path d="M121 328Q141 329 171 343L164 410L153 426L112 415Z" fill={`url(#${id}-armor)`}/>
          <path d="M189 343Q217 329 239 328L248 415L207 426L196 410Z" fill={`url(#${id}-armor)`}/>
          <path d="M132 339L123 408M228 339L237 408" stroke="#f6f4f9" strokeWidth="2.5"/>
          <path d="M157 349L150 405M203 349L210 405" stroke="var(--avatar-violet-dark, var(--avatar-armor-shadow, #35283f))"/>
          <ellipse cx="138" cy="435" rx="20" ry="22" fill="#292a32"/>
          <ellipse cx="222" cy="435" rx="20" ry="22" fill="#292a32"/>
          <path d="M122 414L146 414L155 423L153 442L146 450H124L117 441L117 424Z" fill={`url(#${id}-white)`}/>
          <path d="M214 414H238L243 424V441L236 450H214L207 442L205 423Z" fill={`url(#${id}-white)`}/>
          <path d="M116 448L156 453L157 528L150 551L105 551L107 524Z" fill={`url(#${id}-armor)`}/>
          <path d="M204 453L244 448L253 524L255 551H210L203 528Z" fill={`url(#${id}-armor)`}/>
          <path d="M119 462L114 531L108 545M241 462L246 531L252 545" stroke="var(--avatar-detail, #a095aa)" strokeWidth="1.4"/>
          <path d="M145 460L145 532L139 549M215 460L215 532L221 549" stroke="var(--avatar-violet-dark, var(--avatar-armor-shadow, #35283f))"/>
          <path d="M115 544H148V569H111Z" fill="#292a32"/>
          <path d="M212 544H245L249 569H212Z" fill="#292a32"/>
          <path d="M110 558Q127 551 145 559L157 575L169 584V600H87V584L97 570Z" fill={`url(#${id}-white)`}/>
          <path d="M215 559Q233 551 250 558L263 570L273 584V600H191V584L203 575Z" fill={`url(#${id}-white)`}/>
          <path d="M105 573L116 568L144 579L151 591H137L132 582Z" fill={`url(#${id}-armor)`} stroke="none"/>
          <path d="M244 568L255 573L228 582L223 591H209L216 579Z" fill={`url(#${id}-armor)`} stroke="none"/>
          <path d="M88 590Q127 595 169 590V604H87Z" fill="#292a32"/>
          <path d="M191 590Q233 595 272 590L273 604H191Z" fill="#292a32"/>
          <path d="M99 598H157M203 598H261" stroke="#54545e" strokeWidth="1"/>
        </g>
        {/* Fixed shoulder sockets overlap the torso and stay centered on the arm pivots. */}
        <circle cx="109" cy="167" r="16" fill={`url(#${id}-joint)`}/>
        <circle cx="251" cy="167" r="16" fill={`url(#${id}-joint)`}/>
        {/* Shoulder, elbow and wrist groups carry all the parts attached to each joint. */}
        <g className={styles.rightArm}>
          <path d="M101 163L118 171L105 223L101 251L69 245L81 194Z" fill={`url(#${id}-joint)`}/>
          <path d="M83 207L77 236M93 209L86 240" stroke="#51515b" strokeWidth="3"/>
          <circle cx="82" cy="255" r="20" fill="#292a32"/>
          <g className={styles.rightForearm}>
            <path d="M68 268Q80 263 96 275L98 317L89 342L53 335L55 298Z" fill={`url(#${id}-white)`}/>
            <path d="M66 292L60 305M74 290L67 306" stroke="#292a32" strokeWidth="3"/>
            <circle cx="70" cy="349" r="12" fill="#292a32"/>
            <path d="M54 329L91 334L89 344L52 339Z" fill={`url(#${id}-armor)`}/>
            <g className={styles.rightHand}>
              <g fill="#393a43">
                <path d="M55 373L60 375L62 393L68 401L64 405L56 395Z"/>
                <path d="M64 376L70 376L73 396L80 404L76 409L67 400Z"/>
                <path d="M73 377L79 375L84 393L91 399L87 405L78 398Z"/>
                <path d="M81 371L87 368L94 385L99 390L96 396L87 390Z"/>
                <path d="M86 355L96 358L102 370L98 377L93 373L91 366L85 365Z"/>
              </g>
              <path d="M57 351L81 350L89 360L85 378L59 381L51 370Z" fill={`url(#${id}-white)`}/>
              <path d="M59 358H69V370H59Z" fill={`url(#${id}-armor)`} strokeWidth="1.5"/>
              <path d="M58 389L63 387M69 392L74 390M80 390L85 387M89 382L94 380" stroke="#b9bac3" strokeWidth="1.5"/>
            </g>
          </g>
          <path d="M70 241L85 239L95 248L93 262L81 271L69 263Z" fill={`url(#${id}-white)`}/>
          <path d="M112 149Q78 142 66 177L62 197L105 211L121 183Z" fill={`url(#${id}-armor)`}/>
          <path d="M65 190Q88 193 109 202L104 209L64 197Z" fill={`url(#${id}-white)`} strokeWidth="1.2"/>
        </g>
        <g className={styles.leftArm}>
          <path d="M259 163L242 171L255 223L259 251L291 245L279 194Z" fill={`url(#${id}-joint)`}/>
          <path d="M277 207L283 236M267 209L274 240" stroke="#51515b" strokeWidth="3"/>
          <circle cx="278" cy="255" r="20" fill="#292a32"/>
          <g className={styles.leftForearm}>
            <path d="M264 275Q280 263 292 268L305 298L307 335L271 342L262 317Z" fill={`url(#${id}-white)`}/>
            <circle cx="290" cy="349" r="12" fill="#292a32"/>
            <path d="M269 334L306 329L308 339L271 344Z" fill={`url(#${id}-armor)`}/>
            <g fill="#393a43">
              <path d="M305 373L300 375L298 393L292 401L296 405L304 395Z"/>
              <path d="M296 376L290 376L287 396L280 404L284 409L293 400Z"/>
              <path d="M287 377L281 375L276 393L269 399L273 405L282 398Z"/>
              <path d="M279 371L273 368L266 385L261 390L264 396L273 390Z"/>
              <path d="M274 355L264 358L258 370L262 377L267 373L269 366L275 365Z"/>
            </g>
            <path d="M279 350L303 351L309 370L301 381L275 378L271 360Z" fill={`url(#${id}-white)`}/>
            <path d="M302 389L297 387M291 392L286 390M280 390L275 387M271 382L266 380" stroke="#b9bac3" strokeWidth="1.5"/>
          </g>
          <path d="M275 239L290 241L291 263L279 271L267 262L265 248Z" fill={`url(#${id}-white)`}/>
          <path d="M248 149Q282 142 294 177L298 197L255 211L239 183Z" fill={`url(#${id}-armor)`}/>
          <path d="M295 190Q272 193 251 202L256 209L296 197Z" fill={`url(#${id}-white)`} strokeWidth="1.2"/>
        </g>
        {/* The torso covers the inner edge of both shoulder sockets. */}
        <path d="M115 147L151 141Q180 155 209 141L245 147L239 215L223 259Q180 270 137 259L121 215Z" fill={`url(#${id}-white)`}/>
        <path d="M122 156L129 211L142 250M237 156L230 211" stroke="var(--avatar-shell-edge, #d5d6de)" strokeWidth="2"/>
        <path d="M209 142L240 147Q226 194 197 217L141 258L128 235L177 196Q200 175 209 142Z" fill={`url(#${id}-armor)`}/>
        <path d="M215 151Q204 181 184 200L138 238" stroke="var(--avatar-detail, #6c5a78)" strokeWidth="1.2"/>
        <rect x="190" y="211" width="27" height="27" rx="3" fill={`url(#${id}-white)`}/>
        <path d="M135 302Q180 313 225 302L235 328L211 346H149L125 328Z" fill={`url(#${id}-armor)`}/>
        <path d="M138 310Q180 321 222 310M148 337H210" stroke="var(--avatar-detail, #71627c)" strokeWidth="1.2"/>
        {/* Head: a flat-topped shell with matching temples, visor and eyes. */}
        <g className={styles.head}>
          <path d="M111 39H249L267 57V105L249 123H111L93 105V57Z" fill={`url(#${id}-white)`}/>
          <path d="M111 39L123 51H237L249 39M123 51L109 65M237 51L251 65" stroke="var(--avatar-shell-edge, #c7c8d1)" strokeWidth="1.3"/>
          <path d="M95 61L111 57V108L95 102Z" fill={`url(#${id}-armor)`}/>
          <path d="M249 57L265 61V102L249 108Z" fill={`url(#${id}-armor)`}/>
          <path d="M124 58H236L249 70V98L233 113H127L111 98V70Z" fill="var(--avatar-shell-edge, #d6d7df)" strokeWidth="1"/>
          <path d="M127 63H233L243 73V94L229 106H131L117 94V73Z" fill="#25262d"/>
          <path d="M128 66H232L239 73" stroke="#50515c" strokeWidth="1.5"/>
          <g className={styles.eyes} fill="#fff" stroke="none">
            <path d="M134 79H163L166 82V86L163 89H134L131 86V82Z"/>
            <path d="M197 79H226L229 82V86L226 89H197L194 86V82Z"/>
          </g>
          {/* The shutters close when the password is visible. */}
          <g clipPath={`url(#${id}-visor)`} aria-hidden="true">
            <path className={styles.upperLid} d="M115 61H245V84H115Z" fill="var(--avatar-visor-upper, #36333f)" stroke="var(--avatar-lid-line, #61556f)" strokeWidth="1" />
            <path className={styles.lowerLid} d="M115 84H245V108H115Z" fill="var(--avatar-visor-lower, #2c2935)" stroke="var(--avatar-lid-line, #61556f)" strokeWidth="1" />
            <path className={styles.closedEyes} d="M137 84H161M199 84H223" stroke="var(--avatar-closed-eye, #b5a4c9)" strokeWidth="2" />
          </g>
          <g stroke="#fff" strokeWidth="2" fill="none">
            <path d="M105 72C97 69 96 92 102 94M101 94C109 97 110 74 104 72"/>
            <path d="M257 72C249 69 248 92 254 94M253 94C261 97 262 74 256 72"/>
            <path d="M99 79L103 81M105 87L109 89M251 79L255 81M257 87L261 89"/>
          </g>
          <path d="M128 110V116M232 110V116M166 113V122M194 113V122" stroke="#555661" strokeWidth="1.4"/>
        </g>
      </g>
    </svg>
  );
}

