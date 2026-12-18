// Each built-in fits a 100 x 100 tile. No network or board state here.
const colors = {
  green: '#168359', blue: '#3568cf', purple: '#7752ce', red: '#d64545',
  black: '#212333', orange: '#df751a', yellow: '#e7a017', brown: '#965531',
  pink: '#db4f91', teal: '#108881', gray: '#64748b', grey: '#64748b',
};
const counts = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 };
const aliases = { home: 'house', oval: 'ellipse', box: 'rectangle', boxes: 'rectangle' };
const objects = new Set(['tree', 'house', 'sun', 'cloud', 'star', 'heart', 'mountain',
  'circle', 'square', 'rectangle', 'triangle', 'ellipse', 'arrow', 'line', 'diamond']);

export function parseLocal(prompt) {
  const words = prompt.toLowerCase().match(/[\p{L}\d]+/gu) ?? [];
  // A family tree or a binary search tree isn't a plant.
  if (/\b(binary( search)?|family|decision|syntax|avl|search) trees?\b/.test(words.join(' '))) return [];
  // Layout requests use shapes as building blocks and need the AI to place them.
  if (words.some(word => ['website', 'webpage', 'wireframe', 'layout', 'navbar', 'flowchart', 'diagram'].includes(word))) return [];
  const items = [];
  let color, count = 1;
  let filled = false;
  for (const word of words) {
    if (Object.hasOwn(colors, word)) color = colors[word];
    if (word === 'filled' || word === 'solid') filled = true;
    if (Object.hasOwn(counts, word) || /^\d+$/.test(word)) count = Number(counts[word] ?? word);
    const singular = word.replace(/s$/, '');
    const name = aliases[word] ?? aliases[singular] ?? singular;
    if (!objects.has(name)) continue;
    if (count < 1 || count + items.length > 6) throw new Error('Draw up to six objects at a time.');
    for (let i = 0; i < count; i++) items.push({ name, color, filled });
    color = undefined;
    count = 1;
    filled = false;
  }
  return items;
}

function tile({ name, color, filled }, x, y) {
  const parts = [];
  const mark = (tool, ink, coords, fill) => {
    const points = [];
    for (let i = 0; i < coords.length; i += 2) points.push({ x: x + coords[i], y: y + coords[i + 1] });
    parts.push({ tool, color: ink, points, ...(fill ? { fill } : {}) });
  };
  const line = (ink, ...coords) => mark('line', ink, coords);
  const pen = (ink, ...coords) => mark('pen', ink, coords);
  const ink = color ?? colors.blue;
  switch (name) {
    case 'tree': {
      const leaves = color ?? colors.green;
      pen(colors.brown, 35,94, 45,90, 49,70, 49,42);
      pen(colors.brown, 65,94, 55,90, 52,70, 52,47);
      line(colors.brown, 49,61, 35,48);
      line(colors.brown, 52,54, 65,40);
      pen(leaves, 45,70, 28,77, 20,64, 4,60, 8,39, 18,33, 14,14, 36,16,
        48,-4, 67,8, 68,17, 91,13, 86,35, 100,49, 88,67, 74,64, 66,76, 55,70);
      pen(leaves, 27,35, 30,26, 39,27);
      pen(leaves, 68,54, 77,55, 78,46);
      break;
    }
    case 'house':
      mark('rectangle', ink, [16,43,84,94]);
      line(color ?? colors.red, 5,43, 50,6);
      line(color ?? colors.red, 50,6, 95,43);
      mark('rectangle', ink, [29,59,46,94]);
      mark('rectangle', ink, [58,58,74,74]);
      line(ink, 66,58,66,74);
      line(ink, 58,66,74,66);
      break;
    case 'sun':
      mark('ellipse', color ?? colors.orange, [25,25,75,75]);
      for (let i = 0; i < 8; i++) {
        const a = i * Math.PI / 4;
        const ray = r => [50 + r * Math.cos(a), 50 + r * Math.sin(a)];
        line(color ?? colors.orange, ...ray(33), ...ray(45));
      }
      break;
    case 'cloud':
      pen(ink, 25,73, 2,73, 4,49, 22,46, 22,21, 48,18, 67,27, 68,40, 91,34, 98,58, 87,73, 25,73);
      break;
    case 'heart':
      pen(color ?? colors.red, 50,90, 6,52, 6,25, 26,8, 50,23, 50,29, 50,23, 74,8, 94,25, 94,52, 50,90);
      break;
    case 'mountain':
    case 'triangle':
      mark('polygon', ink, [6,88,50,10,94,88], filled ? ink : null);
      if (name === 'mountain') pen(ink, 32,42, 41,36, 49,49, 56,34, 68,42);
      break;
    case 'star':
    case 'diamond': {
      const n = name === 'star' ? 10 : 4;
      const vertex = i => {
        const a = i * 2 * Math.PI / n;
        const r = n === 10 && i % 2 ? 20 : 45;
        return [50 + r * Math.sin(a), 50 - r * Math.cos(a)];
      };
      const outline = color ?? colors.purple;
      const corners = Array.from({ length: n }, (_, i) => vertex(i)).flat();
      mark('polygon', outline, corners, filled ? outline : null);
      break;
    }
    case 'circle': case 'ellipse':
      mark('ellipse', ink, name === 'circle' ? [8,8,92,92] : [5,22,95,78], filled ? ink : null);
      break;
    case 'square': case 'rectangle':
      mark('rectangle', ink, name === 'square' ? [9,9,91,91] : [5,21,95,79], filled ? ink : null);
      break;
    default:
      mark(name, ink, [5,50,95,50]);
  }
  return parts;
}

export function localMarks(items) {
  const columns = Math.min(items.length, 3);
  return items.flatMap((item, i) => tile(item, (i % columns) * 115, Math.floor(i / columns) * 115));
}
