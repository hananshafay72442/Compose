import { MAX_FILE_BYTES, FILE_SIZE_ERROR } from '../../app/uploadLimits.js';

export const chatExtensions = ['pdf', 'doc', 'docx', 'ppt', 'pptx', 'xls', 'xlsx', 'txt', 'csv', 'png', 'jpg', 'jpeg'];

export function isChatImage(file) {
  return /\.(png|jpe?g)$/i.test(file?.name) && (!file.mimeType || ['image/png', 'image/jpeg'].includes(file.mimeType));
}

export function attachmentError(file) {
  if (!file.name.includes('.') || !chatExtensions.includes(file.name.split('.').at(-1).toLowerCase())) {
    return 'This file type is not allowed.';
  }
  if (!file.size) return 'The file is empty.';
  return file.size > MAX_FILE_BYTES ? FILE_SIZE_ERROR : '';
}

// A screenshot can arrive as a nameless file, alongside a text or HTML representation.
export function clipboardImage(data) {
  const file = Array.from(data?.files || []).find(item => item.type.startsWith('image/'))
    || Array.from(data?.items || []).find(item => item.kind === 'file' && item.type.startsWith('image/'))?.getAsFile();
  if (!file) return null;
  const png = file.type === 'image/png';
  if (!png && file.type !== 'image/jpeg') throw new Error('Paste a PNG or JPEG image.');
  if (png ? /\.png$/i.test(file.name) : /\.jpe?g$/i.test(file.name)) return file;
  return new File([file], `Screenshot-${Date.now()}.${png ? 'png' : 'jpg'}`, { type: file.type });
}
