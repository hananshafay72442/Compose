import { FILE_SIZE_LABEL } from '../../app/uploadLimits.js';
import { useRef } from 'react';
import LibraryIcon, { ResourcePicture } from './LibraryIcon';
import useLibraryFileDrop, { uploadAccept } from './useLibraryFileDrop';
import styles from './ResourceLibrary.module.css';

export default function LibraryUpload({ file, onFiles, disabled = false }) {
    const input = useRef(null);
    const { dragging, dropHandlers } = useLibraryFileDrop(onFiles, disabled);
    return <div className={styles.uploadField} data-dragging={dragging} {...dropHandlers}>
        <input ref={input} hidden type="file" accept={uploadAccept} disabled={disabled} aria-label="Choose resource file" onChange={event => { if (event.target.files.length) onFiles(Array.from(event.target.files)); event.target.value = ''; }} />
        {file ? <><ResourcePicture resource={{ kind: 'file', fileName: file.name }} /><div><strong>{file.name}</strong><span>{file.size >= 1024 * 1024 ? `${(file.size / (1024 * 1024)).toFixed(1)} MB` : `${Math.ceil(file.size / 1024)} KB`} · Ready to upload</span></div></> : <><LibraryIcon name="upload" size={28} /><div><strong>Drop a file here</strong><span>Code, PDF, Office, text or images · Up to {FILE_SIZE_LABEL}</span></div></>}
        <button type="button" disabled={disabled} onClick={() => input.current.click()}>{file ? 'Change file' : 'Choose file'}</button>
        {dragging && <span className={styles.dropMessage} aria-hidden="true">Drop to {file ? 'replace' : 'choose'} file</span>}
    </div>;
}
