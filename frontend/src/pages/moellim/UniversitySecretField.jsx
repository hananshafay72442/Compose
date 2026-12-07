import { useId } from 'react';
import styles from './UniversityConnect.module.css';

export default function UniversitySecretField({ label, name, maxLength, autoComplete, visible, onToggle, disabled }) {
    const id = useId();
    const secretName = name === 'token' ? 'access token' : 'password';
    return <div className={styles.secretField}>
        <label htmlFor={id}>{label}</label>
        <div className={styles.secretControl}>
            <input id={id} name={name} type={visible ? 'text' : 'password'} required maxLength={maxLength}
                autoComplete={autoComplete} autoCapitalize="none" autoCorrect="off" spellCheck={false} disabled={disabled} />
            <button type="button" className={styles.secretToggle} disabled={disabled} aria-controls={id}
                aria-label={(visible ? 'Hide ' : 'Show ') + secretName} aria-pressed={visible} onClick={onToggle}>
                {visible ? 'Hide' : 'Show'}
            </button>
        </div>
    </div>;
}
