// Store only linear source in the existing note strings and shared Y.Text.
// UnicodeMath's math zones and LaTeX's delimiters avoid matching prices or prose.
export const MAX_EQUATION = 2048;
const zones = [
  ['⁅⁅', '⁆⁆', 'unicode', true], ['⁅', '⁆', 'unicode', false],
  ['\\[', '\\]', 'latex', true], ['\\(', '\\)', 'latex', false],
];

export function encodeEquation({source, mode, display}) {
  const [left, right] = zones.find(([, , type, block]) => type === mode && block === !!display);
  return left + source + right;
}

export function equations(text) {
  const matches = [];
  const open = /⁅⁅?|\\[[(]/g;
  let match;
  while ((match = open.exec(text))) {
    const [, right, mode, display] = zones.find(([start]) => start === match[0]);
    const from = open.lastIndex;
    const to = text.indexOf(right, from);
    if (to < from || to - from > MAX_EQUATION) continue;
    const source = text.slice(from, to);
    if (!source.trim() || /[\n\r⁅⁆]/.test(source)) continue;
    const end = to + right.length;
    matches.push({start:match.index, end, raw:text.slice(match.index, end), source, mode, display});
    open.lastIndex = end;
  }
  return matches;
}

// Match across formatting boundaries without changing any surrounding marks.
export function equationRuns(runs) {
  const all = equations(runs.map(run => run.text).join(''));
  if (!all.length) return runs;
  let offset = 0, index = 0;
  const output = [];
  for (const run of runs) {
    const end = offset + run.text.length;
    let position = offset;
    while (position < end) {
      const eq = all[index];
      if (!eq || position < eq.start) {
        const next = Math.min(end, eq?.start ?? end);
        output.push({...run, text:run.text.slice(position - offset, next - offset)});
        position = next;
      } else {
        if (position === eq.start) output.push({...run, text:eq.raw, equation:eq});
        position = Math.min(eq.end, end);
        if (position === eq.end) index++;
      }
    }
    offset = end;
  }
  return output;
}

export function readEquation(value) {
  const source = value.trim();
  const zone = equations(source)[0];
  if (zone?.raw === source) return zone;
  const wrapped = source.match(/^(\${1,2})([^$]+)\1$/s);
  if (wrapped) return {mode:'latex', source:wrapped[2].trim(), display:wrapped[1].length === 2};
  const latex = /\\(?:[a-zA-Z]+\s*(?:\[[^\]]*\])?\{|frac\b|dfrac\b|tfrac\b|left\b|right\b)|[_^]\{/.test(source);
  return {mode:latex ? 'latex' : 'unicode', source, display:false};
}

// Only convert a whole pasted formula. Currency and ordinary text stay literal.
export function pastedText(text) {
  const trimmed = text.trim();
  if (!/^(?:\$[^$][^$]*\$|\$\$[^$]+\$\$|\\\([\s\S]+\\\)|\\\[[\s\S]+\\\]|\\begin\{\w+\}[\s\S]+\\end\{\w+\})$/.test(trimmed)) return text;
  const parsed = readEquation(trimmed.replace(/\s*[\r\n]+\s*/g, ' '));
  if (parsed.source.length > MAX_EQUATION || /^\$[\d,. ]+\$$/.test(trimmed)) return text;
  return encodeEquation(parsed);
}

export function equationShortcut(event) {
  if (event.nativeEvent?.isComposing || event.isComposing || event.defaultPrevented) return false;
  return (event.altKey || event.ctrlKey || event.metaKey) &&
    (event.key === '=' || event.code === 'Equal' || event.code === 'NumpadEqual');
}

export function editRange(text, range, reopen = false) {
  const {start, end} = range;
  const eq = equations(text).find(item =>
    (start === item.start && end === item.end) ||
    (start === end && (item.start < start && item.end > start ||
      reopen && (start === item.start || start === item.end))));
  if (eq) return {...eq, editing:true};
  return {...readEquation(text.slice(start, end)), start, end};
}
