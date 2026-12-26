import { useRef, useState } from 'react';
import { MAX_FILE_BYTES, FILE_SIZE_ERROR } from '../../app/uploadLimits.js';

const fileExtensions = new Set(
    ('pdf doc docx ppt pptx xls xlsx txt csv png jpg jpeg '
        + 'c cc cpp cxx h hh hpp hxx py js mjs cjs jsx ts tsx java cs go rs rb swift kt kts sql asm s inc sh css html htm json xml yaml yml').split(' '),
);
export const uploadAccept = Array.from(fileExtensions, extension => '.' + extension).join(',');

export function uploadError(file) {
    const dot = file.name.lastIndexOf('.');
    if (dot < 0 || !fileExtensions.has(file.name.slice(dot + 1).toLowerCase())) {
        return 'Choose a supported code, PDF, Office, text, CSV, PNG or JPEG file.';
    }
    if (!file.size) return 'This file is empty. Choose another file.';
    if (file.size > MAX_FILE_BYTES) return FILE_SIZE_ERROR;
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
