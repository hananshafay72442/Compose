import { useEffect, useState } from 'react';
import { api } from '../../../api';
import Modal from '../../../components/Modal';
import { messagePlainText } from '../messageFormatting';
import MessageAvatar from './MessageAvatar';

const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export default function SeenByDialog({ message, onClose }) {
  const [people, setPeople] = useState(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const path = `/rooms/${message.roomId}/groups/${message.groupId}/messages/${message.id}/seen`;
  const preview = messagePlainText(message.body) || message.attachment?.name || message.source?.title || 'Shared item';

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    // Coalesce a burst of readers while the sheet is open.
    const timer = setTimeout(() => {
      api(path, { signal }).then(data => {
        if (!signal.aborted) { setPeople(data.readers); setError(''); }
      }).catch(err => { if (!signal.aborted) setError(err.message); });
    }, message.seenVersion ? 220 : 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [path, attempt, message.seen, message.seenVersion]);

  return <Modal className="rm-reaction-details rm-seen-details" title="Seen by" onClose={onClose}>
    <div className="rm-seen-preview">
      <p>{preview}</p>
      <time dateTime={message.createdAt}>Sent {dateTime.format(new Date(message.createdAt))}</time>
    </div>
    {error ? <div className="rm-reaction-status" role="alert">{error}
      <button type="button" onClick={() => { setError(''); setAttempt(value => value + 1); }}>Retry</button>
    </div> : people === null ? <p className="rm-reaction-status" role="status">Loading readers…</p>
      : !people.length ? <p className="rm-reaction-status" role="status">No views recorded yet.</p>
      : <>
        <div className="rm-seen-heading"><strong>{people.length} {people.length === 1 ? 'reader' : 'readers'}</strong><span>First seen</span></div>
        <ul className="rm-reaction-people rm-seen-people">
          {people.map(person => <li key={person.userId}><div>
            <MessageAvatar avatar={person.avatar} name={person.name} />
            <strong className="rm-reactor-name">{person.name}</strong>
            <time dateTime={person.seenAt}>{dateTime.format(new Date(person.seenAt))}</time>
          </div></li>)}
        </ul>
      </>}
  </Modal>;
}
