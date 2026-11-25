import sheet from './portraits.webp';
import styles from './ProfileAvatar.module.css';

export default function ProfileAvatar({ avatar, name = '', className = '' }) {
    const index = /^portrait-[1-9]$/.test(avatar || '') ? Number(avatar.slice(9)) - 1 : -1;
    const initials = name.trim().split(/\s+/).filter(Boolean).slice(0, 2)
        .map(word => Array.from(word)[0]).join('').toLocaleUpperCase() || '?';
    return <span className={`${styles.avatar} ${className}`} aria-hidden="true" style={index < 0 ? undefined : {
        backgroundImage: `url(${sheet})`, backgroundSize: '300% 300%',
        backgroundPosition: `${index % 3 * 50}% ${Math.floor(index / 3) * 50}%`,
    }}>{index < 0 ? initials : null}</span>;
}
