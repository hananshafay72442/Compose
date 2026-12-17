import EquationField from "../equations/EquationField";
import MathText from "../equations/MathText";
import { noteText } from "./utils/noteText";
import { Fragment, useState } from "react";
import { Link } from "react-router";
import WorkSourcePicker from "../rooms/WorkSourcePicker";
import { useVideo } from "./VideoContext";
import { formatTime } from "./utils/time";

function MentionText({ text }) {
  const parts = String(text || "").split(/(@[A-Za-z0-9_.-]+)/g);
  return (
    <>
      {parts.map((part, index) =>
        part.startsWith("@") ? (
          <span className="wb-mention" key={`${part}-${index}`}>
            {part}
          </span>
        ) : (
          <Fragment key={index}>{part}</Fragment>
        )
      )}
    </>
  );
}

function shortDate(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function statusLabel(status) {
  if (status === "completed") return "Completed";
  if (status === "in_progress") return "In progress";
  return "To do";
}

export default function NoteCard({
  note,
  active,
  author,
  onSeek,
  onRefresh,
}) {
  const { api, token, canDiscuss, userId, admin } = useVideo();
  const canEdit = canDiscuss && (admin || note.author_id === userId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const [draft, setDraft] = useState(null);
  const [showReply, setShowReply] = useState(false);
  const [replyText, setReplyText] = useState("");

  const [showLink, setShowLink] = useState(false);
  const [documentLabel, setDocumentLabel] = useState("");
  const [documentId, setDocumentId] = useState("");
  const [shared, setShared] = useState(null);

  const [showTask, setShowTask] = useState(false);
  const [taskTitle, setTaskTitle] = useState("");
  const [taskAssignee, setTaskAssignee] = useState("");
  const [taskDue, setTaskDue] = useState("");

  async function run(action, after) {
    setBusy(true);
    setError("");
    try {
      await action();
      await onRefresh?.();
      after?.();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  function handleReply(event) {
    event.preventDefault();
    if (!author.trim()) {
      setError("Add your name before replying.");
      return;
    }
    if (!replyText.trim()) {
      setError("Write a reply first.");
      return;
    }
    run(
      () =>
        api.createReply(note.id, {
          author: author.trim(),
          content: replyText.trim(),
          time: note.time,
        }),
      () => {
        setReplyText("");
        setShowReply(false);
      }
    );
  }

  function handleLinkDocument(event) {
    event.preventDefault();
    if (!shared && !documentLabel.trim() && !documentId.trim()) {
      setError("Add a document name or id.");
      return;
    }
    run(
      () =>
        api.linkDocument(note.id, {
          ...(shared && (shared.kind === 'document' ? { shared_document_id: shared.id } : { attachment_id: shared.id })),
          document_label: documentLabel.trim() || documentId.trim(),
          document_id: documentId.trim() || null,
        }),
      () => {
        setShared(null);
        setDocumentLabel("");
        setDocumentId("");
        setShowLink(false);
      }
    );
  }

  function handleCreateTask(event) {
    event.preventDefault();
    run(
      () =>
        api.createTask(note.id, {
          title: taskTitle.trim() || undefined,
          assignee: taskAssignee.trim() || undefined,
          due_date: taskDue || null,
        }),
      () => {
        setTaskTitle("");
        setTaskAssignee("");
        setTaskDue("");
        setShowTask(false);
      }
    );
  }

  function handleResolve() {
    run(() =>
      api.resolveNote(note.id, !note.resolved, author.trim() || "Anonymous")
    );
  }

  function handleTaskToggle(task) {
    run(() =>
      api.updateTask(task.id, {
        status: task.status === "completed" ? "todo" : "completed",
      })
    );
  }

  function body(item, editable, reply=false) {
    if (draft?.id !== item.id || !editable) {
      return <p className={reply ? "wb-reply-body" : "wb-note-body"}>
        <MathText text={noteText(item.content)} renderText={text => <MentionText text={text}/>}/>
      </p>;
    }
    const changed = draft.original !== item.content;
    return (
      <form className="wb-inline-form" onSubmit={event => {
        event.preventDefault();
        if (!changed && draft.content.trim()) {
          run(() => api.updateNote(item.id, {content:draft.content.trim()}), () => setDraft(null));
        }
      }}>
        <EquationField label={reply ? "Edit reply" : "Edit note"} value={draft.content}
          onChange={content => setDraft({...draft, content})} disabled={busy}/>
        {changed && <p role="alert">This post changed. Copy your changes before reopening it.</p>}
        <div className="wb-inline-row">
          <button type="button" className="wb-text-button" onClick={() => setDraft(null)} disabled={busy}>Cancel</button>
          <button type="submit" className="wb-button wb-button-primary" disabled={busy || changed || !draft.content.trim()}>Save</button>
        </div>
      </form>
    );
  }
  function editButton(item, editable) {
    if (!editable || draft) return null;
    return <button type="button" className="wb-text-button" disabled={busy}
      onClick={() => setDraft({id:item.id, original:item.content, content:item.content})}>
      {item.id === note.id ? "Edit" : "Edit reply"}
    </button>;
  }
  const canEditReply = reply => canDiscuss && (admin || reply.author_id === userId);

  const externalHref =
    note.document?.id && /^https?:\/\//i.test(note.document.id)
      ? note.document.id
      : null;
  const documentHref = note.document?.url || externalHref;

  return (
    <article
      className={`wb-note${active ? " is-active" : ""}`}
      data-note-id={note.id}
    >
      <header className="wb-note-head">
        <span className="wb-avatar" aria-hidden="true">
          {(note.author || "?").slice(0, 1).toUpperCase()}
        </span>

        <div className="wb-note-who">
          <div className="wb-note-author-line">
            <strong>{note.author}</strong>
            {note.kind === "question" && (
              <span className="wb-badge wb-badge-question">Question</span>
            )}
            {note.resolved && (
              <span className="wb-badge wb-badge-resolved">Resolved</span>
            )}
            {active && (
              <span className="wb-badge wb-badge-live">At this moment</span>
            )}
          </div>
          <span className="wb-note-meta">
            {shortDate(note.created_at)}
            {note.reply_count > 0
              ? ` · ${note.reply_count} ${note.reply_count === 1 ? "reply" : "replies"}`
              : ""}
          </span>
        </div>

        <button
          type="button"
          className="wb-time-button"
          onClick={() => onSeek(note.time)}
          title={`Jump to ${formatTime(note.time)}`}
        >
          {formatTime(note.time)}
        </button>
      </header>

      {note.title && <h3 className="wb-note-title"><MathText text={note.title}/></h3>}
      {body(note, canEdit)}

      {note.document && (
        <div className="wb-linked-doc">
          <span className="wb-linked-label">Linked document</span>
          {documentHref ? (
            <a href={documentHref} target="_blank" rel="noreferrer">
              {note.document.label || note.document.id}
            </a>
          ) : (
            <span>{note.document.label || note.document.id}</span>
          )}
          <button
            type="button"
            className="wb-text-button"
            onClick={() => run(() => api.unlinkDocument(note.id))}
            disabled={busy || !canEdit}
          >
            Remove
          </button>
        </div>
      )}

      {note.tasks?.length > 0 && (
        <div className="wb-task-box">
          <p className="wb-task-box-title">Tasks from this note</p>
          <ul className="wb-task-list">
            {note.tasks.map((task) => (
              <li key={task.id}>
                <span className={`wb-task-status is-${task.status}`}>
                  {statusLabel(task.status)}
                </span>
                <span className="wb-task-title">{task.title}</span>
                {task.assignee && (
                  <span className="wb-task-assignee">@{task.assignee}</span>
                )}
                {task.due_date && (
                  <span className="wb-task-due">Due {task.due_date}</span>
                )}
                <button
                  type="button"
                  className="wb-text-button"
                  onClick={() => handleTaskToggle(task)}
                  disabled={busy || !canEdit}
                >
                  {task.status === "completed" ? "Reopen" : "Complete"}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {note.replies?.length > 0 && (
        <div className="wb-replies">
          <p className="wb-replies-title">Discussion</p>
          {note.replies.map((reply) => (
            <div className="wb-reply" key={reply.id}>
              <span className="wb-avatar wb-avatar-small" aria-hidden="true">
                {(reply.author || "?").slice(0, 1).toUpperCase()}
              </span>
              <div>
                <div className="wb-reply-head">
                  <strong>{reply.author}</strong>
                  <span>{shortDate(reply.created_at)}</span>
                  {editButton(reply, canEditReply(reply))}
                </div>
                {body(reply, canEditReply(reply), true)}
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="wb-note-actions">
        {editButton(note, canEdit)}
        <button
          type="button"
          className="wb-text-button"
          disabled={!canDiscuss}
          onClick={() => setShowReply((value) => !value)}
        >
          {showReply ? "Cancel reply" : "Reply"}
        </button>
        <button
          type="button"
          className="wb-text-button"
          onClick={handleResolve}
          disabled={busy || !canEdit}
        >
          {note.resolved ? "Reopen thread" : "Mark resolved"}
        </button>
        <button
          type="button"
          className="wb-text-button"
          disabled={!canEdit}
          onClick={() => setShowLink((value) => !value)}
        >
          {showLink ? "Cancel link" : "Link document"}
        </button>
        <button
          type="button"
          className="wb-text-button"
          disabled={!canDiscuss}
          onClick={() => setShowTask((value) => !value)}
        >
          {showTask ? "Cancel task" : "Create task"}
        </button>
      </div>

      {showReply && (
        <form className="wb-inline-form" onSubmit={handleReply}>
          <div className="wb-inline-row">
            <span className="wb-hint">Replying at {formatTime(note.time)}</span>
          </div>
          <EquationField label="Reply" value={replyText} onChange={setReplyText}
            placeholder="Write a reply…" disabled={busy}/>
          <button
            type="submit"
            className="wb-button wb-button-primary wb-button-small"
            disabled={busy || !canDiscuss}
          >
            {busy ? "Sending…" : "Send reply"}
          </button>
        </form>
      )}

      {showLink && (
        <form className="wb-inline-form" onSubmit={handleLinkDocument}>
          <div className="wb-source-picker">
            <WorkSourcePicker token={token} value={shared} onChange={setShared} kinds={["document", "file"]} disabled={busy} />
          </div>
          <div className="wb-inline-row">
            <input
              className="wb-small-input"
              value={documentLabel}
              onChange={(event) => setDocumentLabel(event.target.value)}
              placeholder="Document name"
              aria-label="Document name"
              maxLength={255}
            />
            <input
              className="wb-small-input"
              value={documentId}
              onChange={(event) => setDocumentId(event.target.value)}
              placeholder="Document id or URL (optional)"
              aria-label="Document id or URL"
              maxLength={128}
            />
          </div>
          <button
            type="submit"
            className="wb-button wb-button-primary wb-button-small"
            disabled={busy || !canEdit}
          >
            Link document
          </button>
        </form>
      )}

      {showTask && (
        <form className="wb-inline-form" onSubmit={handleCreateTask}>
          {!note.parent_id && <Link to={`/dashboard/rooms/${token}?view=tasks&create=1&videoNote=${note.id}`}>Create a room task</Link>}
          <div className="wb-inline-row">
            <input
              className="wb-small-input"
              value={taskTitle}
              onChange={(event) => setTaskTitle(event.target.value)}
              placeholder="Task title (optional)"
              aria-label="Task title"
              maxLength={255}
            />
            <input
              className="wb-small-input"
              value={taskAssignee}
              onChange={(event) => setTaskAssignee(event.target.value)}
              placeholder="Assignee"
              aria-label="Task assignee"
              maxLength={80}
            />
            <input
              className="wb-small-input"
              type="date"
              value={taskDue}
              onChange={(event) => setTaskDue(event.target.value)}
              aria-label="Task due date"
              title="Due date"
            />
          </div>
          <button
            type="submit"
            className="wb-button wb-button-primary wb-button-small"
            disabled={busy || !canDiscuss}
          >
            Create task
          </button>
        </form>
      )}

      {error && (
        <p className="wb-inline-error" role="alert">
          {error}
        </p>
      )}
    </article>
  );
}
