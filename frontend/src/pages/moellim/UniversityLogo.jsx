import { useState } from 'react';
import styles from './UniversityConnect.module.css';

export default function UniversityLogo({ institution, large = false }) {
    const [failedSource, setFailedSource] = useState('');
    const source = institution.logo;
    const initials = institution.id === 'other-canvas' ? '+' : institution.name.split(' ')
        .filter(word => !['of', 'the', 'and'].includes(word.toLowerCase())).slice(0, 2).map(word => word[0]).join('');
    return <span className={styles.logo} data-large={large} aria-hidden="true"
        style={institution.logoBackground ? { backgroundColor: institution.logoBackground } : undefined}>
        {source && source !== failedSource ? <img src={source} alt="" width="64" height="64"
            loading={large ? 'eager' : 'lazy'} decoding="async" onError={() => setFailedSource(source)} /> : initials}
    </span>;
}
