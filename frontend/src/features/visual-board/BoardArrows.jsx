import { useCallback, useRef, useState } from 'react';
import { straightConnection } from './straightConnection';
import { placeWhiteboardLabels } from './whiteboardLabels';
import styles from './VisualBoard.module.css';

function path(strokes) {
    return strokes.map(([first, ...rest]) => `M ${first.x} ${first.y} ${rest.map(point => `L ${point.x} ${point.y}`).join(' ')}`).join(' ');
}

function Arrows({ connections, draft, foreground }) {
    if (!connections.length && !draft) return null;
    return <svg className={styles.arrowLayer} data-foreground={foreground || undefined} aria-hidden="true">
        {connections.map(({ id, strokes }) => <path key={id} data-connection-id={id} d={path(strokes)} />)}
        {draft && <path className={styles.draftArrow} d={path(draft.strokes)} />}
    </svg>;
}

function ArrowLabels({ connections, cards }) {
    const [sizes, setSizes] = useState(() => new Map());
    const observer = useRef(null);
    const observeLabel = useCallback(node => {
        function measure(nodes) {
            const updates = nodes.map(element => [Number(element.dataset.connectionLabel), {
                width: element.offsetWidth, height: element.offsetHeight,
            }]);
            setSizes(current => {
                if (updates.every(([id, size]) => size.width === current.get(id)?.width
                    && size.height === current.get(id)?.height)) return current;
                return new Map([...current, ...updates]);
            });
        }
        observer.current ??= new ResizeObserver(entries => measure(entries.map(entry => entry.target)));
        const current = observer.current;
        current.observe(node, { box: 'border-box' });
        measure([node]);
        return () => current.unobserve(node);
    }, []);
    const placed = placeWhiteboardLabels(connections, cards.values(), ({ id }) => sizes.get(id));
    const positions = new Map(placed.map(badge => [badge.id, badge]));
    return <>
        <svg className={styles.arrowLayer} aria-hidden="true">
            {placed.filter(badge => badge.lifted).map(({ id, anchorX, anchorY, y, height }) => <line key={id}
                className={styles.arrowLabelLeader} x1={anchorX} x2={anchorX} y1={anchorY} y2={y + height} />)}
        </svg>
        <div className={styles.arrowLabels} aria-hidden="true">
            {connections.filter(item => item.label).map(({ id, label }) => {
                const badge = positions.get(id);
                return <span key={id} ref={observeLabel} className={styles.arrowLabel} data-connection-label={id}
                    data-board-fit-label={badge ? '' : undefined}
                    style={badge ? { left: badge.x, top: badge.y } : { visibility: 'hidden' }}>{label}</span>;
            })}
        </div>
    </>;
}

export default function BoardArrows({ threads, positions, heights, firstPin, looseEnd }) {
    const cards = new Map(Array.from(positions, ([id, position]) => [id, { ...position, height: heights.get(id) }])
        .filter(([, card]) => card.height));
    const background = [];
    const foreground = [];
    const connections = [];
    for (const { id, label, pinIds: [a, b] } of threads) {
        if (!cards.has(a) || !cards.has(b)) continue;
        const arrow = straightConnection(cards.get(a), cards.get(b));
        if (!arrow) continue;
        const connection = { id, label, ...arrow };
        (arrow.foreground ? foreground : background).push(connection);
        connections.push(connection);
    }
    const draft = looseEnd && cards.has(firstPin) && straightConnection(cards.get(firstPin), looseEnd, true);
    return <>
        <Arrows connections={background} draft={draft} />
        <Arrows connections={foreground} foreground />
        {connections.some(connection => connection.label) && <ArrowLabels connections={connections} cards={cards} />}
    </>;
}
