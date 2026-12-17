import { useId } from 'react';
import styles from './Deadlines.module.css';

export default function DeadlineOptions({ values, onChange, disabled }) {
    const hint = useId();
    return <div className={styles.options}>
        <div>
            <label><input type="checkbox" name="dateOnly" checked={values.dateOnly} disabled={disabled}
                onChange={e => onChange('dateOnly', e.target.checked)} /> Date only (all day)</label>
            <label><input type="checkbox" name="isEvent" checked={values.isEvent} disabled={disabled}
                aria-describedby={hint} onChange={e => onChange('isEvent', e.target.checked)} /> Event</label>
        </div>
        <p id={hint}>Events never show as overdue. Find past events in Completed.</p>
    </div>;
}
