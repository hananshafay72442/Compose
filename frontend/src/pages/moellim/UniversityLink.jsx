import styles from './UniversityConnect.module.css';

export default function UniversityLink({ href, children, inline = false }) {
    return <a className={inline ? styles.inlineLink : styles.portalLink} href={href} target="_blank" rel="noopener noreferrer">
        <span>{children}</span>
        <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M11.5 3.5h5v5m-.5-4.5-8 8M8 4H4a1 1 0 0 0-1 1v11a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1v-4" />
        </svg>
        <span className={styles.srOnly}> (opens in a new tab)</span>
    </a>;
}
