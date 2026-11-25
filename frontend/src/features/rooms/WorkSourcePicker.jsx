import { useEffect, useState } from 'react';
import { api } from '../../api';

const sources = [
    ['document', 'Shared document'], ['resource', 'Library resource'], ['message', 'Discussion'], ['file', 'Shared file'], ['video-note', 'Video note'],
    ['pin', 'Visual Board card'], ['task', 'Task'], ['deadline', 'Deadline'], ['announcement', 'Announcement'],
];

export default function WorkSourcePicker({ token, value, onChange, kinds, disabled }) {
    const options = kinds ? sources.filter(([id]) => kinds.includes(id)) : sources;
    const [kind, setKind] = useState(value?.kind ?? options[0][0]);
    const [loaded, setLoaded] = useState(null);
    const [error, setError] = useState('');
    useEffect(() => {
        const controller = new AbortController();
        api(`/room/${token}/work-sources?kind=${kind}`, { signal: controller.signal }).then(data => {
            if (!controller.signal.aborted) setLoaded({ kind, items: data.items });
        }).catch(err => { if (!controller.signal.aborted) setError(err.message); });
        return () => controller.abort();
    }, [kind, token]);

    const items = loaded?.kind === kind ? loaded.items : [];
    const selected = value?.kind === kind ? value.id : '';
    const absent = selected && !items.some(item => item.id === selected);
    return <>
        <label>Link type<select aria-label="Link type" value={kind} disabled={disabled} onChange={event => {
            setKind(event.target.value);
            setError('');
        }}>
            {options.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select></label>
        <label>Room item<select aria-label="Room item" value={selected} disabled={disabled} onChange={event => {
            onChange(items.find(item => item.id === Number(event.target.value)) ?? null);
        }}>
            <option value="">{loaded?.kind !== kind ? 'Loading items…' : 'Select an item'}</option>
            {absent && <option value={selected}>{value.title || 'Current item'}</option>}
            {items.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
        </select></label>
        {value && <button type="button" disabled={disabled} onClick={() => onChange(null)}>Clear link</button>}
        {error && <p role="alert">{error}</p>}
    </>;
}
