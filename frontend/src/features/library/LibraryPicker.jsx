import { useState } from 'react';
import Modal from '../../components/Modal';
import LibraryIcon from './LibraryIcon';
import styles from './ResourceLibrary.module.css';

export default function LibraryPicker({ label, value, options, onChange, icon }) {
    const [open, setOpen] = useState(false);
    const selected = options.find(option => option.value === value);
    return <>
        <button type="button" className={styles.pickerButton} aria-label={`${label}: ${selected?.label}`} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}>
            {icon && <LibraryIcon name={icon} size={16} />}<span>{selected?.label}</span><LibraryIcon name="down" size={13} />
        </button>
        {open && <Modal title={label} focusField={false} onClose={() => setOpen(false)}>
            <div className={styles.pickerOptions}>{options.map(option => <button type="button" key={option.value} aria-pressed={value === option.value} onClick={() => { onChange(option.value); setOpen(false); }}>
                {option.icon && <LibraryIcon name={option.icon} size={22} />}<span><strong>{option.label}</strong>{option.description && <small>{option.description}</small>}</span>
                {value === option.value && <LibraryIcon name="check" size={20} />}
            </button>)}</div>
        </Modal>}
    </>;
}
