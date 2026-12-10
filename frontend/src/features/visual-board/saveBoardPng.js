import { cardWidth } from './boardLayout.js';
import { kinds, pinTitle } from './boardOptions.js';

const paper = { lavender: '#e5d7f5', yellow: '#ffefa7', mint: '#d5efd9', paper: '#f5f3ed' };
const margin = 36;
const inset = 16;
const font = (size, weight = 400) => `${weight} ${size}px system-ui, sans-serif`;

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

async function loadAttachment(pin) {
    if (!pin.image) return null;
    const url = new URL(pin.url, window.location.href);
    if (url.origin !== window.location.origin) return null;
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.src = url.href;
    try {
        await image.decode();
        return image;
    } catch {
        return null;
    }
}

function measureCard(ctx, pin, position, image) {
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
        color: paper[pin.color] || paper.paper, rows, image, imageY, imageHeight };
}

function drawThread(ctx, thread, cards) {
    const [a, b] = thread.pinIds.map(id => cards.get(id));
    if (!a || !b) return;
    const ax = a.x + cardWidth / 2;
    const bx = b.x + cardWidth / 2;
    const x = (ax + bx) / 2;
    const bend = Math.min(82, Math.hypot(ax - bx, a.y - b.y) * .18);
    const y = (a.y + b.y) / 2;
    ctx.beginPath();
    ctx.moveTo(ax, a.y);
    ctx.quadraticCurveTo(x, y + bend, bx, b.y);
    ctx.strokeStyle = '#ef887b';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    if (thread.label) {
        ctx.font = font(11, 650);
        ctx.fillStyle = '#fffaf0';
        ctx.textAlign = 'center';
        ctx.fillText(thread.label, x, y + bend / 2 + 4);
        ctx.textAlign = 'left';
    }
}

function drawCard(ctx, card) {
    const { x, y, height, color, rows, image, imageY, imageHeight } = card;
    ctx.fillStyle = color;
    ctx.fillRect(x, y, cardWidth, height);
    ctx.fillStyle = '#a83e38';
    ctx.beginPath();
    ctx.arc(x + cardWidth / 2, y, 8, 0, 2 * Math.PI);
    ctx.fill();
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

export async function saveBoardPng({ pins, positions, threads, heading, subheading }) {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('This browser could not create a PNG.');
    const images = await Promise.all(pins.map(loadAttachment));
    const cards = new Map(pins.map((pin, index) => [pin.id, measureCard(ctx, pin, positions.get(pin.id), images[index])]));
    const bounds = [...cards.values()];
    const left = Math.min(...bounds.map(card => card.x));
    const top = Math.min(...bounds.map(card => card.y));
    const width = Math.max(540, Math.max(...bounds.map(card => card.x + cardWidth)) - left + 2 * margin);
    const title = heading || 'Visual Board';
    ctx.font = font(28, 700);
    const titleLines = linesFor(ctx, title, width - 2 * margin);
    ctx.font = font(16);
    const subtitleLines = subheading ? linesFor(ctx, subheading, width - 2 * margin) : [];
    const header = 30 + titleLines.length * 38 + subtitleLines.length * 24;
    const height = Math.max(...bounds.map(card => card.y + card.height)) - top + 2 * margin + header;
    const scale = Math.min(3, 8192 / Math.max(width, height), Math.sqrt(24_000_000 / (width * height)));
    canvas.width = Math.ceil(width * scale);
    canvas.height = Math.ceil(height * scale);
    ctx.scale(scale, scale);
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#18382a';
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#fffaf0';
    ctx.font = font(28, 700);
    titleLines.forEach((line, index) => ctx.fillText(line, margin, 24 + index * 38));
    ctx.font = font(16);
    subtitleLines.forEach((line, index) => ctx.fillText(line, margin, 24 + titleLines.length * 38 + index * 24));
    ctx.translate(margin - left, header + margin - top);
    for (const thread of threads) drawThread(ctx, thread, cards);
    for (const card of cards.values()) drawCard(ctx, card);

    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('The board could not be saved as a PNG.');
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'compose-visual-board.png';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}
