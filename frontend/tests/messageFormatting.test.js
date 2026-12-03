import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseMessage, parseMessageInline, messagePlainText, messageUrl } from '../src/features/messaging/messageFormatting.js';
import { selectedMentions } from '../src/features/messaging/mentions.js';
const types = nodes => nodes.flatMap(n => [n.type, ...types(n.children || []), ...types(n.items?.flatMap(i => i.children) || [])]);

test('supports double and WhatsApp single markers, including nested emphasis', () => {
  const nodes = parseMessageInline('**bold** __italic__ ~~removed~~ *bold* _italic_ ~removed~');
  assert.deepEqual(nodes.filter(n => n.type !== 'text').map(n => n.type), ['strong', 'em', 'del', 'strong', 'em', 'del']);
  assert.deepEqual(types(parseMessage('**bold _italic_**')), ['paragraph', 'strong', 'text', 'em', 'text']);
  assert.equal(messagePlainText('***both***'), 'both');
});
test('code stays literal, including code inside bold and unclosed fences', () => {
  assert.deepEqual(parseMessageInline('`**literal**`'), [{ type: 'code', value: '**literal**' }]);
  assert.deepEqual(parseMessageInline('```monospace```'), [{ type: 'code', value: 'monospace' }]);
  assert.deepEqual(parseMessage('```js\n# literal\n**literal**\n```'), [{ type: 'pre', language: 'js', value: '# literal\n**literal**' }]);
  assert.deepEqual(parseMessageInline('**bold `literal **` end**')[0].children.map(n => n.type), ['text', 'code', 'text']);
  assert.equal(parseMessage('```\nunclosed\n# still code')[0].value, 'unclosed\n# still code');
});
test('headings, quotes, ordered/nested lists, checklists and dividers render as blocks', () => {
  const b = parseMessage('# Title\n## Smaller\n\n> quoted\n> second line\n\n3. Three\n4. Four\n\n- [ ] To do\n- [x] Done\n  - Nested\n\n---');
  assert.deepEqual(b.map(n => n.type), ['heading', 'heading', 'quote', 'ol', 'ul', 'rule']);
  assert.equal(b[2].children[0].children[0].value, 'quoted\nsecond line');
  assert.equal(b[3].start, 3);
  assert.deepEqual(b[4].items.map(i => i.checked), [false, true]);
  assert.equal(b[4].items[1].children[1].type, 'ul');
  assert.equal(parseMessage('###### Smallest')[0].level, 6);
  assert.equal(parseMessage('#nospace')[0].type, 'paragraph');
});
test('plain words, escaped symbols, line breaks and unfinished markers remain readable', () => {
  const plain = 'file_name_here costs 2 * 3.\nC# and email@example.com';
  assert.equal(messagePlainText(plain), plain);
  assert.equal(messagePlainText('\\*literal\\* and \\# heading'), '*literal* and # heading');
  assert.equal(messagePlainText('**unfinished'), '**unfinished');
  assert.equal(messagePlainText('hello\r\nworld'), 'hello\nworld');
});
test('only HTTP(S) links become links; HTML and image markup never create elements', () => {
  for (const url of ['javascript:alert(1)', 'data:text/html,bad', 'vbscript:bad', 'https://a.test/\u0000bad', '//example.com', 'https://a.test/\nbad']) assert.equal(messageUrl(url), null, url);
  const safe = parseMessageInline('[**Compose**](https://example.com/a_(b))');
  assert.equal(safe[0].type, 'link');assert.equal(safe[0].href, 'https://example.com/a_(b)');
  assert.equal(parseMessageInline('Visit https://example.com/some_path?q=1.')[1].href, 'https://example.com/some_path?q=1');
  const dangerous = '<script>alert(1)</script> [bad](javascript:alert(1)) ![image](https://example.com/a.png)';
  assert.ok(types(parseMessage(dangerous)).every(t => !['html', 'image', 'script'].includes(t)));
  assert.equal(messagePlainText(dangerous), dangerous);
});
test('formatted mentions persist while code examples, partial names and split names do not tag', () => {
  const members = [{ id: 2, name: 'Hanan Shafay' }, { id: 3, name: 'Ali (CS)' }];
  for (const v of ['**@Hanan Shafay**', '__@Hanan Shafay__', '> _@Hanan Shafay_', '- **@Hanan Shafay**', '@Hanan Shafay!']) assert.deepEqual(selectedMentions(v, members), [{ userId: 2, name: 'Hanan Shafay' }], v);
  for (const v of ['`**@Hanan Shafay**`', '```\n@Hanan Shafay\n```', 'email@Hanan Shafay', '@Hanan ShafayExtra', '@Hanan **Shafay**']) assert.deepEqual(selectedMentions(v, members), [], v);
  assert.deepEqual(selectedMentions('**@Ali (CS)**', members), [{ userId: 3, name: 'Ali (CS)' }]);
});
test('reply and search previews remove syntax without losing message content', () => {
  assert.equal(messagePlainText('# Plan\n\n> **Read this**\n\n- _First_\n- [x] `Second`'), 'Plan\nRead this\nFirst\nSecond');
  assert.equal(messagePlainText('hello [team](https://example.com)'), 'hello team');
});
test('deep or incomplete input stays bounded at the existing message length limit', () => {
  for (const s of ['*'.repeat(2000), '> '.repeat(999), '[a]('.repeat(400), '**_~'.repeat(500), '- item\n'.repeat(250)]) {
    assert.ok(parseMessage(s).length <= 2000);assert.ok(messagePlainText(s).length <= s.length);
  }
});
