import { Fragment, useLayoutEffect, useRef } from "react";
import MessageItem from "./MessageItem";
import { dayLabel, followsMessage } from "../messageTimeline";
import { useVisibleMessages } from "../hooks/useVisibleMessages";
import MessageText from "./MessageText";
import ReplyPreview from "./ReplyPreview";
import MessageHistoryLoading from "./MessageHistoryLoading";

export default function MessageList({
  messages, pending, loading, error, userId, onSeen, onShowSeen, onRetry, canSend, onOpenMenu, onDownload, onReply, onJump, onShowReactions,
  hasMore, loadingOlder, onLoadOlder, selection, onSelect, selectionDisabled, jumpToId, jumpRequest,
}) {
  const list = useRef(null);
  useVisibleMessages(list, messages, error ? null : onSeen);
  const newestId = messages.at(-1)?.id;
  const oldestId = messages[0]?.id;
  const previous = useRef({ oldestId: null, oldestTop: 0, pending: 0 });
  const lastScrollTop = useRef(0);
  // Measure the old first message within the scrolling content, rather than
  // the entire height (which can also change when a new message arrives).
  function contentTop(element, id) {
    const row = element.querySelector(`#message-${id}`);
    return row ? row.getBoundingClientRect().top - element.getBoundingClientRect().top + element.scrollTop : null;
  }
  const nearBottom = useRef(true);
  const lastJump = useRef(null);
  useLayoutEffect(() => {
    const element = list.current;
    const observer = new ResizeObserver(() => {
      if (nearBottom.current) {
        element.scrollTop = element.scrollHeight;
        lastScrollTop.current = element.scrollTop;
      }
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => {
    const element = list.current;
    const old = previous.current;
    const prepended = old.oldestId && oldestId < old.oldestId;
    if (prepended) {
      const anchor = contentTop(element, old.oldestId);
      if (anchor !== null && old.oldestTop !== null) element.scrollTop += anchor - old.oldestTop;
      nearBottom.current = element.scrollHeight - element.scrollTop - element.clientHeight < 80;
    } else if (nearBottom.current || pending.length > old.pending) element.scrollTop = element.scrollHeight;
    lastScrollTop.current = element.scrollTop;
    previous.current = { oldestId, oldestTop: oldestId ? contentTop(element, oldestId) : null, pending: pending.length };
  }, [newestId, oldestId, pending.length, hasMore, loadingOlder]);

  useLayoutEffect(() => {
    const key = `${jumpToId}:${jumpRequest}`;
    if (!jumpToId || lastJump.current === key) return;
    const element = list.current;
    const target = element.querySelector(`#message-${jumpToId}`);
    if (!target) return;
    lastJump.current = key;
    nearBottom.current = false;
    const top = target.getBoundingClientRect().top - element.getBoundingClientRect().top + element.scrollTop
      - (element.clientHeight - target.clientHeight) / 2;
    element.scrollTo({ top, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
    target.focus({ preventScroll: true });
    target.classList.remove('rm-message--jumped');
    void target.offsetWidth;
    target.classList.add('rm-message--jumped');
  }, [jumpToId, jumpRequest, messages]);

  return (
    <div className="rm-timeline" ref={list} onScroll={() => {
      const element = list.current;
      const top = Math.max(0, element.scrollTop);
      const movingUp = top < lastScrollTop.current;
      lastScrollTop.current = top;
      nearBottom.current = element.scrollHeight - top - element.clientHeight < 80;
      if (movingUp && top <= 96 && hasMore && !loadingOlder && !loading && !error) onLoadOlder();
    }} role="log" aria-label="Room messages">
      {hasMore && messages.length > 0 && (
        <div className="rm-history" aria-live="polite" aria-busy={loadingOlder}>
          {loadingOlder ? <span className="rm-history-loading"><span className="rm-history-spinner" aria-hidden="true" />Loading earlier messages…</span>
            : <button type="button" className="rm-history-button" disabled={loading || Boolean(error)} onClick={onLoadOlder}>Load earlier messages</button>}
        </div>
      )}
      {loading && messages.length === 0 && !error && <MessageHistoryLoading />}
      {!loading && messages.length === 0 && pending.length === 0 && !error && (
        <div className="rm-empty">
          <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor"
            strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M5 4h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H9l-5 4v-4a2 2 0 0 1-1-2V6a2 2 0 0 1 2-2Z" />
            <path d="M8 9h8M8 12.5h5" />
          </svg>
          <strong>No messages yet</strong>
          {canSend && <p>Start the conversation with a message.</p>}
        </div>
      )}
      <ol className="rm-message-list">
        {messages.map((message, index) => {
          const day = new Date(message.createdAt);
          const previousDay = index ? new Date(messages[index - 1].createdAt).toDateString() : '';
          return <Fragment key={message.id}>
            {day.toDateString() !== previousDay && <li className="rm-message-day">
              <time dateTime={message.createdAt}>{dayLabel(day)}</time>
            </li>}
            <MessageItem grouped={followsMessage(message, messages[index - 1])} {...{ message, userId, onShowSeen, onOpenMenu, onDownload, onReply, onJump, onShowReactions, selection, onSelect, selectionDisabled }} />
          </Fragment>;
        })}
        {pending.map(({ clientId, body, state, context = {}, error: sendError }) => (
          <li className="rm-message rm-message--mine" key={clientId}>
            <div className="rm-message-content">
              <div className="rm-bubble">
                <ReplyPreview reply={context.replyTo} />
                <MessageText body={body} mentions={context.mentions} userId={userId} />
                <span className="rm-stamp" role="status">
                  {state === "sending" ? "Sending…" : "Send failed"}
                  {state === "failed" && canSend && <button type="button" className="rm-text-button"
                    onClick={() => onRetry(body, clientId)}>Retry</button>}
                </span>
              </div>
              {sendError && <small className="rm-send-error">{sendError}</small>}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
