import { useLayoutEffect, useRef } from "react";
import MessageItem from "./MessageItem";
import MessageAvatar from "./MessageAvatar";
import MessageText from "./MessageText";
import ReplyPreview from "./ReplyPreview";
import Skeleton from "../../../components/Skeleton";

export default function MessageList({
  messages, pending, loading, error, userId, currentUserName, onRetry, canRetry, onOpenMenu, onDownload,
}) {
  const list = useRef(null);
  const newestId = messages.at(-1)?.id;
  const oldestId = messages[0]?.id;
  const previous = useRef({ newestId: null, oldestId: null, height: 0, pending: 0 });
  const nearBottom = useRef(true);
  useLayoutEffect(() => {
    const element = list.current;
    const observer = new ResizeObserver(() => {
      if (nearBottom.current) element.scrollTop = element.scrollHeight;
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => {
    const element = list.current;
    const old = previous.current;
    const prepended = old.oldestId && oldestId < old.oldestId;
    if (prepended) element.scrollTop += element.scrollHeight - old.height;
    else if (nearBottom.current || pending.length > old.pending) element.scrollTop = element.scrollHeight;
    previous.current = { newestId, oldestId, height: element.scrollHeight, pending: pending.length };
  }, [newestId, oldestId, pending.length]);

  return (
    <div className="rm-timeline" ref={list} onScroll={() => {
      const element = list.current;
      nearBottom.current = element.scrollHeight - element.scrollTop - element.clientHeight < 80;
    }} role="log" aria-label="Room messages">
      {messages.length === 0 && pending.length === 0 && !error && (
        <div className="rm-empty">
          {loading ? <Skeleton kind="messages" /> : (
            <>
              <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor"
                strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M5 4h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H9l-5 4v-4a2 2 0 0 1-1-2V6a2 2 0 0 1 2-2Z" />
                <path d="M8 9h8M8 12.5h5" />
              </svg>
              <strong>No messages yet</strong>
              <p>Start the conversation with a message.</p>
            </>
          )}
        </div>
      )}
      <ol className="rm-message-list">
        {messages.map((message) => (
          <MessageItem key={message.id} {...{ message, userId, currentUserName, onOpenMenu, onDownload }} />
        ))}
        {pending.map(({ clientId, body, state, context = {}, error: sendError }) => (
          <li className="rm-message rm-message--mine" key={clientId}>
            <MessageAvatar name={currentUserName} />
            <div className="rm-message-content">
              <div className="rm-message-meta">
                <strong>You</strong>
                <span>{state === "sending" ? "Sending…" : "Send failed"}</span>
                {state === "failed" && canRetry && (
                  <button type="button" className="rm-text-button"
                    onClick={() => onRetry(body, clientId)}>Retry</button>
                )}
              </div>
              <div className="rm-bubble"><ReplyPreview reply={context.replyTo} /><MessageText body={body} mentions={context.mentions} userId={userId} /></div>
              {sendError && <small className="rm-send-error">{sendError}</small>}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
