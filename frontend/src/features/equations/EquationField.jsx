import {useEffect, useLayoutEffect, useRef, useState} from 'react';
import {caretAnchor, clickedEquation, copyEquation, fieldText, selectionOffsets, setOffsets} from './editorDom.js';
import {editRange, equationRuns, equationShortcut, pastedText} from './equationText.js';
import {paintEquation} from './math.js';
import EquationEditor from './EquationEditor';

function paint(node, value) {
  node.replaceChildren();
  for (const run of equationRuns([{text:value}])) {
    if (!run.equation) node.append(run.text);
    else {
      const host = document.createElement('span');
      paintEquation(host, run.equation);
      node.append(host);
    }
  }
  // A final newline needs a visible caret stop in a plaintext-only editor.
  if (value.endsWith('\n')) node.append(document.createElement('br'));
}

// Single-user drafts and table cells use the same source/DOM mapping as Y.Text.
export default function EquationField({label, value, onChange, placeholder, onFocus, cell=false, disabled=false, maxLength=10000}) {
  const field = useRef(null);
  const history = useRef({undo:[], redo:[]});
  const [editor, setEditor] = useState(null);
  const caret = useRef(null);
  const last = useRef(value);

  useLayoutEffect(() => {
    const node = field.current;
    if (last.current !== value) history.current = {undo:[], redo:[]};
    last.current = value;
    const range = caret.current || selectionOffsets(node);
    caret.current = null;
    paint(node, value);
    if (range && document.activeElement === node) setOffsets(node, range.start, range.end);
  }, [value]);

  function update(text, range, record=true) {
    if (disabled || text.length > maxLength) return;
    const error = onChange(text);
    if (error) return error;
    if (record && !cell) {
      const {undo} = history.current;
      undo.push({text:value, range:selectionOffsets(field.current)});
      if (undo.length > 100) undo.shift();
      history.current.redo = [];
    }
    last.current = text;
    caret.current = range;
  }
  function replace(text, range=selectionOffsets(field.current)) {
    if (!range) return;
    const {start, end} = range;
    const next = value.slice(0,start) + text + value.slice(end);
    if (next.length > maxLength) return 'This would exceed the character limit.';
    const point = start + text.length;
    return update(next, {start:point, end:point}) || point;
  }
  function open(range, reopen, anchor) {
    if (disabled) return;
    setEditor({...editRange(value, range || {start:value.length, end:value.length}, reopen), original:value, anchor});
  }
  const restore = useRef(null);
  function close(point) {
    restore.current = {start:point ?? editor.start, end:point ?? editor.end};
    setEditor(null);
  }
  // Restore after the dialog has released focus, even when the math worker
  // completes between animation frames.
  useEffect(() => {
    if (editor || !restore.current || !field.current) return;
    const {start, end} = restore.current;
    restore.current = null;
    field.current.focus({preventScroll:true});
    setOffsets(field.current, start, end);
  }, [editor]);
  function keyDown(event) {
    if (event.nativeEvent.isComposing || disabled) return;
    if (equationShortcut(event)) {
      event.preventDefault();
      open(selectionOffsets(field.current), event.shiftKey, event.altKey && caretAnchor(field.current));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (!cell) replace('\n');
    } else if (!cell && (event.ctrlKey || event.metaKey) && ['z','y'].includes(event.key.toLowerCase())) {
      event.preventDefault();
      const redo = event.shiftKey || event.key.toLowerCase() === 'y';
      const entry = history.current[redo ? 'redo' : 'undo'].pop();
      if (entry) {
        history.current[redo ? 'undo' : 'redo'].push({text:value, range:selectionOffsets(field.current)});
        update(entry.text, entry.range, false);
      }
    }
  }
  function changed() {
    const node = field.current;
    const text = fieldText(node);
    if (text === value) return;
    if (text.length > maxLength || update(text, selectionOffsets(node))) {
      paint(node, value);
      setOffsets(node, value.length);
    }
  }
  return <div className={cell ? 'eq-cell' : 'eq-field'}>
    <div className="eq-field-head">
      {!cell && <span>{label}</span>}
      <button type="button" title="Insert equation (Alt + =)" aria-label="Insert equation" aria-keyshortcuts="Alt+=" disabled={disabled}
        onMouseDown={e => e.preventDefault()} onClick={() => open(selectionOffsets(field.current))}>
        <span aria-hidden="true">∑</span>{!cell && ' Equation'}
      </button>
    </div>
    <div ref={field} className="eq-input" contentEditable={disabled ? false : 'plaintext-only'} role="textbox"
      aria-label={label} aria-multiline={!cell} aria-disabled={disabled} data-placeholder={placeholder} data-empty={!value}
      onFocus={onFocus} onKeyDown={keyDown}
      onInput={e => {if (!e.nativeEvent.isComposing) changed();}} onCompositionEnd={changed}
      onPaste={e => {e.preventDefault(); replace(pastedText(e.clipboardData.getData('text/plain')).replace(/\r?\n/g, cell ? ' ' : '\n'));}}
      onCopy={event => copyEquation(event, field.current)}
      onCut={event => {if (copyEquation(event, field.current)) replace('');}}
      onDrop={e => e.preventDefault()}
      onClick={event => {
        const range = clickedEquation(field.current,event);
        if (range) open(range);
      }}/>
    {editor && <EquationEditor initial={editor} onClose={() => close()} onApply={raw => {
      if (value !== editor.original || disabled) return 'The text changed. Reopen the equation to edit the latest version.';
      const result = replace(raw, editor);
      if (typeof result === 'string') return result;
      close(result);
    }}/>}
  </div>;
}
