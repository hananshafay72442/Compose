import { useEffect, useState } from 'react';
import { api } from '../../api';
import Modal from '../../components/Modal';
import AddIcon from '../../components/icons/AddIcon';
import { colors, kinds, pinTitle, sourceKinds } from './boardOptions';
import styles from './VisualBoard.module.css';

export default function PinEditor({ pin, position, heading, subheading, path, members, whiteboard, suggestedColor = 'lavender', onClose, onSaved }) {
    const [kind, setKind] = useState(pin?.kind || 'note');
    const [group, setGroup] = useState(pin?.group ?? heading ?? '');
    const [sources, setSources] = useState(null);
    const [sourceError, setSourceError] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [tasks, setTasks] = useState(() => pin?.tasks || [{ text: '' }]);
    const isSource = sourceKinds.includes(kind);

    useEffect(() => {
        if (pin || !isSource) return;
        const controller = new AbortController();
        api(`${path}/sources/${kind}`, { signal: controller.signal })
            .then(data => { if (!controller.signal.aborted) setSources(data.sources); })
            .catch(err => { if (!controller.signal.aborted) setSourceError(err.message); });
        return () => controller.abort();
    }, [path, pin, kind, isSource]);

    async function submit(event) {
        event.preventDefault();
        const fields = new FormData(event.currentTarget);
        const content = { title: fields.get('title'), body: fields.get('body') || '' };
        if (kind === 'link') content.url = fields.get('url');
        if (kind === 'checklist') {
            content.tasks = tasks.map(({ id, text }) => ({ id, text }));
            content.assigneeIds = fields.getAll('assignee').map(Number);
        }
        const color = fields.get('color');
        const section = { group: group.trim(), subheading: fields.get('subheading')?.trim() || '' };
        setBusy(true);
        setError('');
        try {
            if (pin) {
                await api(`${path}/${pin.id}`, {
                    method: 'PATCH', body: isSource ? { color, ...section } : { color, ...section, content },
                });
            } else {
                await api(path, {
                    method: 'POST',
                    body: { kind, color, ...section, ...position, ...content, sourceId: isSource ? Number(fields.get('source')) : null },
                });
            }
            onSaved();
        } catch (err) {
            setError(err.message);
            setBusy(false);
        }
    }

    return <Modal title={pin ? 'Edit pin' : 'Pin something'} busy={busy} onClose={onClose}>
        <form className={styles.editor} onSubmit={submit}>
            <fieldset disabled={busy}>
                {!pin && <label>Type
                    <select value={kind} onChange={event => {
                        setKind(event.target.value);
                        setSources(null);
                        setSourceError('');
                        setError('');
                    }}>
                        {Object.entries(kinds).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </select>
                </label>}
                {isSource ? pin ? <p>{pinTitle(pin)}</p> : <label>Room item
                    <select key={kind} name="source" defaultValue="" required disabled={!sources?.length}>
                        <option value="" disabled>{!sources ? (sourceError ? 'Could not load items' : 'Loading items…') : sources.length ? 'Choose an item' : 'No items available'}</option>
                        {sources?.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
                    </select>
                    {sourceError && <small role="alert">{sourceError}</small>}
                    {kind === 'file' && <small>Choose a file shared in a room conversation, or use the Link pin type.</small>}
                </label> : <>
                    <label>Title<input name="title" defaultValue={pin?.title} maxLength={150} required /></label>
                    {kind !== 'heading' && <label>Details<textarea name="body" defaultValue={pin?.body} rows={3} maxLength={2000} /></label>}
                    {kind === 'link' && <label>URL<input name="url" type="url" defaultValue={pin?.url} maxLength={1000} required /></label>}
                </>}
                {kind === 'checklist' && <div className={styles.tasksEditor}>
                    {tasks.map((task, index) => <div className={styles.taskEditor} key={task.id || index}>
                        <label>Item {index + 1}<input value={task.text} required maxLength={180} onChange={event =>
                            setTasks(current => current.map((item, i) => i === index ? { ...item, text: event.target.value } : item))} /></label>
                        {tasks.length > 1 && <button type="button" aria-label={`Remove item ${index + 1}`}
                            onClick={() => setTasks(current => current.filter((_, i) => i !== index))}>×</button>}
                    </div>)}
                    <button type="button" disabled={tasks.length >= 12} onClick={() => setTasks(current => [...current, { text: '' }])}><AddIcon size={18} /> Add item</button>
                    <details>
                        <summary>Assign members</summary>
                        <div className={styles.assignees}>
                            {members.map(member => <label key={member.id}>
                                <input type="checkbox" name="assignee" value={member.id} defaultChecked={pin?.assigneeIds?.includes(member.id)} />
                                {member.name}
                            </label>)}
                        </div>
                    </details>
                </div>}
                <label>Heading (group name)<input name="group" value={group} onChange={event => setGroup(event.target.value)}
                    maxLength={60} placeholder="Optional" /></label>
                <label>Subheading<input name="subheading" defaultValue={pin?.subheading ?? subheading ?? ''}
                    disabled={!group.trim()} maxLength={60} placeholder="Optional" /></label>
                <label>Paper color<select name="color" defaultValue={pin?.color || (kind === 'heading' ? 'paper' : suggestedColor)}>
                    {colors.map(([value, label]) => <option key={value} value={value}>{whiteboard && value === 'paper' ? 'Peach' : label}</option>)}
                </select></label>
            </fieldset>
            {error && <p role="alert" className={styles.error}>{error}</p>}
            <button type="submit" className={styles.primary} disabled={busy || (!pin && isSource && !sources?.length)}>
                {busy ? 'Saving…' : pin ? 'Save changes' : 'Pin to board'}
            </button>
        </form>
    </Modal>;
}
