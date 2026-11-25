import { useId } from 'react';
import { cardWidth } from './boardLayout';
import styles from './VisualBoard.module.css';

const headCenter = position => ({ x: position.x + cardWidth / 2, y: position.y });
// The exposed shank angles down to the left beneath the head.
const shank = ({ x, y }) => ({ x: x - 3, y: y + 11 });
const knotCenter = ({ x, y }) => ({ x: x + 1.5, y: y + 1.4 });

function threadPath(from, to) {
    const distance = Math.hypot(to.x - from.x, to.y - from.y);
    const bend = Math.min(82, distance * .18);
    return `M ${from.x} ${from.y} Q ${(from.x + to.x) / 2} ${(from.y + to.y) / 2 + bend} ${to.x} ${to.y}`;
}

function cutAroundHeads(heads, looseEnd) {
    const points = looseEnd ? [...heads, looseEnd] : heads;
    const margin = 100;
    const left = Math.min(...points.map(point => point.x)) - margin;
    const right = Math.max(...points.map(point => point.x)) + margin;
    const top = Math.min(...points.map(point => point.y)) - margin;
    const bottom = Math.max(...points.map(point => point.y)) + margin;
    const r = 9;
    const holes = heads.map(({ x, y }) => (
        `M ${x - r} ${y} a ${r} ${r} 0 1 0 ${2 * r} 0 a ${r} ${r} 0 1 0 ${-2 * r} 0 Z`
    ));
    return `M ${left} ${top} V ${bottom} H ${right} V ${top} Z ${holes.join(' ')}`;
}

function Yarn({ d }) {
    return <>
        <path d={d} className={styles.threadShadow} />
        <path d={d} className={styles.threadEdge} />
        <path d={d} className={styles.threadYarn} />
        <path d={d} className={styles.threadHighlight} />
        <path d={d} className={styles.threadFibers} />
    </>;
}

function Knot({ at }) {
    return <g className={styles.threadKnot} transform={`translate(${at.x} ${at.y})`}>
        <Yarn d="M 1 1 Q -1.5 4.5 -5.4 6 M 2 1.6 C 4.8 1.5 5.3 5.1 6.5 5.3" />
        <Yarn d="M -4 -.5 C -6 -2.9 2.5 -4 4 -2 C 6 .6 -3.6 1.2 -4.2 -.7
            C -6 -3.2 3.8 -1.9 4.3 -.2 C 4.9 2.2 -4.6 2.3 -4.4 .3" />
        <Yarn d="M -1.3 1 C -.8 -1.3 4.2 -.7 3.3 1.8 C 2.6 3.7 -2.8 2.8 -1.3 1 L 2.7 2.7" />
    </g>;
}

export default function BoardThreads({ threads, positions, firstPin, looseEnd }) {
    const clipId = useId();
    const heads = new Map(Array.from(positions, ([id, pos]) => [id, headCenter(pos)]));
    const start = heads.get(firstPin);
    const draft = start && looseEnd && Math.hypot(looseEnd.x - start.x, looseEnd.y - start.y) > 18;
    const ties = new Map();
    const strands = [];
    for (const { id, label, pinIds: [a, b] } of threads) {
        if (!heads.has(a) || !heads.has(b)) continue;
        const from = shank(heads.get(a));
        const to = shank(heads.get(b));
        ties.set(a, from);
        ties.set(b, to);
        const distance = Math.hypot(to.x - from.x, to.y - from.y);
        strands.push({ id, label, x: (from.x + to.x) / 2 + 1.5,
            y: (from.y + to.y) / 2 + 1.4 + Math.min(82, distance * .18) / 2,
            path: threadPath(knotCenter(from), knotCenter(to)) });
    }
    if (!strands.length && !draft) return null;

    return <svg className={styles.threadLayer} aria-hidden="true">
        <defs>
            <clipPath id={clipId}>
                <path clipRule="evenodd" d={cutAroundHeads([...heads.values()], looseEnd)} />
            </clipPath>
        </defs>
        <g clipPath={`url(#${clipId})`}>
            {strands.map(({ id, path }) => <g key={id} data-thread-id={id}>
                <Yarn d={path} />
            </g>)}
            {draft && <g className={styles.draftThread}>
                <Yarn d={threadPath(knotCenter(shank(start)), looseEnd)} />
                {!ties.has(firstPin) && <Knot at={shank(start)} />}
            </g>}
            {[...ties].map(([id, at]) => <Knot key={id} at={at} />)}
        </g>
        {strands.filter(item => item.label).map(item => <text className={styles.threadLabel} key={item.id}
            x={item.x} y={item.y - 7} textAnchor="middle">{item.label}</text>)}
    </svg>;
}
