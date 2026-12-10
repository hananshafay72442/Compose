import { cardWidth } from './boardLayout.js';

function center(card) {
    return { x: card.x + cardWidth / 2, y: card.y + card.height / 2 };
}

function clearance(card, dx, dy) {
    const side = cardWidth / 2 / Math.abs(dx);
    const topOrBottom = card.height / 2 / Math.abs(dy);
    // Leave room for the pin handle when the line meets the top edge near its center.
    const nearHandle = dy < 0 && topOrBottom < side && Math.abs(dx * topOrBottom) < 12;
    return Math.min(side, topOrBottom) + (nearHandle ? 13 : 4);
}

function arrowBetween(start, end, draft, insetStart, insetEnd) {
    const distance = Math.hypot(end.x - start.x, end.y - start.y);
    if (!distance) return null;

    const dx = (end.x - start.x) / distance;
    const dy = (end.y - start.y) / distance;
    const from = insetStart(dx, dy);
    const to = distance - insetEnd(-dx, -dy);
    if (to - from < 3) return null;

    const point = (along, across = 0) => ({
        x: start.x + dx * along - dy * across,
        y: start.y + dy * along + dx * across,
    });
    const length = Math.min(9, (to - from) / 3);
    const wing = length * .52;
    const strokes = [
        [point(from), point(to)],
        [point(to - length, wing), point(to), point(to - length, -wing)],
    ];
    // Shared threads have no direction, so saved connections get a head at each end.
    if (!draft) strokes.push([point(from + length, wing), point(from), point(from + length, -wing)]);
    return { strokes, midpoint: point((from + to) / 2) };
}

export function straightConnection(source, target, draft = false) {
    const start = center(source);
    const arrow = arrowBetween(start, draft ? target : center(target), draft,
        (dx, dy) => clearance(source, dx, dy), (dx, dy) => draft ? 0 : clearance(target, dx, dy));
    if (arrow || draft) return arrow;

    // Overlapping cards can still connect at their visible handles.
    const overlap = arrowBetween({ x: start.x, y: source.y }, { x: target.x + cardWidth / 2, y: target.y },
        false, () => 11, () => 11);
    return overlap && { ...overlap, foreground: true };
}
