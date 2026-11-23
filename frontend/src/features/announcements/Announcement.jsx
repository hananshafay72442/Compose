import React, { useEffect, useState } from "react";
import { apiRequest } from "../../api";
import styles from "./Announcement.module.css";

export default function Announcement({ roomId }) {
    const [values, setValues] = useState({
        title: "",
        announcement: "",
    });

    const [showForm, setShowForm] = useState(false);
    const [announcements, setAnnouncements] = useState([]);
    const [error, setError] = useState("");

    // Load this room's saved announcements.
    useEffect(() => {
        if (!roomId) return;

        async function loadAnnouncements() {
            try {
                const res = await apiRequest(
                    `/rooms/${roomId}/announcements`
                );

                const data = await res.json();

                setAnnouncements(data.announcements);
                setError("");
            } catch (err) {
                setError(err.message || "Could not load announcements.");
            }
        }

        loadAnnouncements();
    }, [roomId]);

    function handleChange(e) {
        setValues({
            ...values,
            [e.target.name]: e.target.value,
        });
    }

    // Save a new announcement.
    async function handleSubmit(e) {
        e.preventDefault();

        const title = values.title.trim();
        const announcement = values.announcement.trim();

        if (!title || !announcement) {
            setError("Title and announcement are required.");
            return;
        }

        setError("");

        try {
            const res = await apiRequest(
                `/rooms/${roomId}/announcements`,
                {
                    method: "POST",
                    body: { title, announcement },
                }
            );

            const data = await res.json();

            setAnnouncements(previous => [data, ...previous]);

            setValues({
                title: "",
                announcement: "",
            });

            setShowForm(false);
        } catch (err) {
            setError(err.message || "Could not save announcement.");
        }
    }

    // Delete an announcement after confirmation.
    async function handleDelete(id) {
        if (!window.confirm("Delete this announcement?")) return;

        try {
            await apiRequest(
                `/rooms/${roomId}/announcements/${id}`,
                { method: "DELETE" }
            );

            setAnnouncements(previous =>
                previous.filter(item => item.id !== id)
            );

            setError("");
        } catch (err) {
            setError(err.message || "Could not delete announcement.");
        }
    }

    return (
        <section className={styles.panel}>
            <header className={styles.heading}>
                <div>
                    <h2>Announcements</h2>
                    <p>Share updates with your room.</p>
                </div>

                <button
                    type="button"
                    className={styles.button}
                    onClick={() => setShowForm(previous => !previous)}
                    aria-expanded={showForm}
                    disabled={!roomId}
                >
                    {showForm ? "Cancel" : "+ New announcement"}
                </button>
            </header>

            {showForm && (
                <form className={styles.form} onSubmit={handleSubmit}>
                    <div className={styles.field}>
                        <label htmlFor="title">Title</label>

                        <input
                            type="text"
                            name="title"
                            id="title"
                            placeholder="What’s the update?"
                            value={values.title}
                            onChange={handleChange}
                            maxLength={150}
                            required
                        />
                    </div>

                    <div className={styles.field}>
                        <label htmlFor="announcement">
                            Announcement
                        </label>

                        <textarea
                            name="announcement"
                            id="announcement"
                            placeholder="Write the details here..."
                            value={values.announcement}
                            onChange={handleChange}
                            rows={4}
                            required
                        />
                    </div>

                    <button
                        className={styles.button}
                        type="submit"
                        disabled={!roomId}
                    >
                        Post announcement
                    </button>
                </form>
            )}

            {error && (
                <p className={styles.error} role="alert">
                    {error}
                </p>
            )}

            <div className={styles.list}>
                {announcements.map(item => (
                    <article className={styles.card} key={item.id}>
                        <div className={styles.cardContent}>
                            <h3>{item.title}</h3>
                            <p>{item.announcement}</p>
                        </div>

                        {item.canDelete && (
                            <button
                                type="button"
                                className={styles.deleteButton}
                                onClick={() => handleDelete(item.id)}
                            >
                                Delete
                            </button>
                        )}
                    </article>
                ))}
            </div>
        </section>
    );
}