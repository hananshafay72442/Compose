import Modal from '../../../components/Modal';

const examples = [
  ['Bold', '**text** or *text*'], ['Italic', '__text__ or _text_'],
  ['Strikethrough', '~~text~~ or ~text~'], ['Inline code', '`code`'],
  ['Code block', '```\ncode here\n```'], ['Heading', '# Heading\n## Smaller heading'],
  ['Quote', '> Quoted text'], ['Bulleted list', '- First item\n- Second item'],
  ['Numbered list', '1. First item\n2. Second item'], ['Checklist', '- [ ] To do\n- [x] Finished'],
  ['Link', '[Compose](https://createcompose.com)'], ['Divider', '---'],
];

export default function MessageFormattingGuide({ onClose }) {
  return <Modal title="Message formatting" onClose={onClose} focusField={false}>
    <div className="rm-format-guide">
      <p>Type these shortcuts in your message. Use Preview to check it before sending.</p>
      <dl>{examples.map(([label, text]) => <div key={label}><dt>{label}</dt><dd><code>{text}</code></dd></div>)}</dl>
      <p>Headings use 1–6 # symbols. Start quotes and list items on a new line, followed by a space. Put a backslash before a symbol to show it as ordinary text.</p>
      <p>Select text and press Ctrl / ⌘ + B for bold, or Ctrl / ⌘ + I for italic.</p>
    </div>
  </Modal>;
}
