import { useId } from 'react';
import styles from './RoomIllustration.module.css';
import artwork from '../assets/images/empty-state-art.svg?raw';

// Inline only our bundled SVG: external img documents cannot inherit palette
// custom properties. Unique gradient IDs also allow multiple instances.
export default function RoomIllustration({ className = '', animated = false }) {
    const id = useId();
    const svg = artwork.replaceAll('room-wall', id + '-room-wall')
        .replaceAll('room-door', id + '-room-door');
    return <div className={`${className} ${animated ? styles.animated : ''}`} aria-hidden="true"
        dangerouslySetInnerHTML={{ __html: svg }} />;
}
