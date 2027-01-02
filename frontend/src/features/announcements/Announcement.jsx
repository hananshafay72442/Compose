import { useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import { apiRequest } from "../../api";
import { useNotifications } from "../notifications/NotificationProvider";
import styles from "./Announcement.module.css";
import Modal from "../../components/Modal";
import Skeleton, { SkeletonBar } from "../../components/Skeleton";
import AddIcon from "../../components/icons/AddIcon";

function displayDate(value) {
    if (!value) return "";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    const today = new Date();
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    if (date.toDateString() === today.toDateString()) return "Today";
    if (date.toDateString() === yesterday.toDateString()) return "Yesterday";
    return date.toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

function PinIcon() {
    return (
        <svg className={styles.pinIcon} viewBox="0 0 24 24" fill="none"
            stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"
            strokeLinejoin="round" aria-hidden="true">
            <path d="m15 4 5 5-3 1-2 4v3l-3 1-6-6 1-3h3l4-2Z" />
            <path d="m9 15-5 5" />
        </svg>
    );
}

export default function Announcement({ roomId, readOnly = false }) {
    const [params] = useSearchParams();
    const focus = Number(params.get("announcement"));
    const latestPost = useNotifications()?.notifications.find(item =>
        item.kind === 'announcement' && item.groupKey?.startsWith(`${roomId}:`))?.id;
    const [values, setValues] = useState({ title: "", announcement: "" });
    const [announcements, setAnnouncements] = useState([]);
    const [showForm, setShowForm] = useState(false);
    const [showAll, setShowAll] = useState(false);
    const [expanded, setExpanded] = useState([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [deleting, setDeleting] = useState(null);
    const [error, setError] = useState("");
    const [pinning, setPinning] = useState(null);

    useEffect(() => {
        if (!roomId) return;
        let active = true;
        async function loadAnnouncements() {
            try {
                const response = await apiRequest(`/rooms/${roomId}/announcements`);
                const data = await response.json();
                if (!Array.isArray(data.announcements)) throw new Error("Could not read announcements.");
                if (active) { setAnnouncements(data.announcements); setError(""); }
            } catch (err) {
                if (active) setError(err.message || "Could not load announcements.");
            } finally {
                if (active) setLoading(false);
            }
        }
        loadAnnouncements();
        return () => { active = false; };
    }, [roomId, focus, latestPost]);

    function handleChange(event) {
        setValues(previous => ({ ...previous, [event.target.name]: event.target.value }));
    }

    function startDeleteRipple(event) {
        const button = event.currentTarget;
        const rect = button.getBoundingClientRect();
        const x = event.clientX - rect.left;
        const y = event.clientY - rect.top;
        // Reach the furthest corner, even when entering from an edge.
        const radius = Math.hypot(
            Math.max(x, rect.width - x),
            Math.max(y, rect.height - y)
        );
        button.style.setProperty("--ripple-x", `${x}px`);
        button.style.setProperty("--ripple-y", `${y}px`);
        button.style.setProperty("--ripple-size", `${radius * 2}px`);
    }

    async function handleSubmit(event) {
        event.preventDefault();
        if (saving || loading || !roomId) return;
        const title = values.title.trim();
        const announcement = values.announcement.trim();
        if (!title || !announcement) { setError("Title and announcement are required."); return; }
        if (title.length > 150) { setError("Title must be 150 characters or fewer."); return; }
        setSaving(true);
        setError("");
        try {
            const response = await apiRequest(`/rooms/${roomId}/announcements`, {
                method: "POST", body: { title, announcement },
            });
            const data = await response.json();
            setAnnouncements(previous => [...previous.filter(item => item.pinned), data, ...previous.filter(item => !item.pinned)]);
            setValues({ title: "", announcement: "" });
            setShowForm(false);
        } catch (err) {
            setError(err.message || "Could not save announcement.");
        } finally {
            setSaving(false);
        }
    }

    async function handleDelete(id) {
        if (deleting !== null || !window.confirm("Delete this announcement?")) return;
        setDeleting(id);
        setError("");
        try {
            await apiRequest(`/rooms/${roomId}/announcements/${id}`, { method: "DELETE" });
            setAnnouncements(previous => previous.filter(item => item.id !== id));
        } catch (err) {
            setError(err.message || "Could not delete announcement.");
        } finally {
            setDeleting(null);
        }
    }

    function toggleExpanded(id) {
        setExpanded(previous => previous.includes(id)
            ? previous.filter(value => value !== id) : [...previous, id]);
    }

    async function togglePinned(item) {
        setPinning(item.id);
        setError("");
        try {
            const response = await apiRequest(`/rooms/${roomId}/announcements/${item.id}/pin`, {
                method: "PATCH", body: { pinned: !item.pinned },
            });
            const saved = await response.json();
            setAnnouncements(previous => [saved, ...previous.filter(row => row.id !== saved.id)]
                .sort((a, b) => Number(b.pinned) - Number(a.pinned) || (!a.pinned ? b.id - a.id : 0)));
        } catch (err) { setError(err.message); }
        finally { setPinning(null); }
    }
    const selected = announcements.find(item => item.id === focus);
    const shown = showAll ? announcements : selected
        ? [selected, ...announcements.filter(item => item.id !== focus)].slice(0, 3) : announcements.slice(0, 3);

    return (
        <section className={styles.panel} aria-labelledby={`announcements-heading-${roomId}`}>
            <header className={styles.heading}>
                <h2 id={`announcements-heading-${roomId}`}>Announcements</h2>
                <button type="button" className={styles.button}
                    onClick={() => { setError(""); setShowForm(true); }}
                    aria-haspopup="dialog" aria-expanded={showForm} aria-controls={`announcement-dialog-${roomId}`}
                    disabled={readOnly || !roomId || loading || saving}>
                    <AddIcon /> New announcement
                </button>
            </header>

            {showForm && !readOnly && (
                <Modal id={`announcement-dialog-${roomId}`} title="New announcement" busy={saving}
                    onClose={() => { setShowForm(false); setError(""); }}>
                    <div className={styles.panel}>
                        <form id={`announcement-form-${roomId}`} className={`${styles.form} ${styles.popupForm}`} onSubmit={handleSubmit}>
                            <div className={styles.field}>
                                <label htmlFor={`announcement-title-${roomId}`}>Title</label>
                                <input id={`announcement-title-${roomId}`} name="title" type="text"
                                    placeholder="What’s the update?" value={values.title}
                                    onChange={handleChange} maxLength={150} disabled={saving} required />
                            </div>
                            <div className={styles.field}>
                                <label htmlFor={`announcement-body-${roomId}`}>Announcement</label>
                                <textarea id={`announcement-body-${roomId}`} name="announcement"
                                    placeholder="Write the details here…" rows={4} value={values.announcement}
                                    onChange={handleChange} maxLength={10000} disabled={saving} required />
                            </div>
                            {error && <p className={styles.error} role="alert">{error}</p>}
                            <div className={styles.formActions}>
                                <button type="button" className={styles.cancelButton} disabled={saving}
                                    onClick={() => { setShowForm(false); setError(""); }}>Cancel</button>
                                <button className={styles.button} type="submit" disabled={saving}>
                                    {saving ? "Posting…" : "Post announcement"}
                                </button>
                            </div>
                        </form>
                    </div>
                </Modal>
            )}

            {error && !showForm && <p className={styles.error} role="alert">{error}</p>}
            {loading && <Skeleton label="Loading announcements" className={styles.list}>
                {[62, 44].map(width => <article className={styles.card} key={width}>
                    <div className={`${styles.cardContent} compose-skeleton-lines`}>
                        <SkeletonBar width={width + '%'} height={18} />
                        <SkeletonBar width={70} height={11} />
                        <SkeletonBar width="88%" height={13} />
                        <SkeletonBar width="72%" height={13} />
                    </div>
                    {!readOnly && <SkeletonBar width={32} height={32} shape="control" />}
                </article>)}
            </Skeleton>}
            {!loading && !error && announcements.length === 0 && (
                <p className={styles.empty}>No announcements yet. Share the first update with your room.</p>
            )}

            <div className={styles.list}>
                {shown.map(item => {
                    const date = displayDate(item.createdAt);
                    const long = item.announcement.length > 180 || item.announcement.split("\n").length > 3;
                    const open = expanded.includes(item.id) || item.id === focus;
                    return (
                        <article className={styles.card} key={item.id}>
                            <div className={styles.cardContent}>
                                <div className={styles.cardHeading}>
                                    <h3>{item.title}</h3>
                                    {item.pinned && (readOnly || !item.canPin) ? (
                                        <span className={styles.pinIndicator} role="img" aria-label="Pinned announcement">
                                            <PinIcon />
                                        </span>
                                    ) : !readOnly && item.canPin ? (
                                        <button type="button" className={styles.pinButton}
                                            aria-label={item.pinned ? "Unpin announcement" : "Pin announcement"}
                                            title={item.pinned ? "Unpin announcement" : "Pin announcement"}
                                            aria-pressed={item.pinned} disabled={pinning !== null}
                                            onClick={() => togglePinned(item)}>
                                            <PinIcon />
                                        </button>
                                    ) : null}
                                </div>
                                {date && <time className={styles.date} dateTime={item.createdAt}>{date}</time>}
                                <p className={`${styles.body} ${long && !open ? styles.clamped : ""}`}>
                                    {item.announcement}
                                </p>
                                {long && <button type="button" className={styles.readMore}
                                    aria-expanded={open} onClick={() => toggleExpanded(item.id)}>
                                    {open ? "Show less" : "Read more"}
                                </button>}
                            </div>
                            {!readOnly && item.canDelete && (
                                <div className={styles.cardTools}>
                                    <button type="button" className={styles.deleteButton}
                                        onPointerEnter={startDeleteRipple}
                                        disabled={deleting !== null} onClick={() => handleDelete(item.id)}
                                        aria-label={`Delete announcement: ${item.title}`}>
                                        <span className={styles.deleteLabel}>
                                            {deleting === item.id ? "Deleting…" : "Delete"}
                                        </span>
                                    </button>
                                </div>
                            )}
                        </article>
                    );
                })}
            </div>

            {announcements.length > 3 && <button type="button" className={styles.viewAll}
                aria-expanded={showAll} onClick={() => setShowAll(previous => !previous)}>
                {showAll ? "Show recent announcements" : "View all announcements"}
                <span aria-hidden="true">{showAll ? "↑" : "→"}</span>
            </button>}
        </section>
    );
}
