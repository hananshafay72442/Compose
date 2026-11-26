import { roomType } from './roomPictures';
import RoomGlyph from './RoomGlyph';
import styles from './RoomPicture.module.css';
const glyphs = ['general', 'university', 'project', 'study', 'community', 'music', 'code', 'coffee', 'compass'];

export default function RoomPicture({ avatar, preset = 'general', className = '' }) {
    const picture = /^room-[1-9]$/.test(avatar || '') ? avatar : roomType(preset).picture;
    const type = glyphs[Number(picture.slice(5)) - 1];
    return <span className={`${styles.picture} ${className}`} aria-hidden="true" data-glyph={type}>
        <RoomGlyph type={type} />
    </span>;
}
