import { useId } from 'react';
import artwork from '../assets/images/empty-state-art.svg?raw';

// Inline only our bundled SVG: external img documents cannot inherit palette
// custom properties. Unique gradient IDs also allow multiple instances.
export default function RoomIllustration({ className }) {
    const id = useId();
    const svg = artwork.replaceAll('room-wall', id + '-room-wall')
        .replaceAll('room-door', id + '-room-door');
    return <div className={className} aria-hidden="true"
        dangerouslySetInnerHTML={{ __html: svg }} />;
}
