import { cardWidth } from './boardLayout.js';

const bottom = box => box.y + box.height;

export function placeWhiteboardLabels(connections, cards, measure) {
    const occupied = Array.from(cards, card => ({
        x: card.x - 6, y: card.y - 14, width: cardWidth + 12, height: card.height + 20,
    })).sort((a, b) => bottom(b) - bottom(a));
    const placed = [];
    for (const connection of connections) {
        const { id, label, midpoint } = connection;
        if (!label) continue;
        const size = measure(connection);
        if (!size) continue;
        const { width, height } = size;
        const x = Math.round(midpoint.x - width / 2);
        const preferredY = Math.floor(midpoint.y - height - 8);
        let y = preferredY;
        // Walk up past cards and earlier badges until the whole label fits.
        for (const box of occupied) {
            if (x < box.x + box.width && x + width > box.x && y < bottom(box) && y + height > box.y) {
                y = box.y - height;
            }
        }
        const badge = { x, y, width, height };
        const clearance = { x: x - 4, y: y - 4, width: width + 8, height: height + 8 };
        const next = occupied.findIndex(box => bottom(box) < bottom(clearance));
        occupied.splice(next < 0 ? occupied.length : next, 0, clearance);
        placed.push({ id, text: label, anchorX: midpoint.x, anchorY: midpoint.y, lifted: y < preferredY, ...badge });
    }
    return placed;
}
