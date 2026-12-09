import TasksLoading from './TasksLoading';
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { api } from "../../api";
import Modal from "../../components/Modal";
import AddIcon from "../../components/icons/AddIcon";
import WorkSourcePicker from "../rooms/WorkSourcePicker";
import { localDateTime } from "../events/eventTime";
import styles from "./RoomTasks.module.css";

const statuses = [
  ["todo", "To do"],
  ["in_progress", "In progress"],
  ["completed", "Completed"],
];
const categories = [
  ["task", "Task"],
  ["milestone", "Milestone"],
  ["assignment", "Assignment"],
  ["quiz", "Quiz"],
];
const labels = Object.fromEntries(categories);
const dateTime = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
});

export default function RoomTasks({ room, members }) {
  return <TaskBoard room={room} members={members} />;
}

function TaskBoard({ room, members }) {
  const [params, setParams] = useSearchParams();
  const focus = params.get("task");
  const [data, setData] = useState(null);
  const [editor, setEditor] = useState(null);
  const videoNote = Number(params.get("videoNote"));
  const sourceDraft =
    params.get("create") === "1" &&
    Number.isSafeInteger(videoNote) &&
    videoNote > 0;
  const activeEditor =
    editor ??
    (sourceDraft ? { source: { kind: "video-note", id: videoNote } } : null);
  const [loadedFocus, setLoadedFocus] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [query, setQuery] = useState(""),
    [assignee, setAssignee] = useState("all"),
    [mobileStatus, setMobileStatus] = useState("todo");
  const [detail, setDetail] = useState(null),
    [menu, setMenu] = useState(null);
  const pages = useRef(1),
    loading = useRef(false),
    mutation = useRef(0);
  const root = `/room/${room.token}/tasks`;

  const load = useCallback(
    async (signal, before) => {
      if (loading.current) return;
      loading.current = true;
      const version = mutation.current;
      try {
        let result = await api(root + (before ? `?before=${before}` : ""), {
          signal,
        });
        let tasks = result.tasks;
        if (!before) {
          for (let page = 1; page < pages.current && result.next; page += 1) {
            result = await api(`${root}?before=${result.next}`, { signal });
            tasks = [...tasks, ...result.tasks];
          }
        }
        if (!signal?.aborted && version === mutation.current) {
          if (before) pages.current += 1;
          setData((current) => ({
            ...result,
            tasks: before ? [...(current?.tasks || []), ...tasks] : tasks,
          }));
          setError("");
        }
      } catch (err) {
        if (!signal?.aborted) setError(err.message);
      } finally {
        loading.current = false;
      }
    },
    [root],
  );

  useEffect(() => {
    const controller = new AbortController();
    const frame = requestAnimationFrame(() => load(controller.signal));
    const timer = setInterval(() => {
      if (!document.hidden) load(controller.signal);
    }, 15000);
    return () => {
      cancelAnimationFrame(frame);
      controller.abort();
      clearInterval(timer);
    };
  }, [load]);

  useEffect(() => {
    if (!/^\d{1,10}$/.test(focus || "")) return;
    const controller = new AbortController();
    api(`${root}/${focus}`, { signal: controller.signal })
      .then((item) => {
        if (!controller.signal.aborted) {
          setLoadedFocus(item);
          setMobileStatus(item.status);
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, [focus, root]);

  async function update(id, values) {
    if (busy) return;
    mutation.current += 1;
    setBusy(true);
    try {
      const item = await api(id ? `${root}/${id}` : root, {
        method: id ? "PATCH" : "POST",
        body: values,
      });
      mutation.current += 1;
      setData((current) =>
        current
          ? {
              ...current,
              tasks: [
                item,
                ...current.tasks.filter((task) => task.id !== item.id),
              ],
            }
          : { tasks: [item] },
      );
      if (String(item.id) === focus) setLoadedFocus(item);
    } finally {
      setBusy(false);
    }
  }

  const tasks = data?.tasks ?? [];
  const shown =
    loadedFocus &&
    String(loadedFocus.id) === focus &&
    !tasks.some((task) => task.id === loadedFocus.id)
      ? [loadedFocus, ...tasks]
      : tasks;
  const personName = (id) =>
    members.find((member) => member.id === id)?.name || "Unassigned";
  const report = (err) => setError(err.message);
  const filtered = shown.filter(
    (task) =>
      `${task.title} ${task.description || ""}`
        .toLocaleLowerCase()
        .includes(query.trim().toLocaleLowerCase()) &&
      (assignee === "all" ||
        (assignee === "unassigned"
          ? !task.assigneeId
          : task.assigneeId === Number(assignee))),
  );
  const currentDetail = shown.find((task) => task.id === detail);
  const initials = (name) =>
    name
      .split(/\s+/)
      .map((word) => word[0])
      .join("")
      .slice(0, 2);
  return (
    <section
      className={styles.page}
      aria-label="Room tasks"
      onKeyDown={(event) => {
        if (event.key === "Escape") setMenu(null);
      }}
    >
      <header className={styles.header}>
        <div>
          <h1>Tasks</h1>
          <p>Keep work moving, together.</p>
        </div>
        {!room.archived && (
          <button
            type="button"
            className={styles.primary}
            onClick={() => setEditor({})}
          >
            <AddIcon /> New task
          </button>
        )}
      </header>
      <div className={styles.toolbar}>
        <label data-search-field className={styles.search}>
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            aria-hidden="true"
          >
            <circle cx="10.5" cy="10.5" r="6.5" />
            <path d="m16 16 4 4" />
          </svg>
          <input
            type="search"
            value={query}
            placeholder="Search tasks…"
            aria-label="Search tasks"
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <label className={styles.assigneeFilter}>
          Assignee
          <select
            value={assignee}
            onChange={(event) => setAssignee(event.target.value)}
          >
            <option value="all">Everyone</option>
            <option value={room.userId}>Assigned to me</option>
            <option value="unassigned">Unassigned</option>
            {members
              .filter((member) => member.id !== room.userId)
              .map((member) => (
                <option key={member.id} value={member.id}>
                  {member.name}
                </option>
              ))}
          </select>
        </label>
        <span className={styles.summary}>
          {shown.filter((task) => task.status === "completed").length} of{" "}
          {shown.length} completed
        </span>
      </div>
      <nav className={styles.mobileTabs} aria-label="Task board columns">
        {statuses.map(([status, label]) => (
          <button
            type="button"
            key={status}
            aria-pressed={status === mobileStatus}
            onClick={() => setMobileStatus(status)}
          >
            {label}
            <span>
              {filtered.filter((task) => task.status === status).length}
            </span>
          </button>
        ))}
      </nav>
      {error && (
        <p className={styles.error} role="alert">
          {error}
          <button type="button" onClick={() => load()}>
            Retry
          </button>
        </p>
      )}
      {!data && !error && <TasksLoading active={mobileStatus} />}
      {data && (
        <div className={styles.columns}>
          {statuses.map(([status, label]) => (
            <section
              className={styles.column}
              key={status}
              data-status={status}
              data-mobile-active={status === mobileStatus}
              aria-label={label}
            >
              <header className={styles.columnHeader}>
                <h2>
                  <i />
                  {label}
                  <span>
                    {filtered.filter((task) => task.status === status).length}
                  </span>
                </h2>
                {!room.archived && (
                  <button
                    type="button"
                    aria-label={`Add task to ${label}`}
                    onClick={() => setEditor({ status })}
                  >
                    <AddIcon />
                  </button>
                )}
              </header>
              {filtered
                .filter((task) => task.status === status)
                .map((task) => (
                  <article
                    className={styles.task}
                    key={task.id}
                    data-focused={String(task.id) === focus}
                    data-completed={status === "completed"}
                    onContextMenu={(event) => {
                      event.preventDefault();
                      setMenu(task.id);
                    }}
                  >
                    <div className={styles.cardTop}>
                      <span
                        className={styles.priority}
                        data-priority={task.priority}
                      >
                        <i />
                        {task.priority} priority
                      </span>
                      <div className={styles.menuWrap}>
                        <button
                          type="button"
                          className={styles.more}
                          aria-label={`Options for ${task.title}`}
                          aria-expanded={menu === task.id}
                          onClick={() =>
                            setMenu(menu === task.id ? null : task.id)
                          }
                        >
                          •••
                        </button>
                        {menu === task.id && (
                          <>
                            <button
                              type="button"
                              className={styles.menuBackdrop}
                              aria-label="Close task options"
                              onClick={() => setMenu(null)}
                            />
                            <div
                              className={styles.menu}
                              role="group"
                              aria-label="Task options"
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setDetail(task.id);
                                  setMenu(null);
                                }}
                              >
                                View details
                              </button>
                              {task.canEdit &&
                                statuses
                                  .filter(([value]) => value !== task.status)
                                  .map(([value, name]) => (
                                    <button
                                      key={value}
                                      type="button"
                                      disabled={busy}
                                      onClick={() => {
                                        setMenu(null);
                                        update(task.id, {
                                          status: value,
                                        }).catch(report);
                                      }}
                                    >
                                      Move to {name.toLowerCase()}
                                    </button>
                                  ))}
                              {task.canManage && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setMenu(null);
                                    setEditor(task);
                                  }}
                                >
                                  Edit task
                                </button>
                              )}
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      className={styles.cardTitle}
                      onClick={() => setDetail(task.id)}
                    >
                      {task.title}
                    </button>
                    {task.description && (
                      <p className={styles.description}>{task.description}</p>
                    )}
                    <div className={styles.cardMeta}>
                      <span>{labels[task.category]}</span>
                      {task.checklist.length > 0 && (
                        <span title="Checklist progress">
                          {task.checklist.filter((item) => item.checked).length}
                          /{task.checklist.length}
                        </span>
                      )}
                    </div>
                    {task.checklist.length > 0 && (
                      <progress
                        aria-label={`Checklist progress for ${task.title}`}
                        max={task.checklist.length}
                        value={
                          task.checklist.filter((item) => item.checked).length
                        }
                      />
                    )}
                    <footer className={styles.cardFooter}>
                      <span
                        className={styles.person}
                        title={personName(task.assigneeId)}
                      >
                        <span className={styles.avatar} aria-hidden="true">
                          {task.assigneeId
                            ? initials(personName(task.assigneeId))
                            : "—"}
                        </span>
                        <span>{personName(task.assigneeId)}</span>
                      </span>
                      {task.dueAt && (
                        <time
                          className={styles.due}
                          data-overdue={
                            status !== "completed" &&
                            Date.parse(task.dueAt) < Date.now()
                          }
                          dateTime={task.dueAt}
                          title={dateTime.format(new Date(task.dueAt))}
                        >
                          {new Date(task.dueAt).toLocaleDateString(undefined, {
                            month: "short",
                            day: "numeric",
                          })}
                        </time>
                      )}
                    </footer>
                  </article>
                ))}
              {!filtered.some((task) => task.status === status) && (
                <div className={styles.empty}>
                  <span aria-hidden="true">
                    {status === "completed" ? "✓" : "○"}
                  </span>
                  <p>
                    {query || assignee !== "all"
                      ? "No matching tasks"
                      : status === "completed"
                        ? "No completed tasks yet"
                        : status === "in_progress"
                          ? "No tasks in progress"
                          : "No tasks to do"}
                  </p>
                </div>
              )}
            </section>
          ))}
        </div>
      )}
      {data?.next && (
        <button
          type="button"
          className={styles.loadMore}
          onClick={() => load(undefined, data.next)}
        >
          Load older tasks
        </button>
      )}
      {currentDetail && !activeEditor && (
        <Modal title="Task details" onClose={() => setDetail(null)}>
          <div className={styles.detail}>
            <span
              className={styles.priority}
              data-priority={currentDetail.priority}
            >
              {labels[currentDetail.category]} · {currentDetail.priority}{" "}
              priority
            </span>
            <h2>{currentDetail.title}</h2>
            <div className={styles.detailMeta}>
              <span>
                Assigned to{" "}
                <strong>{personName(currentDetail.assigneeId)}</strong>
              </span>
              <span>
                {currentDetail.dueAt
                  ? `Due ${dateTime.format(new Date(currentDetail.dueAt))}`
                  : "No due date"}
              </span>
            </div>
            {currentDetail.description && (
              <p className={styles.detailDescription}>
                {currentDetail.description}
              </p>
            )}
            <label className={styles.statusField}>
              Status
              <select
                aria-label="Task status"
                value={currentDetail.status}
                disabled={!currentDetail.canEdit || busy}
                onChange={(event) =>
                  update(currentDetail.id, {
                    status: event.target.value,
                  }).catch(report)
                }
              >
                {statuses.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            {currentDetail.checklist.length > 0 && (
              <fieldset className={styles.detailChecklist}>
                <legend>Checklist</legend>
                {currentDetail.checklist.map((item, index) => (
                  <label key={index} className={styles.check}>
                    <input
                      type="checkbox"
                      checked={item.checked}
                      disabled={!currentDetail.canEdit || busy}
                      onChange={(event) =>
                        update(currentDetail.id, {
                          checklist: currentDetail.checklist.map((entry, i) =>
                            i === index
                              ? { ...entry, checked: event.target.checked }
                              : entry,
                          ),
                        }).catch(report)
                      }
                    />
                    <span data-checked={item.checked}>{item.text}</span>
                  </label>
                ))}
              </fieldset>
            )}
            {currentDetail.source && (
              <Link className={styles.source} to={currentDetail.source.url}>
                Open related work · {currentDetail.source.title} ↗
              </Link>
            )}
            {error && <p role="alert">{error}</p>}
            <div className={styles.formActions}>
              <button type="button" onClick={() => setDetail(null)}>
                Close
              </button>
              {currentDetail.canManage && (
                <button
                  type="button"
                  className={styles.primary}
                  onClick={() => setEditor(currentDetail)}
                >
                  Edit task
                </button>
              )}
            </div>
          </div>
        </Modal>
      )}

      {activeEditor && !room.archived && (
        <TaskEditor
          task={activeEditor}
          room={room}
          members={members}
          onClose={() => {
            setEditor(null);
            if (sourceDraft)
              setParams(
                (current) => {
                  current.delete("create");
                  current.delete("videoNote");
                  return current;
                },
                { replace: true },
              );
          }}
          onSave={(values) => update(activeEditor.id, values)}
          onDelete={async () => {
            mutation.current += 1;
            await api(`${root}/${editor.id}`, { method: "DELETE" });
            mutation.current += 1;
            setLoadedFocus((current) =>
              current?.id === editor.id ? null : current,
            );
            setData((current) => ({
              ...current,
              tasks: current.tasks.filter((task) => task.id !== editor.id),
            }));
          }}
        />
      )}
    </section>
  );
}

function TaskEditor({ task, room, members, onSave, onDelete, onClose }) {
  const [source, setSource] = useState(task.source ?? null);
  const [items, setItems] = useState(task.checklist ?? []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const due = fields.get("dueAt");
    setBusy(true);
    setError("");
    try {
      await onSave({
        title: fields.get("title").trim(),
        description: fields.get("description"),
        priority: fields.get("priority"),
        category: fields.get("category"),
        ...(!task.id ? { status: task.status || "todo" } : {}),
        assigneeId: Number(fields.get("assigneeId")) || null,
        dueAt: due ? new Date(due).toISOString() : null,
        checklist: items.filter((item) => item.text.trim()),
        source: source ? { kind: source.kind, id: source.id } : null,
      });
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!window.confirm("Delete this task?")) return;
    setBusy(true);
    try {
      await onDelete();
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title={task.id ? "Edit task" : "New task"}
      busy={busy}
      onClose={onClose}
    >
      <form className={styles.form} onSubmit={submit}>
        <label>
          Title
          <input
            name="title"
            required
            maxLength={150}
            defaultValue={task.title}
            disabled={busy}
          />
        </label>
        <label>
          Details
          <textarea
            name="description"
            rows={3}
            maxLength={3000}
            defaultValue={task.description}
            disabled={busy}
          />
        </label>
        <div className={styles.fields}>
          <label>
            Type
            <select
              name="category"
              aria-label="Type"
              defaultValue={task.category || "task"}
              disabled={busy}
            >
              {categories.map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Priority
            <select
              name="priority"
              aria-label="Priority"
              defaultValue={task.priority || "medium"}
              disabled={busy}
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>
          </label>
          <label>
            Assign to
            <select
              name="assigneeId"
              defaultValue={task.assigneeId ?? ""}
              disabled={busy}
            >
              <option value="">Unassigned</option>
              {members.map((member) => (
                <option key={member.id} value={member.id}>
                  {member.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Due date and time
            <input
              name="dueAt"
              type="datetime-local"
              defaultValue={task.dueAt ? localDateTime(task.dueAt) : ""}
              disabled={busy}
            />
          </label>
        </div>
        <fieldset>
          <legend>Checklist</legend>
          {items.map((item, index) => (
            <div className={styles.actions} key={index}>
              <input
                aria-label={`Checklist item ${index + 1}`}
                value={item.text}
                maxLength={200}
                disabled={busy}
                onChange={(event) =>
                  setItems((current) =>
                    current.map((entry, i) =>
                      i === index
                        ? { ...entry, text: event.target.value }
                        : entry,
                    ),
                  )
                }
              />
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  setItems((current) => current.filter((_, i) => i !== index))
                }
              >
                Remove
              </button>
            </div>
          ))}
          <button
            type="button"
            disabled={busy || items.length >= 30}
            onClick={() =>
              setItems((current) => [...current, { text: "", checked: false }])
            }
          >
            Add checklist item
          </button>
        </fieldset>
        <fieldset>
          <legend>Link to room work</legend>
          <WorkSourcePicker
            token={room.token}
            value={source}
            onChange={setSource}
            disabled={busy}
            kinds={["message", "file", "video-note", "pin"]}
          />
        </fieldset>
        {error && <p role="alert">{error}</p>}
        <div className={styles.formActions}>
          {task.id && (
            <button type="button" disabled={busy} onClick={remove}>
              Delete task
            </button>
          )}
          <button type="button" disabled={busy} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className={styles.primary} disabled={busy}>
            {busy ? "Saving…" : "Save task"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
