import sheet from './room-pictures.webp';
import { roomType } from './roomPictures';
import styles from './RoomPicture.module.css';

export default function RoomPicture({ avatar, preset = 'general', className = '' }) {
    const picture = /^room-[1-9]$/.test(avatar || '') ? avatar : roomType(preset).picture;
    const index = Number(picture.slice(5)) - 1;
    return <span className={`${styles.picture} ${className}`} aria-hidden="true" style={{
        backgroundImage: `url(${sheet})`, backgroundSize: '300% 300%',
        backgroundPosition: `${index % 3 * 50}% ${Math.floor(index / 3) * 50}%`,
    }} />;
}
