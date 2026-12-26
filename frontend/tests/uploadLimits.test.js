import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_FILE_BYTES, FILE_SIZE_LABEL, FILE_SIZE_ERROR } from '../src/app/uploadLimits.js';
import { uploadError } from '../src/features/library/useLibraryFileDrop.js';

test('the shared 25 MB per-file limit includes the exact boundary', () => {
    const limit = 25 * 1024 * 1024;
    assert.equal(MAX_FILE_BYTES, limit);
    assert.equal(FILE_SIZE_LABEL, '25 MB');
    assert.equal(uploadError({ name: 'slides.pdf', size: limit }), '');
    assert.equal(uploadError({ name: 'slides.pdf', size: limit + 1 }), FILE_SIZE_ERROR);
    assert.match(FILE_SIZE_ERROR, /25 MB/);
    assert.ok(uploadError({ name: 'slides.pdf', size: 0 }));
    assert.ok(uploadError({ name: 'slides.exe', size: 12 }));
});
