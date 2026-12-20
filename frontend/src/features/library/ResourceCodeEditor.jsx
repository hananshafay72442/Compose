import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef } from 'react';
import { Compartment, EditorSelection, EditorState, StateEffect, StateField, Text } from '@codemirror/state';
import { EditorView, GutterMarker, crosshairCursor, drawSelection, gutter, keymap, lineNumbers, rectangularSelection } from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { HighlightStyle, StreamLanguage, indentUnit, syntaxHighlighting } from '@codemirror/language';
import { tags } from '@lezer/highlight';
import { diffArrays } from 'diff';
import { restoreCodeScroll } from './codeScroll';
import styles from './CodeResourcePreview.module.css';

const clike = () => import('@codemirror/legacy-modes/mode/clike');
const markup = () => import('@codemirror/legacy-modes/mode/xml');
const languages = [
    ['sh', () => import('@codemirror/legacy-modes/mode/shell'), 'shell'],
    ['c', clike, 'c'], ['cc cpp cxx h hh hpp hxx', clike, 'cpp'], ['cs', clike, 'csharp'],
    ['java', clike, 'java'], ['kt kts', clike, 'kotlin'],
    ['css', () => import('@codemirror/legacy-modes/mode/css'), 'css'],
    ['go', () => import('@codemirror/legacy-modes/mode/go'), 'go'],
    ['json', () => import('@codemirror/legacy-modes/mode/javascript'), 'json'],
    ['html htm', markup, 'html'], ['xml', markup, 'xml'],
    ['asm s inc', () => import('@codemirror/legacy-modes/mode/gas'), 'gas'],
    ['py', () => import('@codemirror/legacy-modes/mode/python'), 'python'],
    ['rb', () => import('@codemirror/legacy-modes/mode/ruby'), 'ruby'],
    ['rs', () => import('@codemirror/legacy-modes/mode/rust'), 'rust'],
    ['sql', () => import('@codemirror/legacy-modes/mode/sql'), 'standardSQL'],
    ['swift', () => import('@codemirror/legacy-modes/mode/swift'), 'swift'],
    ['yaml yml', () => import('@codemirror/legacy-modes/mode/yaml'), 'yaml'],
];

async function loadLanguage(extension) {
    if (['js', 'mjs', 'cjs', 'jsx', 'ts', 'tsx'].includes(extension)) {
        const { javascript } = await import('@codemirror/lang-javascript');
        return javascript({ jsx: extension.endsWith('x'), typescript: extension.startsWith('ts') });
    }
    const language = languages.find(([extensions]) => extensions.split(' ').includes(extension));
    if (!language) return [];
    const [, load, name] = language;
    const module = await load();
    return StreamLanguage.define(module[name]);
}

const highlighting = syntaxHighlighting(HighlightStyle.define([
    { tag: tags.comment, color: 'var(--code-comment)' },
    { tag: [tags.keyword, tags.tagName, tags.atom, tags.meta], color: 'var(--code-keyword)' },
    { tag: [tags.string, tags.regexp, tags.character], color: 'var(--code-string)' },
    { tag: [tags.number, tags.bool, tags.null], color: 'var(--code-number)' },
    { tag: [tags.function(tags.variableName), tags.standard(tags.variableName), tags.typeName, tags.propertyName, tags.attributeName], color: 'var(--code-symbol)' },
]));

const [startRectangle] = EditorState.create({ extensions: rectangularSelection() }).facet(EditorView.mouseSelectionStyle);
const altSelection = EditorView.mouseSelectionStyle.of((view, start) => {
    if (!start.altKey || start.button !== 0) return null;
    const rectangle = startRectangle(view, start);
    let selection = view.state.selection;
    let caret = view.posAtCoords({ x: start.clientX, y: start.clientY }, false);
    let dragging = false;
    return {
        get(event, extend, multiple) {
            dragging ||= Math.abs(event.clientX - start.clientX) > 4 || Math.abs(event.clientY - start.clientY) > 4;
            return dragging ? rectangle.get(event, extend, multiple) : selection.addRange(EditorSelection.cursor(caret));
        },
        update(update) {
            if (update.docChanged) {
                selection = selection.map(update.changes);
                caret = update.changes.mapPos(caret);
            }
            return rectangle.update(update);
        },
    };
});

const setChanges = StateEffect.define();
const readOnly = new Compartment();
const changesField = StateField.define({
    create: () => [],
    update(changes, transaction) {
        return transaction.effects.find(effect => effect.is(setChanges))?.value ?? changes;
    },
});

class ChangeMarker extends GutterMarker {
    constructor(kind, label) {
        super();
        this.kind = kind;
        this.label = label;
    }
    toDOM() {
        const marker = document.createElement('span');
        marker.className = styles.draftMark;
        marker.dataset.change = this.kind;
        marker.title = this.label;
        return marker;
    }
}

const addMarker = new ChangeMarker('added', 'Added in this draft');
const editMarker = new ChangeMarker('edited', 'Edited in this draft');
const removeMarker = new ChangeMarker('removed', 'Lines removed here in this draft');
const changeGutter = gutter({
    class: styles.changeGutter,
    lineMarker(view, block) {
        const { doc } = view.state;
        const number = doc.lineAt(block.from).number;
        const change = view.state.field(changesField).find(({ from, to }) => from <= number && number <= to);
        return change?.marker ?? null;
    },
    lineMarkerChange: update => update.docChanged || update.state.field(changesField) !== update.startState.field(changesField),
});

function changedLines(before, after) {
    let start = 0, oldEnd = before.length, newEnd = after.length;
    while (start < oldEnd && start < newEnd && before[start] === after[start]) start++;
    while (oldEnd > start && newEnd > start && before[oldEnd - 1] === after[newEnd - 1]) {
        oldEnd--;
        newEnd--;
    }
    if (start === oldEnd && start === newEnd) return [];
    const parts = diffArrays(before.slice(start, oldEnd), after.slice(start, newEnd), { timeout: 30 });
    if (!parts) return [{
        from: Math.min(start + 1, after.length),
        to: Math.max(newEnd, Math.min(start + 1, after.length)),
        marker: newEnd === start ? removeMarker : oldEnd === start ? addMarker : editMarker,
    }];

    const ranges = [];
    let line = start + 1, added = 0, removed = 0;
    function finishRange() {
        if (!(added || removed)) return;
        const from = Math.min(line, after.length);
        ranges.push({
            from,
            to: added ? line + added - 1 : from,
            marker: added ? (removed ? editMarker : addMarker) : removeMarker,
        });
        line += added;
        added = removed = 0;
    }
    for (const part of parts) {
        if (part.added) added += part.count;
        else if (part.removed) removed += part.count;
        else {
            finishRange();
            line += part.count;
        }
    }
    finishRange();
    return ranges;
}

export default function ResourceCodeEditor({ initial, savedText, extension, onChange, readOnlyWhileSaving, position, viewRef }) {
    const mount = useRef(null);
    const savedLines = useMemo(() => savedText.split('\n'), [savedText]);
    const updateDraftMarks = useEffectEvent((view, text) => {
        const ranges = text === savedText ? [] : changedLines(savedLines, text.split('\n'));
        view.dispatch({ effects: setChanges.of(ranges) });
    });

    useLayoutEffect(() => {
        let pendingChanges;
        let restoringPosition = true;
        const before = initial.split('\n');
        const doc = Text.of(before);
        const anchor = doc.line(Math.min(doc.lines, Math.floor(position.rows) + 1)).from;
        const language = new Compartment();
        const view = new EditorView({
            parent: mount.current,
            doc,
            selection: { anchor },
            scrollTo: EditorView.scrollIntoView(anchor),
            extensions: [
                readOnly.of(EditorState.readOnly.of(false)),
                EditorState.allowMultipleSelections.of(true),
                EditorState.tabSize.of(4),
                indentUnit.of('    '),
                EditorView.contentAttributes.of({ 'aria-label': 'Edit code', 'aria-describedby': 'resource-code-shortcuts', dir: 'ltr', spellcheck: 'false', autocapitalize: 'off', autocorrect: 'off' }),
                EditorView.scrollHandler.of(view => {
                    if (!restoringPosition) return false;
                    restoringPosition = false;
                    restoreCodeScroll(view.scrollDOM, position);
                    return true;
                }),
                history(), drawSelection(), altSelection, crosshairCursor(),
                changesField, changeGutter, lineNumbers(), highlighting, language.of([]),
                keymap.of([indentWithTab, ...defaultKeymap, ...historyKeymap]),
                EditorView.updateListener.of(update => {
                    if (!update.docChanged) return;
                    const text = update.state.doc.toString();
                    onChange(text);
                    clearTimeout(pendingChanges);
                    pendingChanges = setTimeout(() => updateDraftMarks(update.view, text), 160);
                }),
            ],
        });
        viewRef.current = view;
        loadLanguage(extension).then(support => {
            if (viewRef.current === view) view.dispatch({ effects: language.reconfigure(support) });
        }).catch(() => { /* Keep the editor usable if the optional language module fails to load. */ });
        if (!window.matchMedia('(pointer: coarse)').matches) view.focus();
        return () => {
            clearTimeout(pendingChanges);
            view.destroy();
            viewRef.current = null;
        };
    }, [extension, initial, onChange, position, viewRef]);

    useEffect(() => {
        const view = viewRef.current;
        if (view) updateDraftMarks(view, view.state.doc.toString());
    }, [savedText, viewRef]);

    useEffect(() => {
        viewRef.current?.dispatch({ effects: readOnly.reconfigure([
            EditorState.readOnly.of(readOnlyWhileSaving), EditorView.editable.of(!readOnlyWhileSaving),
        ]) });
    }, [readOnlyWhileSaving, viewRef]);

    return <div ref={mount} className={styles.editor} />;
}
