import {parseTable} from './documentTables.js';
import {formattedRuns, splitLines} from './documentFormatting.js';
import {appendRuns} from './richDocumentText.js';
import mathStyles from '../equations/equations.css?inline';

export async function printDocument(popup, current, blocks) {
  popup.opener = null;
  const doc = popup.document, pending = [];
  doc.title = current.title;
  const style = doc.createElement('style');
  style.textContent = mathStyles + 'body{font:11pt Arial,sans-serif;max-width:760px;margin:30px auto;padding:20px;color:#111}h1{font-size:24pt}h2{font-size:17pt}p,li{white-space:pre-wrap;line-height:1.5}table{border-collapse:collapse;width:100%}td,th{border:1px solid #999;padding:8px}@media print{body{margin:0;padding:0}span{-webkit-print-color-adjust:exact;print-color-adjust:exact}[data-equation]{overflow:visible}}';
  doc.head.append(style);
  const title = doc.createElement('h1');
  title.textContent = current.title;
  doc.body.append(title);
  if (current.topic) {
    const topic = doc.createElement('p');
    topic.textContent = current.topic;
    doc.body.append(topic);
  }
  for (const block of blocks) {
    if (block.kind === 'table') {
      const table = doc.createElement('table');
      for (const [i, values] of parseTable(block.text).entries()) {
        const row = table.insertRow();
        for (const text of values) {
          const cell = doc.createElement(i ? 'td' : 'th');
          pending.push(...appendRuns(cell, [{text}]));
          row.append(cell);
        }
      }
      doc.body.append(table);
    } else if (block.kind === 'list') {
      const list = doc.createElement('ul');
      for (const line of splitLines(block).filter(line => line.length)) {
        const item = doc.createElement('li');
        pending.push(...appendRuns(item, line));
        list.append(item);
      }
      list.style.textAlign = block.align || 'left';
      doc.body.append(list);
    } else {
      const p = doc.createElement(block.kind === 'heading' ? 'h2' : 'p');
      pending.push(...appendRuns(p, formattedRuns(block)));
      p.style.textAlign = block.align || 'left';
      doc.body.append(p);
    }
  }
  await Promise.all(pending);
  await doc.fonts.ready;
  if (!popup.closed) {
    popup.focus();
    popup.print();
  }
}
