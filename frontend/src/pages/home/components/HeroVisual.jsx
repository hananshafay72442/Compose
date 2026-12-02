import { useState } from 'react';
import RoomBuilders from './RoomBuilders';
import styles from './Hero.module.css';

const tools = [
    { key: 'video', title: 'Video Workbench' },
    { key: 'board', title: 'Visual Board' },
    { key: 'discussion', title: 'Group conversations' },
];

export default function HeroVisual() {
    const [active, setActive] = useState(null);

    return (
        <div className={styles.visual} data-active-tool={active}
            role="group" aria-label="Explore the illustrated workspace"
            onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setActive(null); }}
            onKeyDown={event => { if (event.key === 'Escape') setActive(null); }}>
            <RoomBuilders />
            {tools.map(({ key, title }) => (
                <button key={key} type="button" className={styles.spot} data-tool={key}
                    aria-label={title} aria-pressed={active === key}
                    onClick={() => setActive(current => current === key ? null : key)}>
                    <span aria-hidden="true">{title}</span>
                </button>
            ))}
        </div>
    );
}
