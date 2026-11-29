import { deadlineCountdown } from './deadlinePresentation';
import styles from './DeadlineCountdown.module.css';

export default function DeadlineCountdown({ remaining, completed = false }) {
    const { state, text, label } = deadlineCountdown(remaining, completed);
    return <span className={styles.countdown} data-state={state} role={label ? 'timer' : undefined} aria-label={label}>
        <svg viewBox="0 0 16 16" aria-hidden="true">
            {state === 'completed' ? <path d="m4 8 2.5 2.5L12 5" /> : <>
                <circle cx="8" cy="8" r="5.75" />
                {state === 'overdue' ? <path d="M8 4.7v3.7m0 2.8h.01" /> : <path d="M8 4.5V8l2.2 1.3" />}
            </>}
        </svg>
        <span aria-hidden={label ? true : undefined}>{text}</span>
    </span>;
}
