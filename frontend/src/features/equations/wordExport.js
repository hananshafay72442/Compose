import {strFromU8, strToU8, unzipSync, zipSync} from 'fflate';
import {mml2omml} from 'mathml2omml-plus';
import {equationRuns} from './equationText.js';
import {renderMath} from './math.js';

const word = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const officeMath = 'http://schemas.openxmlformats.org/officeDocument/2006/math';

async function officeEquation(equation) {
  const math = await renderMath(equation);
  if (!math) return null;
  try {
    const xml = mml2omml(new XMLSerializer().serializeToString(math));
    const node = new DOMParser().parseFromString(xml,'application/xml').documentElement;
    if (node.namespaceURI !== officeMath || node.localName !== 'oMath' || !node.textContent) return null;
    return node;
  } catch {
    return null;
  }
}

// The authenticated export endpoint supplies the document, styles, links and
// page layout. Replace only the text runs containing recognized math zones.
export async function wordEquations(blob) {
  const files = unzipSync(new Uint8Array(await blob.arrayBuffer()));
  const path = 'word/document.xml';
  const doc = new DOMParser().parseFromString(strFromU8(files[path]),'application/xml');
  const paragraphs = Array.from(doc.getElementsByTagNameNS(word,'p'));
  let changed = false;
  for (const p of paragraphs) {
    if (!/[⁅\\]/.test(p.textContent)) continue;
    const parts = [];
    for (const run of p.children) {
      if (run.localName !== 'r') {
        parts.push({node:run,text:'\n'});
        continue;
      }
      for (const node of run.children) {
        if (node.localName === 'rPr') continue;
        parts.push({node,run,text:node.localName === 't' ? node.textContent : '\n'});
      }
    }
    const runs = equationRuns(parts);
    if (runs === parts) continue;
    const output = doc.createDocumentFragment();
    for (const {node,run,text,equation} of runs) {
      if (!run) {
        output.append(node.cloneNode(true));
        continue;
      }
      const native = equation && await officeEquation(equation);
      if (native) {
        output.append(native);
        changed = true;
        continue;
      }
      const copy = run.cloneNode(false);
      const properties = run.getElementsByTagNameNS(word,'rPr')[0];
      if (properties) copy.append(properties.cloneNode(true));
      const child = node.cloneNode(true);
      if (child.localName === 't') {
        child.textContent = text;
        child.setAttributeNS('http://www.w3.org/XML/1998/namespace','xml:space','preserve');
      }
      copy.append(child);
      output.append(copy);
    }
    p.replaceChildren(output);
  }
  if (!changed) return blob;
  files[path] = strToU8(new XMLSerializer().serializeToString(doc));
  return new Blob([zipSync(files)],{type:blob.type});
}
