import { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import Modal from '../../components/Modal';
import { api } from '../../api';
import { searchKinds, searchLabels, commandResults, contentResults, resultKey, queryKey, stepSelection, isPaletteShortcut } from './searchPalette';
import styles from './GlobalSearch.module.css';

const SearchContext = createContext(null);
const icons = {
    search:'M10 3a7 7 0 1 0 .01 14A7 7 0 0 0 10 3Zm5 12 6 6',
    dashboard:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
    room:'M4 7h16v14H4zM8 7V3h8v4M4 12h16',
    add:'M12 5v14M5 12h14',
    join:'M14 4h6v16h-6M3 12h12m-5-5 5 5-5 5',
    conversation:'M4 4h16v13H9l-5 4zM8 9h8m-8 4h5',
    message:'M4 4h16v13H9l-5 4zM8 9h8m-8 4h5',
    document:'M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6',
    resource:'M4 5h16v15H4zM8 9h8m-8 4h8',
    folder:'M3 6h7l2 3h9v11H3z',
    file:'M6 3h8l4 4v14H6zM14 3v5h4',
    task:'M4 4h16v16H4zM8 12l3 3 5-6',
    calendar:'M3 6h18v15H3zM7 3v6M17 3v6M3 11h18',
    deadline:'M12 3a9 9 0 1 0 .01 18A9 9 0 0 0 12 3Zm0 4v5l3 2',
    announcement:'M3 10h4l12-5v14L7 14H3zM7 14l2 6',
    'video-note':'M3 5h18v14H3zM10 9l5 3-5 3z',
    university:'M2 9l10-5 10 5-10 5zM6 11v6c4 3 8 3 12 0v-6',
    notification:'M5 17h14l-2-3V9a5 5 0 0 0-10 0v5zm5 3h4',
    settings:'M12 8a4 4 0 1 0 .01 8A4 4 0 0 0 12 8ZM12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2',
    profile:'M12 3a4 4 0 1 0 .01 8A4 4 0 0 0 12 3ZM4 21v-2a8 8 0 0 1 16 0v2',
    support:'M12 3a9 9 0 1 0 .01 18A9 9 0 0 0 12 3ZM9 9a3 3 0 0 1 6 0c0 2-3 2-3 4m0 3h.01',
};

function Glyph({name='search'}) {
    return <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor"
        strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d={icons[name] || icons.search}/></svg>;
}

function shortcutLabel() {
    const platform = navigator.userAgentData?.platform || navigator.platform || '';
    return /Mac|iPhone|iPad|iPod/i.test(platform) ? '⌘ K' : 'Ctrl + K';
}

export function GlobalSearchButton({ field = false }) {
    const openSearch = useContext(SearchContext);
    if (!openSearch) return null;
    const shortcut = shortcutLabel();
    return <button type="button" className={field ? `${styles.trigger} ${styles.fieldTrigger}` : styles.trigger}
        data-search-trigger={field ? '' : undefined}
        aria-label="Search Compose" aria-keyshortcuts="Control+k Meta+k" aria-haspopup="dialog"
        title={field ? undefined : `Search Compose (${shortcut})`} onClick={() => openSearch(field)}>
        <Glyph />
        {field && <>
            <span className={styles.fieldLabel}>Search Compose…</span>
            <kbd className={styles.fieldShortcut} aria-hidden="true">{shortcut}</kbd>
        </>}
    </button>;
}

export function GlobalSearchProvider({children}) {
    const [open,setOpen] = useState(false);
    const location = useLocation();
    const openSearch = useCallback((focusInput = false) => {
        // Native modal dialogs retain their own keyboard and focus behavior.
        if (document.querySelector('dialog[open]')) return false;
        setOpen({focusInput});
        return true;
    },[]);
    useEffect(() => {
        function onKeyDown(event) {
            if (!isPaletteShortcut(event) ||
                event.target?.closest?.('textarea,[contenteditable]:not([contenteditable="false"])')) return;
            if (openSearch(true)) {
                event.preventDefault();
                document.documentElement.dataset.inputMode = 'keyboard';
            }
        }
        document.addEventListener('keydown',onKeyDown);
        return () => document.removeEventListener('keydown',onKeyDown);
    },[openSearch]);
    useEffect(()=>{ setOpen(false); },[location.key]);
    return <SearchContext.Provider value={openSearch}>
        {children}
        {open && <GlobalSearchDialog focusInput={open.focusInput} onClose={()=>setOpen(false)}/>}
    </SearchContext.Provider>;
}

function GlobalSearchDialog({onClose,focusInput}) {
    const navigate = useNavigate();
    const [query,setQuery] = useState('');
    const [kind,setKind] = useState('all');
    const [remote,setRemote] = useState(null);
    const [attempt,setAttempt] = useState(0);
    const [active,setActive] = useState(0);
    const input = useRef(null);
    const list = useRef(null);
    const keyboard = useRef(false);
    const listId = useId();
    const key = queryKey(query,kind);
    useEffect(() => {
        if (focusInput) input.current?.focus({preventScroll:true});
    },[focusInput]);

    useEffect(() => {
        if (!key) return;
        const controller = new AbortController();
        const [q,filter] = JSON.parse(key);
        // No request while typing a one-character query, and cancel superseded searches.
        const timer = setTimeout(() => {
            api('/room/search?' + new URLSearchParams({q,kind:filter}),{signal:controller.signal})
                .then(data=>{ if(!controller.signal.aborted) setRemote({key, data}); })
                .catch(error=>{ if(!controller.signal.aborted) setRemote({key,error:error.message || 'Search failed. Please try again.'}); });
        },500);
        return () => {clearTimeout(timer);controller.abort();};
    },[key,attempt]);

    const response = key && remote?.key === key ? remote : null;
    const loading = Boolean(key && !response);
    const results = [...commandResults(query,kind), ...contentResults(response?.data?.items,kind)];
    const current = results.length ? Math.min(Math.max(0,active),results.length-1) : -1;
    const selected = results[current];
    const moreKinds = response?.data?.moreKinds || [];

    useEffect(()=>{
        if (keyboard.current && current >= 0) list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({block:'nearest'});
    },[current,key,results.length]);

    function changeQuery(value) {
        keyboard.current=false;
        if(queryKey(value,kind)!==key) setRemote(null);
        setQuery(value);setActive(0);
        if(list.current) list.current.scrollTop=0;
    }
    function changeKind(value) {
        keyboard.current=false;
        if(queryKey(query,value)!==key) setRemote(null);
        setKind(value);setActive(0);
        if(list.current) list.current.scrollTop=0;
    }
    function openResult(result) {
        if(!result) return;
        onClose();
        navigate(result.url);
    }
    function onInputKeyDown(event) {
        if(event.nativeEvent?.isComposing || event.isComposing) return;
        if(event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            if(!results.length) return;
            event.preventDefault();keyboard.current=true;
            setActive(stepSelection(current,results.length,event.key === 'ArrowDown' ? 1 : -1));
        } else if(event.key === 'Enter' && selected) {
            event.preventDefault();
            openResult(selected);
        }
    }

    return <Modal title="Search Compose" onClose={onClose} className={styles.palette}>
        <label className={styles.search} data-search-field>
            <Glyph/>
            <input ref={input} type="search" role="combobox" aria-label="Search rooms, content and commands"
                aria-autocomplete="list" aria-expanded={Boolean(results.length)} aria-controls={listId}
                aria-activedescendant={selected ? listId+'-'+current : undefined}
                placeholder="Search anything in Compose…" maxLength={200} autoComplete="off"
                value={query} onChange={event=>changeQuery(event.target.value)} onKeyDown={onInputKeyDown}/>
        </label>
        <div className={styles.filterRow}>
            <label>Search in <select value={kind} onChange={event=>changeKind(event.target.value)}
                aria-label="Filter search results">{searchKinds.map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
            <span role="status" aria-live="polite">{loading ? 'Searching…' : results.length ? results.length+' results' : ''}</span>
        </div>
        {response?.error && <p className={styles.status} role="alert">{response.error} <button type="button" onClick={()=>{setRemote(null);setAttempt(n=>n+1);}}>Retry</button></p>}
        {!key && kind !== 'command' && <p className={styles.status}>Type at least 2 characters to find room content.</p>}
        {key && !loading && !response?.error && !results.length && <p className={styles.status}>No matching results. Try another keyword or filter.</p>}
        {!key && kind === 'command' && !results.length && <p className={styles.status}>No matching pages or actions.</p>}
        <ul ref={list} id={listId} role="listbox" aria-label="Search results" className={styles.results}
            hidden={!results.length}>
            {results.map((row,index)=><SearchOption key={resultKey(row)} row={row}
                group={index===0 || results[index-1].kind!==row.kind} id={listId+'-'+index}
                selected={index===current} onSelect={()=>openResult(row)}
                onHover={()=>{keyboard.current=false;setActive(index);}}/>)}
        </ul>
        {moreKinds.length>0 && <div className={styles.more}>
            {kind==='all' ? <><span>More matches:</span>{moreKinds.map(name=><button type="button" key={name}
                onClick={()=>{changeKind(name);input.current?.focus({preventScroll:true});}}>{searchLabels[name] || name}</button>)}</>
                : <span>Showing the best 25 matches. Refine your search to narrow the results.</span>}
        </div>}
        <footer className={styles.hint}><span><kbd>↑</kbd> <kbd>↓</kbd> Navigate</span>
            <span><kbd>Enter</kbd> Open</span><span><kbd>Esc</kbd> Close</span></footer>
    </Modal>;
}

function SearchOption({row,group,id,selected,onSelect,onHover}) {
    return <>
        {group && <li className={styles.group} role="presentation" aria-hidden="true">{row.kind==='command' ? 'Pages & quick actions' : searchLabels[row.kind]}</li>}
        <li id={id} role="option" aria-selected={selected} className={styles.result}
            onPointerEnter={event=>{if(event.pointerType==='mouse') onHover();}}
            onMouseDown={event=>event.preventDefault()} onClick={onSelect}>
            <span className={styles.resultIcon}><Glyph name={row.icon || row.kind}/></span>
            <span className={styles.resultCopy}><strong>{row.title}</strong>
                {row.kind!=='room' && row.roomName && <small>{row.roomName}</small>}
            </span>
            <span aria-hidden="true" className={styles.chevron}>›</span>
        </li>
    </>;
}
