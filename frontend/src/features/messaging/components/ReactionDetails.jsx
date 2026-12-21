import { useEffect, useState } from 'react';
import { api } from '../../../api';
import Modal from '../../../components/Modal';
import MessageAvatar from './MessageAvatar';
import ReactionPicker from './ReactionPicker';

export default function ReactionDetails({ message, userId, onReact, onClose }) {
  const [people, setPeople] = useState(null);
  const [filter, setFilter] = useState(null);
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const path = `/rooms/${message.roomId}/groups/${message.groupId}/messages/${message.id}/reactions`;
  // Room refreshes replace message objects. Only refetch when the summary changes.
  const summary = JSON.stringify(message.reactions);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    api(path, { signal }).then(data => {
      if (!signal.aborted) { setPeople(data.reactions); setError(''); }
    }).catch(err => { if (!signal.aborted) setError(err.message); });
    return () => controller.abort();
  }, [path, summary, attempt]);

  const counts = new Map();
  for (const { emoji } of people || []) counts.set(emoji, (counts.get(emoji) || 0) + 1);
  const total = people?.length ?? message.reactions.reduce((sum, r) => sum + r.count, 0);
  const active = counts.size > 1 && counts.has(filter) ? filter : null;
  const visible = active ? people.filter(person => person.emoji === active) : people;

  function choose(emoji) {
    onReact(message, emoji);
    onClose();
  }

  return <Modal className="rm-reaction-details" title={`${total} ${total === 1 ? 'reaction' : 'reactions'}`} onClose={onClose}>
    {error ? <div className="rm-reaction-status" role="alert">{error}
      <button type="button" onClick={() => { setError(''); setAttempt(value => value + 1); }}>Retry</button>
    </div> : !people ? <p className="rm-reaction-status" role="status">Loading reactions…</p>
      : !total ? <p className="rm-reaction-status" role="status">No reactions left.</p> : <>
        <div className="rm-reaction-filters" role="group" aria-label="Filter reactions">
          {onReact && <button type="button" aria-label="Add or change reaction" aria-expanded={picking}
            onClick={() => setPicking(value => !value)}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
              <path d="M21 11a9 9 0 1 1-8-8M8 14a4.6 4.6 0 0 0 8 0M8.5 9h.01M14.5 9h.01M19 2v6m-3-3h6" />
            </svg>
          </button>}
          {counts.size > 1 && <button type="button" aria-pressed={!active} onClick={() => setFilter(null)}>All {total}</button>}
          {[...counts].map(([emoji, count]) => <button type="button" key={emoji} aria-pressed={counts.size === 1 || active === emoji}
            onClick={() => setFilter(emoji)}><span>{emoji}</span>{count}</button>)}
        </div>
        {picking && onReact && <ReactionPicker onPick={choose} />}
        <ul className="rm-reaction-people" key={active || 'all'}>
          {visible.map(person => {
            const mine = person.userId === userId;
            const content = <>
              <MessageAvatar avatar={person.avatar} name={person.name} />
              <span className="rm-reactor-name"><strong>{mine ? 'You' : person.name}</strong>
                {mine && onReact && <small>Click to remove</small>}</span>
              <span className="rm-reactor-emoji">{person.emoji}</span>
            </>;
            return <li key={person.userId}>{mine && onReact
              ? <button type="button" onClick={() => choose(null)}>{content}</button>
              : <div>{content}</div>}</li>;
          })}
        </ul>
      </>}
  </Modal>;
}
