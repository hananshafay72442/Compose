import {convert} from './convert.js';

// Keep the UnicodeMath parser's globals, and potentially slow input, off the UI thread.
self.onmessage = ({data}) => {
  try {
    const xml = convert(data);
    self.postMessage(xml.length <= 150000 ? xml : null);
  } catch {
    self.postMessage(null);
  }
};
