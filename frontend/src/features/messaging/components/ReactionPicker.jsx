const reactions = [['👍', 'Like'], ['❤️', 'Love'], ['😂', 'Laugh'], ['😮', 'Surprised'], ['😢', 'Sad'], ['🙏', 'Thanks']];

export default function ReactionPicker({ onPick }) {
  return <div className="rm-reaction-picker" role="group" aria-label="Reactions">
    {reactions.map(([emoji, label]) => <button type="button" key={emoji}
      aria-label={`React: ${label}`} onClick={() => onPick(emoji)}>{emoji}</button>)}
  </div>;
}
