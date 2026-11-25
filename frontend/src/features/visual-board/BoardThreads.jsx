import { cardWidth } from './boardLayout';
import styles from './VisualBoard.module.css';

const anchor = position => ({ x: position.x + cardWidth / 2, y: position.y });

// Start the thread under the rim of the pushpin, following the curve's tangent.
function tuck(point, control) {
    const dx = control.x - point.x;
    const dy = control.y - point.y;
    const fraction = Math.min(.7, 8 / Math.hypot(dx, dy));
    return { x: point.x + dx * fraction, y: point.y + dy * fraction };
}

function threadPath(from, to, draft) {
    const distance = Math.hypot(to.x - from.x, to.y - from.y);
    if (distance < 18) return null;
    const control = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 + Math.min(82, distance * .18) };
    const a = tuck(from, control);
    const b = draft ? to : tuck(to, control);
    return `M ${a.x} ${a.y} Q ${control.x} ${control.y} ${b.x} ${b.y}`;
}

function Thread({ from, to, draft = false }) {
    const d = threadPath(from, to, draft);
    if (!d) return null;
    return <g className={draft ? styles.draftThread : undefined}>
        <path d={d} className={styles.threadShadow} />
        <path d={d} className={styles.threadEdge} />
        <path d={d} className={styles.threadYarn} />
        <path d={d} className={styles.threadHighlight} />
        <path d={d} className={styles.threadFibers} />
    </g>;
}

export default function BoardThreads({ threads, positions, firstPin, looseEnd }) {
    const start = positions.get(firstPin);
    return <svg className={styles.threadLayer} aria-hidden="true">
        {threads.map(({ id, pinIds: [a, b] }) => {
            const from = positions.get(a);
            const to = positions.get(b);
            return from && to && <Thread key={id} from={anchor(from)} to={anchor(to)} />;
        })}
        {start && looseEnd && <Thread from={anchor(start)} to={looseEnd} draft />}
    </svg>;
}
