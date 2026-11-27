import { useRef, useState } from 'react';

export const uploadAccept = '.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.csv,.png,.jpg,.jpeg';
export function uploadError(files) {
    if (files.length !== 1) return 'Choose one file per resource.';
    const file = files[0];
    const extension = file.name.includes('.') ? `.${file.name.split('.').at(-1).toLowerCase()}` : '';
    if (!uploadAccept.split(',').includes(extension)) return 'Choose a PDF, Office document, text file, CSV, PNG or JPEG image.';
    if (!file.size) return 'This file is empty. Choose another file.';
    if (file.size > 10 * 1024 * 1024) return 'Files must be 10 MB or smaller.';
    return '';
}

export default function useLibraryFileDrop(onFiles, disabled = false) {
    const depth = useRef(0);
    const [dragging, setDragging] = useState(false);
    const hasFiles = event => Array.from(event.dataTransfer.types).includes('Files');
    return { dragging: dragging && !disabled, dropHandlers: {
        onDragEnter(event) {
            if (!hasFiles(event)) return;
            event.preventDefault(); event.stopPropagation(); depth.current += 1;
            if (!disabled) setDragging(true);
        },
        onDragOver(event) {
            if (!hasFiles(event)) return;
            event.preventDefault(); event.stopPropagation(); event.dataTransfer.dropEffect = disabled ? 'none' : 'copy';
        },
        onDragLeave(event) {
            event.stopPropagation(); depth.current = Math.max(0, depth.current - 1);
            if (!depth.current) setDragging(false);
        },
        onDrop(event) {
            if (!hasFiles(event)) return;
            event.preventDefault(); event.stopPropagation(); depth.current = 0; setDragging(false);
            if (!disabled) onFiles(Array.from(event.dataTransfer.files));
        },
    } };
}
