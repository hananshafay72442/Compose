import styles from './WorkTrailScene.module.css';

function Board() {
    return <>
        <rect className={styles.depth} x="19" y="23" width="111" height="73" rx="10" />
        <rect className={styles.shell} x="15" y="17" width="111" height="73" rx="10" />
        <path className={styles.rule} d="M15 32h111" />
        <path className={styles.ink} d="M25 25h1m7 0h1m7 0h1" strokeWidth="2.8" />
        <path className={styles.boardLink} d="M55 66c19 20 22-12 35-12" pathLength="1" />
        <g transform="rotate(-10 43 58)">
            <rect className={styles.soft} x="28" y="43" width="31" height="29" rx="3" />
            <path className={styles.rule} d="M34 52h17m-17 6h13m-13 6h16" />
        </g>
        <g className={styles.boardNote}>
            <g transform="rotate(9 96 53)">
                <rect className={styles.yellow} x="79" y="37" width="34" height="32" rx="3" />
                <path className={styles.warmRule} d="M86 47h19m-19 6h15m-15 6h16" />
            </g>
        </g>
        <g className={styles.boardPin}>
            <path className={styles.mark} d="M91 39v6" />
            <circle className={styles.accent} cx="91" cy="38" r="4" />
        </g>
    </>;
}

function Library() {
    return <>
        <path className={styles.depth} d="M22 87h105l-2 9H27Z" />
        <path className={styles.soft} d="M20 39a7 7 0 0 1 7-7h29l12 10h44a7 7 0 0 1 7 7v34H20Z" />
        <g className={styles.libraryBack}>
            <g transform="rotate(-12 57 55)">
                <rect className={styles.mint} x="37" y="26" width="39" height="53" rx="4" />
                <path className={styles.mintRule} d="M44 36h24m-24 8h18m-18 7h21" />
            </g>
        </g>
        <g className={styles.libraryFront}>
            <g transform="rotate(11 83 49)">
                <rect className={styles.shell} x="63" y="17" width="39" height="57" rx="4" />
                <path className={styles.rule} d="M71 28h23m-23 8h19m-19 8h23" />
                <path className={styles.mark} d="M71 55h12" />
            </g>
        </g>
        <path className={styles.folderFlap} d="M26 58h91a6 6 0 0 1 6 7l-5 20a8 8 0 0 1-8 6H30a8 8 0 0 1-8-6l-3-20a6 6 0 0 1 7-7Z" />
        <path className={styles.rule} d="M31 70h23" />
    </>;
}

function Video() {
    return <>
        <rect className={styles.depth} x="15" y="24" width="117" height="73" rx="10" />
        <rect className={styles.shell} x="11" y="18" width="117" height="73" rx="10" />
        <rect className={styles.screen} x="19" y="26" width="101" height="43" rx="5" />
        <path className={styles.screenArt} d="m23 64 24-21 14 12 19-18 36 27Z" />
        <path className={styles.videoBeat} d="m23 64 23-15 20 6 22-15 28 24Z" />
        <g className={styles.play}>
            <circle className={styles.white} cx="67" cy="47" r="10" />
            <path className={styles.accent} d="m65 42 7 5-7 5Z" />
        </g>
        <path className={styles.rule} d="M23 79h93" />
        <path className={styles.seek} d="M23 79h72" pathLength="1" />
        <circle className={styles.videoDot} cx="95" cy="79" r="3.5" />
        <g className={styles.reviewNote}>
            <path className={styles.yellow} d="M100 14h29a4 4 0 0 1 4 4v11a4 4 0 0 1-4 4h-20l-6 5v-5h-3a4 4 0 0 1-4-4V18a4 4 0 0 1 4-4Z" />
            <path className={styles.warmRule} d="M104 22h21m-21 5h14" />
        </g>
    </>;
}

function Chat() {
    return <>
        <g className={styles.chatFirst}>
            <circle className={styles.soft} cx="22" cy="35" r="9" />
            <path className={styles.shell} d="M39 20h74a7 7 0 0 1 7 7v17a7 7 0 0 1-7 7H46l-9 6v-8a7 7 0 0 1-5-6V27a7 7 0 0 1 7-7Z" />
            <path className={styles.rule} d="M44 32h62m-62 8h42" />
        </g>
        <g className={styles.typing}>
            <rect className={styles.shell} x="72" y="68" width="43" height="22" rx="9" />
            <path className={styles.mark} d="M83 79h1m9 0h1m9 0h1" strokeWidth="3.6" />
        </g>
        <g className={styles.chatReply}>
            <circle className={styles.yellow} cx="125" cy="77" r="9" />
            <path className={styles.mint} d="M29 61h78a7 7 0 0 1 7 7v17a7 7 0 0 1-7 7h-4v7l-10-7H29a7 7 0 0 1-7-7V68a7 7 0 0 1 7-7Z" />
            <path className={styles.mintRule} d="M34 73h67m-67 8h48" />
        </g>
    </>;
}

function Handoff() {
    return <>
        <path className={styles.flightPath} d="M12 82c10-50 55-53 79-22s35 17 38-9" />
        <path className={styles.depth} d="M34 90h93l-5 10H42Z" />
        <path className={styles.soft} d="M31 70h91l-8 22H39Z" />
        <g className={styles.handoffSheet}>
            <g transform="rotate(-11 80 57)">
                <rect className={styles.shell} x="56" y="28" width="48" height="51" rx="4" />
                <path className={styles.rule} d="M64 39h31m-31 8h25m-25 8h19" />
                <path className={styles.mark} d="m85 64 4 4 8-8" />
            </g>
        </g>
        <path className={styles.shell} d="M31 77h33l7 8h14l7-8h30l-8 15H39Z" />
        <g className={styles.handoffSeal}>
            <circle className={styles.accent} cx="117" cy="37" r="13" />
            <path className={styles.whiteLine} d="m111 37 4 4 8-8" />
        </g>
    </>;
}

function Calendar() {
    return <>
        <rect className={styles.depth} x="25" y="28" width="98" height="72" rx="9" />
        <rect className={styles.shell} x="21" y="23" width="98" height="72" rx="9" />
        <path className={styles.soft} d="M21 40v-8a9 9 0 0 1 9-9h80a9 9 0 0 1 9 9v8Z" />
        <path className={styles.mark} d="M45 17v13m49-13v13" />
        <path className={styles.rule} d="M36 53h13m13 0h13m13 0h13M36 65h13m13 0h13m13 0h13M36 77h13m13 0h13m13 0h13" />
        <path className={styles.calendarPage} d="M23 43h94v36l-12 14H31a8 8 0 0 1-8-8Z" />
        <g className={styles.dueTick}>
            <rect className={styles.accent} x="83" y="64" width="26" height="22" rx="5" />
            <path className={styles.whiteLine} d="m90 75 4 4 8-8" />
        </g>
        <g className={styles.bell}>
            <circle className={styles.yellow} cx="119" cy="27" r="16" />
            <path className={styles.warmRule} d="M111 32h16l-2-4v-3a6 6 0 0 0-12 0v3Zm6 3h4m-2-17v1" />
        </g>
    </>;
}

const scenes = { board: Board, library: Library, video: Video, chat: Chat, handoff: Handoff, calendar: Calendar };

export default function WorkTrailScene({ type }) {
    const Drawing = scenes[type];
    return (
        <svg className={styles.scene} data-work-scene={type} viewBox="0 0 144 112" fill="none"
            aria-hidden="true" focusable="false">
            <ellipse className={styles.halo} cx="71" cy="56" rx="67" ry="47" transform="rotate(-13 71 56)" />
            <Drawing />
        </svg>
    );
}
