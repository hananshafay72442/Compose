import { cardWidth } from './boardLayout.js';
import { kinds, pinTitle, whiteboardCardColor } from './boardOptions.js';
import { straightConnection } from './straightConnection.js';
import { placeWhiteboardLabels } from './whiteboardLabels.js';

const paper = { lavender: '#e5d7f5', yellow: '#ffefa7', mint: '#d5efd9', paper: '#f5f3ed' };
const margin = 36;
const inset = 16;
const feltTexture = new URL('./felt.png', import.meta.url).href;
const font = (size, weight = 400) => `${weight} ${size}px system-ui, sans-serif`;
const labelFont = font(12, 650);
const labelHeight = 24;
const whiteboardSurface = '#fafbfc';
const whiteboardArrow = '#52667b';

function linesFor(ctx, text, width) {
    return String(text).split(/\r?\n/).flatMap(paragraph => {
        const lines = [];
        let line = '';
        for (const word of paragraph.split(/\s+/)) {
            const next = line ? `${line} ${word}` : word;
            if (ctx.measureText(next).width <= width) {
                line = next;
                continue;
            }
            if (line) lines.push(line);
            line = '';
            for (const character of word) {
                if (ctx.measureText(line + character).width > width) {
                    lines.push(line);
                    line = '';
                }
                line += character;
            }
        }
        return [...lines, line];
    });
}

async function loadImage(url) {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.src = url;
    try {
        await image.decode();
        return image;
    } catch {
        return null;
    }
}

function loadAttachment(pin) {
    if (!pin.image) return null;
    const url = new URL(pin.url, window.location.href);
    return url.origin === window.location.origin ? loadImage(url.href) : null;
}

function measureCard(ctx, pin, position, image, whiteboard) {
    let height = inset;
    const rows = [];
    function add(text, size = 13, weight = 400, color = '#282538') {
        if (!text) return;
        const face = font(size, weight);
        ctx.font = face;
        const lines = linesFor(ctx, text, cardWidth - 2 * inset);
        rows.push({ lines, y: height, face, lineHeight: size * 1.45, color });
        height += lines.length * size * 1.45 + 5;
    }
    add([pin.kind !== 'heading' && kinds[pin.kind], pin.group, pin.subheading].filter(Boolean).join(' / '), 10, 700, '#4d3f63');
    const imageY = height;
    const imageHeight = image ? Math.min(160, (cardWidth - 2 * inset) * image.height / image.width) : 0;
    if (imageHeight) height += imageHeight + 8;
    add(pinTitle(pin), 19, 700);
    if (pin.unavailable) add('The original room item is no longer available.');
    if (pin.date) add(new Date(pin.date).toLocaleString());
    add(pin.detail);
    add(pin.body);
    for (const task of pin.tasks || []) add(`${task.checked ? '☑' : '☐'} ${task.text}`);
    if (pin.kind !== 'heading' && pin.creatorName) add(`Pinned by ${pin.creatorName}`, 11, 400, '#4d3f63');
    return { ...position, height: Math.max(pin.kind === 'heading' ? 0 : 156, height + inset),
        color: whiteboard ? whiteboardCardColor(pin.color) : (paper[pin.color] || paper.paper), rows, image, imageY, imageHeight };
}

function threadGeometry(thread, cards, whiteboard) {
    const [a, b] = thread.pinIds.map(id => cards.get(id));
    if (!a || !b) return null;
    if (whiteboard) {
        const connection = straightConnection(a, b);
        return connection && { ...connection, id: thread.id, label: thread.label };
    }
    const ax = a.x + cardWidth / 2;
    const bx = b.x + cardWidth / 2;
    const x = (ax + bx) / 2;
    const bend = Math.min(82, Math.hypot(ax - bx, a.y - b.y) * .18);
    const y = (a.y + b.y) / 2;
    return { ax, ay: a.y, bx, by: b.y, x, y, bend, label: thread.label };
}

function placeThreadLabels(ctx, strands, cards, bounds) {
    ctx.font = labelFont;
    const occupied = cards.map(card => ({
        x: card.x - 5, y: card.y - 11, width: cardWidth + 10, height: card.height + 16,
    }));
    const labels = [];
    let bottom = bounds.bottom;
    for (const strand of strands) {
        if (!strand.label) continue;
        const width = Math.ceil(ctx.measureText(strand.label).width) + 16;
        const x = Math.max(bounds.left, Math.min(bounds.right - width, strand.x - width / 2));
        const anchorY = strand.y + strand.bend / 2;
        const slot = { x, width, height: labelHeight };
        const offsets = [-30, 8, -58, 36, -86, 64, -114, 92];
        const y = offsets.map(offset => Math.max(bounds.top, Math.min(bounds.bottom - labelHeight, anchorY + offset)))
            .find(candidate => occupied.every(box => x >= box.x + box.width || x + width <= box.x
                || candidate >= box.y + box.height || candidate + labelHeight <= box.y));
        slot.y = y ?? bottom + 8;
        if (y === undefined) bottom = slot.y + labelHeight;
        occupied.push({ ...slot, y: slot.y - 3, height: labelHeight + 6 });
        labels.push({ ...slot, anchorX: strand.x, anchorY, text: strand.label });
    }
    return { labels, extraHeight: bottom - bounds.bottom };
}

function drawThread(ctx, { ax, ay, bx, by, x, y, bend }) {
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.quadraticCurveTo(x, y + bend, bx, by);
    ctx.strokeStyle = '#ef887b';
    ctx.lineWidth = 2.5;
    ctx.stroke();
}

function drawArrow(ctx, { strokes }) {
    ctx.beginPath();
    for (const [first, ...rest] of strokes) {
        ctx.moveTo(first.x, first.y);
        for (const point of rest) ctx.lineTo(point.x, point.y);
    }
    ctx.strokeStyle = whiteboardArrow;
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
}

function drawLabelLeader(ctx, label, whiteboard) {
    ctx.beginPath();
    ctx.moveTo(label.anchorX, label.anchorY);
    ctx.lineTo(label.x + label.width / 2, label.y + labelHeight / 2);
    ctx.strokeStyle = whiteboard ? whiteboardArrow : '#ef887b';
    ctx.lineWidth = 1;
    ctx.stroke();
}

function drawLabel(ctx, label, whiteboard) {
    ctx.beginPath();
    ctx.roundRect(label.x, label.y, label.width, labelHeight, 6);
    ctx.fillStyle = whiteboard ? '#f8faff' : '#3d2628';
    ctx.fill();
    if (whiteboard) {
        ctx.strokeStyle = '#cbd7e2';
        ctx.lineWidth = 1;
        ctx.stroke();
    }
    ctx.fillStyle = whiteboard ? '#304358' : '#fff2df';
    ctx.font = labelFont;
    ctx.fillText(label.text, label.x + 8, label.y + 4);
}

function drawFelt(ctx, width, height, texture) {
    // The live panel uses a farthest-corner ellipse and a repeating felt tile.
    const radiusX = Math.SQRT2 * width * .54;
    const radiusY = Math.SQRT2 * height;
    ctx.save();
    ctx.translate(width * .46, 0);
    ctx.scale(radiusX, radiusY);
    const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    gradient.addColorStop(0, '#294b39');
    gradient.addColorStop(.78, '#152f24');
    ctx.fillStyle = gradient;
    ctx.fillRect(-width * .46 / radiusX, 0, width / radiusX, height / radiusY);
    ctx.restore();
    const pattern = texture && ctx.createPattern(texture, 'repeat');
    if (pattern) {
        ctx.fillStyle = pattern;
        ctx.fillRect(0, 0, width, height);
    }
}

function drawWhiteboard(ctx, width, height) {
    ctx.fillStyle = whiteboardSurface;
    ctx.fillRect(0, 0, width, height);
    const tile = document.createElement('canvas');
    tile.width = tile.height = 24;
    const ink = tile.getContext('2d');
    if (!ink) return;
    ink.beginPath();
    ink.arc(12, 12, 1, 0, 2 * Math.PI);
    ink.fillStyle = '#cbd3dc';
    ink.fill();
    const grid = ctx.createPattern(tile, 'repeat');
    if (!grid) return;
    ctx.fillStyle = grid;
    ctx.fillRect(0, 0, width, height);
}

function drawCard(ctx, card, whiteboard) {
    const { x, y, height, color, rows, image, imageY, imageHeight } = card;
    if (whiteboard) {
        ctx.beginPath();
        ctx.roundRect(x, y, cardWidth, height, 10);
        ctx.fillStyle = color;
        ctx.fill();
        ctx.strokeStyle = '#cbd3dc';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x + cardWidth / 2, y, 8, 0, 2 * Math.PI);
        ctx.fillStyle = whiteboardSurface;
        ctx.fill();
        ctx.strokeStyle = '#788a9d';
        ctx.stroke();
    } else {
        ctx.fillStyle = color;
        ctx.fillRect(x, y, cardWidth, height);
        ctx.fillStyle = '#a83e38';
        ctx.beginPath();
        ctx.arc(x + cardWidth / 2, y, 8, 0, 2 * Math.PI);
        ctx.fill();
    }
    if (image) {
        const width = Math.min(cardWidth - 2 * inset, image.width * imageHeight / image.height);
        ctx.drawImage(image, x + inset, y + imageY, width, imageHeight);
    }
    for (const row of rows) {
        ctx.fillStyle = row.color;
        ctx.font = row.face;
        row.lines.forEach((line, index) => ctx.fillText(line, x + inset, y + row.y + index * row.lineHeight));
    }
}

export async function saveBoardPng({ pins, positions, threads, heading, subheading, appearance }) {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('This browser could not create a PNG.');
    const whiteboard = appearance === 'whiteboard';
    const [texture, ...images] = await Promise.all([whiteboard ? null : loadImage(feltTexture), ...pins.map(loadAttachment)]);
    const cards = new Map(pins.map((pin, index) => [pin.id, measureCard(ctx, pin, positions.get(pin.id), images[index], whiteboard)]));
    const bounds = [...cards.values()];
    const strands = threads.map(thread => threadGeometry(thread, cards, whiteboard)).filter(Boolean);
    ctx.font = labelFont;
    const badges = whiteboard ? placeWhiteboardLabels(strands, bounds, ({ label }) => ({
        width: Math.ceil(ctx.measureText(label).width) + 16, height: labelHeight,
    })) : [];
    const items = [...bounds.map(card => ({ ...card, width: cardWidth })), ...badges];
    const left = Math.min(...items.map(item => item.x));
    const top = Math.min(...items.map(item => item.y));
    const width = Math.max(540, Math.max(...items.map(item => item.x + item.width)) - left + 2 * margin);
    const title = heading || 'Visual Board';
    ctx.font = font(28, 700);
    const titleLines = linesFor(ctx, title, width - 2 * margin);
    ctx.font = font(16);
    const subtitleLines = subheading ? linesFor(ctx, subheading, width - 2 * margin) : [];
    const header = 30 + titleLines.length * 38 + subtitleLines.length * 24;
    const bottom = Math.max(...items.map(item => item.y + item.height));
    const { labels, extraHeight } = whiteboard ? { labels: badges, extraHeight: 0 } : placeThreadLabels(ctx, strands, bounds, {
        left: left - margin + 8, right: left + width - margin - 8, top: top - margin, bottom: bottom + margin - 8,
    });
    const height = bottom - top + 2 * margin + header + extraHeight;
    const scale = Math.min(3, 8192 / Math.max(width, height), Math.sqrt(24_000_000 / (width * height)));
    canvas.width = Math.ceil(width * scale);
    canvas.height = Math.ceil(height * scale);
    ctx.scale(scale, scale);
    ctx.textBaseline = 'top';
    if (whiteboard) drawWhiteboard(ctx, width, height);
    else drawFelt(ctx, width, height, texture);
    ctx.fillStyle = whiteboard ? '#253449' : '#fffaf0';
    ctx.font = font(28, 700);
    titleLines.forEach((line, index) => ctx.fillText(line, margin, 24 + index * 38));
    ctx.font = font(16);
    subtitleLines.forEach((line, index) => ctx.fillText(line, margin, 24 + titleLines.length * 38 + index * 24));
    ctx.translate(margin - left, header + margin - top);
    const drawConnection = whiteboard ? drawArrow : drawThread;
    for (const strand of strands.filter(connection => !connection.foreground)) drawConnection(ctx, strand);
    for (const label of labels) {
        if (!whiteboard || label.lifted) drawLabelLeader(ctx, label, whiteboard);
    }
    for (const card of cards.values()) drawCard(ctx, card, whiteboard);
    for (const strand of strands.filter(connection => connection.foreground)) drawConnection(ctx, strand);
    for (const label of labels) drawLabel(ctx, label, whiteboard);

    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('The board could not be saved as a PNG.');
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const filename = (subheading || heading || '').replace(/[<>:"/\\|?*]/g, '-').trim().replace(/[. ]+$/, '');
    link.download = (filename || 'compose-visual-board') + '.png';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}
