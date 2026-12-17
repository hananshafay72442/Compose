import temml from 'temml';
import unicodeMath from 'unicodemathml';
import {MAX_EQUATION} from './equationText.js';

export function convert({mode, source}) {
  if (!source.trim() || source.length > MAX_EQUATION) throw Error('Invalid equation length');
  if (mode === 'latex') {
    const tex = source.replace(/\\rect\b/g,'\\boxed').replace(/\\overbar\b/g,'\\overline').replace(/\\underbar\b/g,'\\underline');
    return temml.renderToString(tex, {
      displayMode:true, xml:true, throwOnError:true, trust:false, maxExpand:500, maxSize:[12, 120],
    });
  }
  const math = source.replace(/"[^"]*"|\s*\/\s*|->|<-|!=/g, part => {
    if (part.startsWith('"')) return part;
    return part === '->' ? '→' : part === '<-' ? '←' : part === '!=' ? '≠' : '/';
  }).replace(/\b(?:sqrt|cbrt)(?=\()/g, (name, i, input) => input[i-1] === '\\' ? name : '\\' + name);
  const xml = unicodeMath.convertUnicodeMathToMathML(math, {displaystyle:true, defaultIntents:false});
  if (!xml || /mathcolor="#F0[01]"|<mtext>\\[a-zA-Z]+<\/mtext>/.test(xml)) throw Error('Incomplete UnicodeMath');
  return xml;
}
