import { straightConnection } from './straightConnection';
import styles from './VisualBoard.module.css';

function path(strokes) {
    return strokes.map(([first, ...rest]) => `M ${first.x} ${first.y} ${rest.map(point => `L ${point.x} ${point.y}`).join(' ')}`).join(' ');
}

function Arrows({ connections, draft, foreground }) {
    if (!connections.length && !draft) return null;
    return <svg className={styles.arrowLayer} data-foreground={foreground || undefined} aria-hidden="true">
        {connections.map(({ id, strokes }) => <path key={id} data-connection-id={id} d={path(strokes)} />)}
        {draft && <path className={styles.draftArrow} d={path(draft.strokes)} />}
        {connections.filter(item => item.label).map(({ id, label, midpoint }) => <text key={id}
            className={styles.arrowLabel} x={midpoint.x} y={midpoint.y - 7} textAnchor="middle">{label}</text>)}
    </svg>;
}

export default function BoardArrows({ threads, positions, heights, firstPin, looseEnd }) {
    const cards = new Map(Array.from(positions, ([id, position]) => [id, { ...position, height: heights.get(id) }])
        .filter(([, card]) => card.height));
    const background = [];
    const foreground = [];
    for (const { id, label, pinIds: [a, b] } of threads) {
        if (!cards.has(a) || !cards.has(b)) continue;
        const arrow = straightConnection(cards.get(a), cards.get(b));
        if (arrow) (arrow.foreground ? foreground : background).push({ id, label, ...arrow });
    }
    const draft = looseEnd && cards.has(firstPin) && straightConnection(cards.get(firstPin), looseEnd, true);
    return <>
        <Arrows connections={background} draft={draft} />
        <Arrows connections={foreground} foreground />
    </>;
}
