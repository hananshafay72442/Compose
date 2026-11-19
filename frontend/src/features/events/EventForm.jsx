import { useState } from 'react';
import { REMINDERS, localDateTime, timeZone } from './eventTime';
import styles from './Events.module.css';

export default function EventForm({ rooms, roomToken, event, draft, onSubmit, onCancel, defaultReminder }) {
    const [values, setValues] = useState({ title: event?.title || '', description: event?.description || '', location: event?.location || '',
        roomToken: event?.roomToken || roomToken || rooms.find(room => room.canCreate)?.token || '', startsAt: event ? localDateTime(event.startsAt) : '', durationMinutes: event?.durationMinutes || 60, reminderMinutes: event?.reminderMinutes ?? '', ...draft, ...(draft ? {startsAt:localDateTime(draft.startsAt),reminderMinutes:draft.reminderMinutes ?? ''} : {}) });
    const [error, setError] = useState('');
    function change(e) { setValues(current => ({ ...current, [e.target.name]: e.target.value })); }
    function submit(e) {
        e.preventDefault(); setError('');
        const date = new Date(values.startsAt);
        if (!Number.isFinite(date.getTime()) || date <= new Date()) { setError('Choose a date and time in the future.'); return; }
        onSubmit({ ...values, startsAt: date.toISOString(), durationMinutes: Number(values.durationMinutes), reminderMinutes: values.reminderMinutes === '' ? null : Number(values.reminderMinutes) });
    }
    return <form className={styles.editor} onSubmit={submit}>
        <div className={styles.sectionHeading}><h2>{event ? 'Edit event' : 'New event'}</h2><button className={styles.quiet} type="button" onClick={onCancel}>Cancel</button></div>
        {error && <p role="alert" className={styles.error}>{error}</p>}
        <label className={styles.field}>Event title<input name="title" value={values.title} onChange={change} required maxLength={120} placeholder="e.g. Sprint planning" autoFocus /></label>
        <label className={styles.field}>Details<textarea name="description" value={values.description} onChange={change} maxLength={3000} rows={3} placeholder="What should your team know?" /></label>
        <div className={styles.formGrid}>
            <label className={styles.field}>Room<select name="roomToken" value={values.roomToken} onChange={change} disabled={Boolean(event || roomToken)} required><option value="">Choose a room</option>{rooms.filter(room => room.canCreate || room.token === values.roomToken).map(room => <option key={room.token} value={room.token}>{room.name}</option>)}</select></label>
            <label className={styles.field}>Date and time<input type="datetime-local" name="startsAt" value={values.startsAt} onChange={change} required min={localDateTime(new Date())} /><small>Entered in {timeZone()}.</small></label>
            <label className={styles.field}>Duration (minutes)<input type="number" name="durationMinutes" value={values.durationMinutes} onChange={change} min="5" max="1440" required /></label>
            {!event && <label className={styles.field}>Your extra reminder<select name="reminderMinutes" value={values.reminderMinutes} onChange={change}><option value="">Use my settings ({defaultReminder} min)</option><option value="0">No extra reminder</option>{REMINDERS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>}
        </div>
        <label className={styles.field}>Location or meeting link<input name="location" value={values.location} onChange={change} maxLength={300} placeholder="Optional" /></label>
        <p className={styles.muted}>Shared with this room. Everyone gets a one-hour inbox notice.</p>
        <button className={styles.primary} type="submit">{event ? 'Save changes' : 'Create event'}</button>
    </form>;
}
