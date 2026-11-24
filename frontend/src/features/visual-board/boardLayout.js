export const cardWidth = 272;
const rowHeight = 440;
const columnWidth = cardWidth + 48;
const edge = 100_000;

export function clampPosition(x, y) {
    return {
        x: Math.max(-edge, Math.min(edge, Math.round(x))),
        y: Math.max(-edge, Math.min(edge, Math.round(y))),
    };
}

export function pinPosition(pin) {
    if (Number.isInteger(pin.x) && Number.isInteger(pin.y)) {
        return { x: pin.x, y: pin.y };
    }
    // Old pins keep their saved lane and order until someone moves them.
    const column = { ideas: 0, progress: 1, updates: 2 }[pin.lane] ?? 0;
    return { x: 32 + column * columnWidth, y: 32 + (pin.position ?? 0) * rowHeight };
}

export function nextPinPosition(element, pins, view) {
    const start = clampPosition(
        (element.clientWidth / 2 - view.x) / view.zoom - cardWidth / 2,
        (element.clientHeight / 2 - view.y) / view.zoom - 80,
    );
    const rendered = new Map(Array.from(element.querySelectorAll('[data-pin-id]'), node => [Number(node.dataset.pinId), node]));
    const occupied = pins.map(pin => {
        const node = rendered.get(pin.id);
        const position = pinPosition(pin);
        return { ...position, width: node?.offsetWidth || cardWidth, height: node?.offsetHeight || rowHeight };
    });
    const direction = start.y + (pins.length + 1) * rowHeight > edge ? -1 : 1;
    const sideways = start.x + columnWidth > edge ? -1 : 1;
    for (let index = 0; index <= pins.length; index += 1) {
        const y = start.y + direction * index * rowHeight;
        for (const x of [start.x, start.x + sideways * columnWidth]) {
            const overlaps = occupied.some(pin =>
                x < pin.x + pin.width + 16 && x + cardWidth + 16 > pin.x
                && y < pin.y + pin.height + 16 && y + rowHeight > pin.y);
            if (!overlaps) return clampPosition(x, y);
        }
    }
    return start;
}
