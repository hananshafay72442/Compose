import test from 'node:test';
import assert from 'node:assert/strict';
import {convert} from '../src/features/equations/convert.js';
import {equations, equationRuns, pastedText, readEquation, editRange, encodeEquation, MAX_EQUATION} from '../src/features/equations/equationText.js';
import {formulas, structures, symbols} from '../src/features/equations/gallery.js';

test('Word-style fractions, nested groups, shortcuts and professional structures', () => {
  for (const [source, element] of [
    ['a/2','mfrac'], ['dd/fs','mfrac'], ['a / (b+c)','mfrac'], ['x_i^2','msubsup'],
    ['\\sqrt(x+1)','msqrt'], ['sqrt(2)','msqrt'], ['\\sqrt(5&a^2)','mroot'],
    ['(abc)\\vec','mover'], ['\\matrix(a&b@c&d)','mtable'], ['\\eqarray(x&=1@y&=2)','mtable'],
    ['lim_(x->0) x','munder'], ['\\sum_(i=1)^n i','munderover'], ['\\int_0^1 x dx','msubsup'],
  ]) assert.ok(convert({mode:'unicode',source}).includes('<' + element),source);
  assert.match(convert(readEquation('\\alpha+\\beta')), /𝛼.*𝛽/);
  assert.equal(convert(readEquation('a/(b/c)')).match(/<mfrac>/g).length,2);
});

test('LaTeX detection, common delimiters and limits', () => {
  for (const source of ['\\frac{a}{2}', '$\\frac{a}{2}$', '$$\\frac{a}{2}$$', '\\(\\frac{a}{2}\\)', '\\[\\frac{a}{2}\\]']) {
    const eq = readEquation(source);
    assert.equal(eq.mode,'latex');
    assert.match(convert(eq),/<mfrac>/);
    assert.equal(eq.display,source.startsWith('$$') || source.startsWith('\\['));
  }
  assert.match(convert(readEquation('\\begin{pmatrix}a&b\\\\c&d\\end{pmatrix}')),/<mtable/);
  assert.throws(()=>convert({mode:'latex', source:'\\frac{x'}));
  assert.throws(()=>convert({mode:'latex',source:'\\href{https://example.org}{x}'}));
  assert.throws(()=>convert({mode:'latex',source:'x'.repeat(MAX_EQUATION+1)}));
});

test('only complete math zones are rendered, leaving prices, paths, times and mentions intact', () => {
  assert.deepEqual(equations('12:00, $5 or $10, https://x/y, @friend, a/2, ⁅open'),[]);
  const text='🌐 ⁅a/2⁆ \\[a^2\\]';
  const parsed=equations(text);
  assert.equal(parsed.length,2);
  for(const item of parsed) assert.equal(encodeEquation(item),text.slice(item.start,item.end));
  assert.equal(editRange(text,{start:8,end:8},true).source,'a/2');
  assert.equal(editRange(text,{start:8,end:8}).source,'');
  assert.equal(editRange(text,parsed[1]).editing,true);
  assert.deepEqual(equations('⁅'+'a'.repeat(MAX_EQUATION+1)+'⁆'),[]);
});

test('formatting boundaries inside an equation do not split it or move surrounding text',()=>{
  const runs=[{text:'Speed ⁅a',bold:true},{text:'/2⁆ after',color:'#112233'}];
  const parts=equationRuns(runs);
  assert.equal(parts.length,3);
  assert.equal(parts[1].equation.source,'a/2');
  assert.equal(parts[1].bold,true);
  assert.deepEqual(parts[2],{text:' after',color:'#112233'});
  assert.equal(parts.map(r=>r.text).join(''),runs.map(r=>r.text).join(''));
});

test('every built-in structure, formula and symbol renders in both input modes',()=>{
  for (const mode of ['unicode','latex']) {
    for (const row of [...structures,...formulas]) {
      const source=row.at(mode==='latex'?-1:-2).replaceAll('□','x');
      assert.match(convert({mode, source}),/<math /, row[0]);
    }
    for (const source of symbols) assert.match(convert({mode,source}),/<math /, source);
  }
});

test('paste recognizes standalone LaTeX without converting prices or ordinary paragraphs',()=>{
  assert.equal(pastedText('$x^2$'),'\\(x^2\\)');
  assert.equal(pastedText('$$\n\\frac{a}{b}\n$$'),'\\[\\frac{a}{b}\\]');
  assert.equal(pastedText('$50$'),'$50$');
  assert.equal(pastedText('Now $5, previously $7'),'Now $5, previously $7');
  assert.equal(pastedText('https://example.org/a/2'),'https://example.org/a/2');
});

test('video marker and card text preserve mixed notes and render multiline Green’s theorem', async () => {
  const {noteText} = await import('../src/features/video-workbench/utils/noteText.js');
  const note = String.raw`Area ⁅a/2⁆
\[
  \boxed{\oint\limits_{C} \left(M\,dx + N\,dy\right) =
    \iint\limits_{R} \left(\frac{\partial N}{\partial x} - \frac{\partial M}{\partial y}\right)\,dA}
\]
See also \[x^2\]`;
  const runs = equationRuns([{text:noteText(note)}]);
  const math = runs.filter(run => run.equation).map(run => convert(run.equation));
  assert.equal(math.length,3);
  assert.match(math[0], /<mfrac>/);
  assert.match(math[1], /∮.*∬.*<mfrac>/);
  assert.match(math[2], /<msup>/);
  assert.equal(noteText('Price is $5. Meet at 2:00.'), 'Price is $5. Meet at 2:00.');
});
