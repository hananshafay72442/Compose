import {useEffect, useLayoutEffect, useRef, useState} from 'react';
import Modal from '../../components/Modal';
import {encodeEquation, equations, MAX_EQUATION, readEquation, equationShortcut} from './equationText.js';
import {formulas, structures, symbols} from './gallery.js';
import {renderMath} from './math.js';
import './equations.css';

function Preview({source, mode}) {
  const ref = useRef(null);
  useEffect(() => {
    let cancelled = false;
    const host = ref.current;
    host.textContent = source ? '' : 'Type an equation here';
    const timer = source && setTimeout(async () => {
      const math = await renderMath({mode, source});
      if (cancelled) return;
      if (math) host.replaceChildren(math.cloneNode(true));
      else host.textContent = 'Check the expression or try the other input mode.';
    }, 90);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [source, mode]);
  return <div className="eq-preview" aria-label="Equation preview" aria-live="polite" ref={ref}/>;
}

export default function EquationEditor({initial, onApply, onClose}) {
  const [value, setValue] = useState(initial.source);
  const [language, setLanguage] = useState(initial.editing && initial.mode === 'latex' ? 'latex' : null);
  const [block, setBlock] = useState(initial.display);
  const [compact, setCompact] = useState(Boolean(initial.anchor));
  const [tab, setTab] = useState('Structures');
  const [error, setError] = useState('');
  const input = useRef(null);
  const pending = useRef(false);
  const latestApply = useRef(onApply);
  useLayoutEffect(() => { latestApply.current = onApply; }, [onApply]);
  const parsed = readEquation(value);
  const mode = language || parsed.mode;
  const display = block || parsed.display;
  const source = parsed.source;
  const {editing} = initial;

  useEffect(() => {
    if (!compact) return;
    const dialog = input.current.closest('dialog');
    function position() {
      dialog.style.left = Math.max(8, Math.min(initial.anchor.x, innerWidth - dialog.offsetWidth - 8)) + 'px';
      dialog.style.top = Math.max(8, Math.min(initial.anchor.y - 8, innerHeight - dialog.offsetHeight - 8)) + 'px';
    }
    position();
    const observer = new ResizeObserver(position);
    observer.observe(dialog);
    window.addEventListener('resize', position);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', position);
      dialog.style.removeProperty('left');
      dialog.style.removeProperty('top');
    };
  }, [compact, initial.anchor]);

  function change(text) {
    setError('');
    setValue(text);
  }
  function focus(start, end = start) {
    const node = input.current;
    node.focus();
    node.setSelectionRange(start, end);
  }
  function insert(text) {
    const node = input.current;
    const {selectionStart:start, selectionEnd:end} = node;
    const selected = value.slice(start, end);
    if (text.includes('□') && selected && selected !== '□') text = text.replace('□', () => selected);
    const next = value.slice(0, start) + text + value.slice(end);
    change(next);
    const slot = text.indexOf('□');
    requestAnimationFrame(() => {
      if (!input.current) return;
      if (slot < 0) focus(start + text.length);
      else focus(start + slot, start + slot + 1);
    });
  }
  async function apply() {
    if (pending.current) return;
    if (!source || source.includes('□')) {
      setError(source ? 'Fill the remaining boxes first.' : 'Type an equation first.');
      return;
    }
    const equation = {source, mode, display};
    const raw = encodeEquation(equation);
    if (source.length > MAX_EQUATION || equations(raw)[0]?.raw !== raw) {
      setError('Use a single equation of up to ' + MAX_EQUATION + ' characters.');
      return;
    }
    const before = input.current.value;
    pending.current = true;
    const math = await renderMath(equation);
    pending.current = false;
    if (!input.current || input.current.value !== before) return;
    if (!math) {
      setError('Unable to convert. Check the brackets and commands, or switch input mode.');
      return;
    }
    setError(latestApply.current(raw) || '');
  }
  function handleKey(event) {
    event.stopPropagation();
    if (event.nativeEvent.isComposing) return;
    const node = input.current;
    if (event.key === 'Tab' && !event.shiftKey) {
      const next = value.indexOf('□', node.selectionEnd);
      if (next >= 0) {
        event.preventDefault();
        focus(next, next + 1);
      }
      return;
    }
    // Space is meaningful inside LaTeX, function arguments and n-ary operators.
    const build = event.key === ' ' && !event.shiftKey && mode === 'unicode' &&
      node.selectionStart === value.length && source && !source.includes('□') &&
      /[\\/_^√≤≥≠]|[+−\-×=]/.test(source) && !/[=+\-×/^(]$/.test(source) && !/^(?:lim|sin|cos|tan|log|ln|\\(?:sum|prod|int|iint|lim|sqrt))([_^].*)?$/.test(source);
    if (event.key === 'Enter' || equationShortcut(event) || build) {
      event.preventDefault();
      apply();
    }
  }

  return <Modal title={editing ? 'Edit equation' : 'Insert equation'} onClose={onClose} className={compact ? 'eq-dialog eq-quick' : 'eq-dialog'}>
    <div className="eq-tools">
      <div className="eq-switch" role="group" aria-label="Input mode">
        {['unicode', 'latex'].map(type => <button type="button" key={type} aria-pressed={mode === type}
          onClick={() => {setLanguage(type); setError(''); input.current.focus();}}>
          {type === 'latex' ? 'LaTeX' : 'UnicodeMath'}
        </button>)}
      </div>
      <button type="button" className="eq-display" aria-pressed={display} title="Display on its own line"
        onClick={() => {change(source); setBlock(!display); input.current.focus();}}>
        <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M2 3h16M6 7h8v6H6zM2 17h16"/></svg>Display
      </button>
    </div>
    <div className="eq-workspace">
      {(!compact || source) && <Preview mode={mode} source={source}/>}
      <input ref={input} className="eq-source" aria-label="Equation source" placeholder={compact ? 'Type equation here.' : mode === 'latex' ? '\\frac{a}{2}' : 'a/2'}
        value={value} autoComplete="off" autoCapitalize="off" spellCheck={false} onKeyDown={handleKey}
        onChange={e => change(e.target.value)}
        onPaste={event => {
          const text = event.clipboardData.getData('text/plain');
          if (/[\n\r]/.test(text)) { event.preventDefault(); insert(text.replace(/\s*[\r\n]+\s*/g, ' ')); }
        }}/>
      {compact && <button type="button" className="eq-expand" aria-label="Show equation tools"
        title="Show equation tools" onClick={() => {setCompact(false); input.current.focus();}}>
        <svg viewBox="0 0 20 20" aria-hidden="true" width="16" height="16" stroke="currentColor" fill="none" strokeWidth="1.7"><path d="m5 8 5 5 5-5"/></svg>
      </button>}
    </div>
    <p className="eq-hint">{value.includes('□') ? 'Replace each box. Tab moves to the next one.' :
      mode === 'latex' ? 'Type or paste LaTeX. Press Enter to convert.' : 'Space converts a/2. Use Shift + Space for a literal space.'}</p>
    <div className="eq-tabs" role="group" aria-label="Equation tools">
      {['Structures', 'Symbols', 'Formulas'].map(name =>
        <button type="button" key={name} aria-pressed={tab === name} onClick={() => setTab(name)}>{name}</button>)}
    </div>
    <div className="eq-gallery" data-tab={tab}>
      {tab === 'Structures' && structures.map(([name, glyph, linear, tex]) =>
        <button type="button" key={name} title={name} aria-label={name} onClick={() => insert(mode === 'latex' ? tex : linear)}>{glyph}</button>)}
      {tab === 'Symbols' && symbols.map(symbol => <button type="button" key={symbol} onClick={() => insert(symbol)}>{symbol}</button>)}
      {tab === 'Formulas' && formulas.map(([name, linear, tex]) =>
        <button type="button" key={name} onClick={() => insert(mode === 'latex' ? tex : linear)}>{name}</button>)}
    </div>
    {error && <p className="eq-error" role="alert">{error}</p>}
    <div className="eq-footer">
      {editing && <button type="button" className="eq-remove" onClick={() => setError(onApply('') || '')}>Remove</button>}
      <button type="button" onClick={onClose}>Cancel</button>
      <button type="button" className="eq-primary" onClick={apply}>{editing ? 'Update' : 'Insert'}</button>
    </div>
  </Modal>;
}
