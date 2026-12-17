import {encodeEquation} from './equationText.js';

const namespace = 'http://www.w3.org/1998/Math/MathML';
const tags = new Set('math mrow mi mn mo mtext mspace ms mfrac msqrt mroot mstyle mpadded mphantom menclose msub msup msubsup munder mover munderover mmultiscripts mprescripts none mtable mtr mtd'.split(' '));
const attributes = new Set('accent accentunder columnalign columnspacing columnspan displaystyle fence form largeop linethickness lspace mathvariant movablelimits notation rowalign rowspacing rowspan rspace scriptlevel separator stretchy symmetric width height depth'.split(' '));

// Rebuild MathML from inert XML. No HTML, event handlers, URLs or arbitrary
// styles from a shared document are ever mounted in the page.
export function safeMath(xml) {
  if (!xml || /<!/i.test(xml)) return null;
  const root = new DOMParser().parseFromString(xml, 'application/xml').documentElement;
  if (root.nodeName !== 'math') return null;
  function copy(node, depth) {
    if (node.nodeType === 3) return document.createTextNode(node.data);
    if (depth > 80 || !tags.has(node.nodeName)) throw Error('Unsupported math');
    const result = document.createElementNS(namespace, node.nodeName);
    for (const {name,value} of node.attributes) {
      if (attributes.has(name) && /^[\w .%+-]{1,64}$/.test(value)) result.setAttribute(name, value);
      if (name === 'style') {
        for (const declaration of value.split(';')) {
          const [prop, setting] = declaration.split(':').map(s => s.trim());
          if (/^(?:padding(?:-left|-right)?|margin-left|vertical-align|math-depth)$/.test(prop)
              && /^-?[\d.]{1,7}(?:pt|em|ex)?$/.test(setting)) result.style.setProperty(prop, setting);
          if (prop === 'border' && setting === '1px solid') result.style.border = setting;
          if (prop === 'text-align' && ['left','right','center'].includes(setting)) result.style.textAlign = setting;
        }
      }
    }
    for (const child of node.childNodes) result.append(copy(child, depth + 1));
    return result;
  }
  try {
    const math = copy(root, 0);
    math.setAttribute('displaystyle', 'true');
    return math;
  } catch {
    return null;
  }
}

let worker, timer;
const cache = new Map(), queue = [];
function processNext() {
  if (!queue.length) return;
  function done(xml) {
    clearTimeout(timer);
    const {resolve} = queue.shift();
    resolve(safeMath(xml));
    processNext();
  }
  function reset() {
    worker?.terminate();
    worker = null;
    done(null);
  }
  try {
    const cold = !worker;
    worker ??= new Worker(new URL('./equation.worker.js', import.meta.url), {type:'module'});
    worker.onmessage = event => done(event.data);
    worker.onerror = reset;
    timer = setTimeout(reset, cold ? 10000 : 1500);
    worker.postMessage(queue[0].equation);
  } catch {
    reset();
  }
}

export function renderMath(equation) {
  const key = encodeEquation(equation);
  if (!cache.has(key)) {
    const result = new Promise(resolve => {
      queue.push({equation, resolve});
      if (queue.length === 1) processNext();
    });
    cache.set(key, result);
    if (cache.size > 200) cache.delete(cache.keys().next().value);
  }
  return cache.get(key);
}

export function paintEquation(host, equation) {
  const raw = encodeEquation(equation);
  host.dataset.equation = raw;
  host.dataset.display = String(equation.display);
  host.contentEditable = 'false';
  host.title = equation.source;
  host.textContent = equation.source;
  return renderMath(equation).then(math => {
    if (host.dataset.equation !== raw) return;
    if (math) host.replaceChildren(math.cloneNode(true));
    else host.textContent = raw;
  });
}
