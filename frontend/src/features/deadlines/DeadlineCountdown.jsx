import { deadlineCountdown, deadlineLabels } from './deadlinePresentation';
import styles from './DeadlineCountdown.module.css';

export default function DeadlineCountdown({ remaining, state, dateOnly = false, daysRemaining = 0 }) {
    if (state === 'past') return <span className={styles.status}>{deadlineLabels.past}</span>;
    if (state === 'overdue' || state === 'completed') {
        return <span className={styles.status}>
            <svg viewBox="0 0 16 16" aria-hidden="true">
                <circle cx="8" cy="8" r="5.75" />
                {state === 'completed' ? <path d="m5.4 8 1.8 1.8 3.4-3.4" /> : <path d="M8 4.7v3.7m0 2.8h.01" />}
            </svg>
            {deadlineLabels[state]}
        </span>;
    }

    if (dateOnly) {
        if (daysRemaining === 0) {
            return <span className={styles.status} role="timer" aria-label="Due today">Today</span>;
        }
        const label = daysRemaining === 1 ? '1 day until due date' : `${daysRemaining} days until due date`;
        return <span className={styles.dayCountdown} role="timer" aria-label={label}>
            <b>{String(daysRemaining).padStart(2, '0')}</b>
            <small>{daysRemaining === 1 ? 'Day left' : 'Days left'}</small>
        </span>;
    }

    const units = deadlineCountdown(remaining);
    const label = units.filter(({ value }) => value > 0)
        .map(({ unit, value }) => `${value} ${unit}${value === 1 ? '' : 's'}`).join(', ') + ' left';
    return <span className={styles.countdown} role="timer" aria-label={label}>
        {units.map(({ unit, value, short }) => <span className={styles.unit} key={unit} aria-hidden="true">
            <b>{String(value).padStart(2, '0')}</b>
            <small>{short}</small>
        </span>)}
    </span>;
}
