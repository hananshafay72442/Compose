import RoomPicture from './RoomPicture';
import { roomPictures } from './roomPictures';
import styles from './RoomPicture.module.css';

export default function RoomPicturePicker({ value, preset, onChange, disabled = false }) {
    return <fieldset className={styles.picker} disabled={disabled}><legend>Room picture</legend>
        <label className={styles.defaultChoice}><input type="radio" name="roomPicture" checked={!value} onChange={() => onChange(null)} />
            <RoomPicture preset={preset} /><span>Use the room type’s default</span></label>
        <div className={styles.options}>{roomPictures.map(picture => <label key={picture.id} title={picture.label}>
            <input type="radio" name="roomPicture" aria-label={picture.label} checked={value === picture.id} onChange={() => onChange(picture.id)} />
            <RoomPicture avatar={picture.id} />
        </label>)}</div>
    </fieldset>;
}
