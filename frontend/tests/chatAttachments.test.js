import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_FILE_BYTES, FILE_SIZE_ERROR } from '../src/app/uploadLimits.js';
import { attachmentError, clipboardImage, isChatImage } from '../src/features/messaging/chatAttachments.js';
import { chatKey, clearChatCache, forgetHistory, recentImage, rememberImage } from '../src/features/messaging/chatCache.js';

test('clipboard screenshots work through files or items without intercepting plain text', async () => {
  const text = { kind: 'string', type: 'text/plain' };
  assert.equal(clipboardImage({ items: [text] }), null);
  const png = new File(['screenshot'], 'image.png', { type: 'image/png' });
  assert.equal(clipboardImage({ files: [png], items: [text] }), png);
  const jpg = new File(['photo'], '', { type: 'image/jpeg' });
  const renamed = clipboardImage({ items: [text, { kind: 'file', type: jpg.type, getAsFile: () => jpg }] });
  assert.match(renamed.name, /\.jpg$/);
  assert.equal(renamed.type, jpg.type);
  assert.equal(await renamed.text(), await jpg.text());
  assert.throws(() => clipboardImage({ files: [new File(['x'], 'a.png', { type: 'image/svg+xml' })] }), /PNG or JPEG/);
});

test('pasted images and device files respect the chat file rules', () => {
  assert.ok(isChatImage({ name: 'phone.JPG', mimeType: 'image/jpeg' }));
  assert.ok(isChatImage({ name: 'screen.png' }));
  assert.ok(!isChatImage({ name: 'slides.pdf', mimeType: 'application/pdf' }));
  assert.ok(!isChatImage({ name: 'file.png', mimeType: 'text/html' }));
  assert.equal(attachmentError({ name: 'screen.png', size: MAX_FILE_BYTES }), '');
  assert.equal(attachmentError({ name: 'screen.png', size: MAX_FILE_BYTES + 1 }), FILE_SIZE_ERROR);
  assert.ok(attachmentError({ name: 'empty.png', size: 0 }));
  assert.ok(attachmentError({ name: 'file.svg', size: 10 }));
  assert.equal(attachmentError({ name: 'notes.pdf', size: 12 }), '');
});

test('cached images stay scoped to one chat and clear on access loss or sign-out', t => {
  t.after(clearChatCache);
  const key = chatKey(1, 2, 3);
  const image = new Blob(['image']);
  rememberImage(key, 4, image);
  for (const other of [chatKey(2, 2, 3), chatKey(1, 3, 3), chatKey(1, 2, 4)]) {
    assert.equal(recentImage(other, 4), undefined);
  }
  assert.equal(recentImage(key, 4), image);
  forgetHistory(key);
  assert.equal(recentImage(key, 4), undefined);
  rememberImage(key, 4, image);
  clearChatCache();
  assert.equal(recentImage(key, 4), undefined);
});

test('image cache evicts by bytes, recency, count and expiry', t => {
  t.after(clearChatCache);
  const key = chatKey(1, 2, 3);
  t.mock.method(Date, 'now', () => 10);
  const large = { size: 16 * 1024 * 1024 };
  rememberImage(key, 1, large);
  rememberImage(key, 2, large);
  assert.equal(recentImage(key, 1), large);
  rememberImage(key, 3, { size: 1 });
  assert.equal(recentImage(key, 2), undefined);
  assert.equal(recentImage(key, 1), large);
  for (let i = 4; i < 36; i++) rememberImage(key, i, { size: 1 });
  assert.equal(recentImage(key, 1), undefined);
  assert.ok(recentImage(key, 35));
  Date.now.mock.mockImplementation(() => 300011);
  assert.equal(recentImage(key, 35), undefined);
});
