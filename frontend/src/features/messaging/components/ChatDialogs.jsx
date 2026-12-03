import { useState } from 'react';
import Modal from '../../../components/Modal';
import { api } from '../../../api';
import MessageText from './MessageText';
import { messagePlainText } from '../messageFormatting';

export function EditMessageDialog({ message, onSave, onClose }) {
    const [body, setBody] = useState(message.body);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    async function submit(event) {
        event.preventDefault();
        if (busy || !body.trim()) return;
        setBusy(true); setError('');
        try { await onSave(body.trim()); onClose(); }
        catch (error) { setError(error.message); setBusy(false); }
    }
    return <Modal title="Edit message" busy={busy} onClose={onClose}>
        <form className="rm-dialog" onSubmit={submit}>
            <label>Message<textarea rows={4} required maxLength={2000} value={body}
                disabled={busy} onChange={event => setBody(event.target.value)} /></label>
            {error && <p className="rm-error" role="alert">{error}</p>}
            <button type="submit" className="rm-dialog-primary" disabled={busy || !body.trim() || body.trim() === message.body}>
                {busy ? 'Saving…' : 'Save edit'}
            </button>
        </form>
    </Modal>;
}

export function SearchMessagesDialog({ root, onSelect, onClose }) {
    const [query, setQuery] = useState('');
    const [results, setResults] = useState(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    async function submit(event) {
        event.preventDefault();
        if (query.trim().length < 2 || busy) return;
        setBusy(true); setError('');
        try { setResults((await api(root + '/search?' + new URLSearchParams({ q: query.trim() }))).messages); }
        catch (error) { setError(error.message); }
        finally { setBusy(false); }
    }
    return <Modal title="Search this group" onClose={onClose}>
        <div className="rm-dialog">
            <form className="rm-dialog" onSubmit={submit}>
                <label>Search messages<input type="search" maxLength={100} value={query}
                    onChange={event => setQuery(event.target.value)} /></label>
                <button type="submit" className="rm-dialog-primary" disabled={busy || query.trim().length < 2}>{busy ? 'Searching…' : 'Search'}</button>
            </form>
            {error && <p className="rm-error" role="alert">{error}</p>}
            {results?.length === 0 && <p>No matching messages.</p>}
            {results?.length > 0 && <ul className="rm-search-list">{results.map(row => <li key={row.id}>
                <button type="button" onClick={() => onSelect(row.id)}>
                    <strong>{row.senderName}</strong><span>{messagePlainText(row.body)}</span>
                    <time dateTime={row.createdAt}>{new Date(row.createdAt).toLocaleDateString()}</time>
                </button>
            </li>)}</ul>}
        </div>
    </Modal>;
}

export function ForwardMessageDialog({ message, groups, onSend, onClose }) {
    const [target, setTarget] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [clientId] = useState(() => crypto.randomUUID());
    async function submit(event) {
        event.preventDefault();
        if (busy || !target) return;
        setBusy(true); setError('');
        try { await onSend(Number(target), clientId); onClose(); }
        catch (error) { setError(error.message); setBusy(false); }
    }
    return <Modal title="Forward message" busy={busy} onClose={onClose}>
        <form className="rm-dialog" onSubmit={submit}>
            <MessageText body={message.body} />
            <label>Send to group<select required value={target} disabled={busy} onChange={event => setTarget(event.target.value)}>
                <option value="">Choose a group</option>
                {groups.map(group => <option key={group.id} value={group.id}>{group.name}</option>)}
            </select></label>
            {error && <p className="rm-error" role="alert">{error}</p>}
            <button type="submit" className="rm-dialog-primary" disabled={busy || !target}>{busy ? 'Forwarding…' : 'Forward'}</button>
        </form>
    </Modal>;
}
