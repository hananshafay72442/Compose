import RoomGlyph from '../../features/rooms/avatars/RoomGlyph';
import { useEffect, useState } from 'react';
import { api } from '../../api';
import Switch from '../../components/Switch';
import styles from './MoellimPage.module.css';
import account from '../../features/account/Account.module.css';

export function PlatformLogo({ platform }) {
    if (platform === 'calendar' || platform === 'sakai') return <RoomGlyph type="university" />;
    return <img className={styles.platformLogo} data-platform={platform} src={`/university/${platform === 'moellim' ? 'riphah' : platform === 'canvas' ? 'canvas' : 'moodle'}.svg`} alt={platform === 'moellim' ? 'Riphah International University' : ''} width={platform === 'moellim' ? 985 : 30} height={platform === 'moellim' ? 1280 : 30} />;
}
export default function UniversityIdentity({ connected }) {
    const Heading = connected ? 'h2' : 'h1';
    return <header className={styles.universityHero}>
        <div><Heading><span className={styles.universityOriginalTitle}>University</span><span className={styles.universityDesktopTitle}>Connect your university</span></Heading><p>Connect your account to keep course deadlines in one place.</p></div>
    </header>;
}
export function UniversitySharing({ moellim, lastSyncAt }) {
    const [data, setData] = useState(null);
    const [room, setRoom] = useState('');
    const [course, setCourse] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    useEffect(() => {
        const controller = new AbortController();
        api('/moellim/sharing', { signal: controller.signal }).then(setData)
            .catch(err => { if (!controller.signal.aborted) setError(err.message); });
        return () => controller.abort();
    }, [lastSyncAt]);

    async function change(path, method, body, message) {
        setBusy(true);
        setError('');
        setNotice('');
        try {
            await api(path, { method, body });
            setData(await api('/moellim/sharing'));
            setNotice(message);
        } catch (err) { setError(err.message); }
        finally { setBusy(false); }
    }

    return <section className={styles.sharing}>
        <header className={styles.sectionHeading}><h2>Share with a room</h2></header>
        <p>Connect a course to share its deadlines, course name and source links with everyone in a room you manage.
            {moellim && ' Turn on announcements below to share new upload titles and course names. Courses with the same name share this setting. Files and grades stay on Moellim.'}</p>
        {error && <p role="alert" className={styles.errorNotice}>{error}</p>}
        {notice && <p role="status" className={styles.notice}>{notice}</p>}
        {data && <>
            <div className={styles.sharedRooms}>{data.links.map(link => {
                const name = data.rooms.find(row => row.id === link.roomId)?.name || 'Room connection';
                const scope = link.course === '*' ? 'All courses (including future courses)' : link.course;
                const path = `/moellim/sharing/${link.id}`;
                return <div key={link.id}>
                    <div className={styles.sharedCourse}>
                        <strong>{name}</strong><small>{scope}</small>
                        {moellim && <label className={styles.announceUploads}>
                            <Switch checked={link.announceUploads} disabled={busy}
                                aria-label={`Post new uploads in Announcements for ${scope} in ${name}`}
                                onChange={event => change(path, 'PATCH', { announceUploads: event.target.checked },
                                    event.target.checked ? 'New upload titles will appear in Announcements.' : 'Upload announcements turned off. Deadlines will still sync.')} />
                            Post new uploads in Announcements
                        </label>}
                    </div>
                    <button type="button" className={account.quiet} disabled={busy}
                        onClick={() => change(path, 'DELETE', undefined, 'Room disconnected. Previously shared items remain available.')}>
                        {link.course === '*' ? 'Disconnect all courses' : 'Disconnect course'}
                    </button>
                </div>;
            })}</div>
            {!data.rooms.length ? <p>You need to be a room owner or admin to share a university course.</p> :
                <form className={styles.shareForm} onSubmit={event => {
                    event.preventDefault();
                    change('/moellim/sharing', 'POST', { roomId: Number(room), course }, 'Connected. Deadlines now sync with this room.');
                }}>
                    <label className={account.field}>Room
                        <select required disabled={busy} value={room} onChange={event => setRoom(event.target.value)}>
                            <option value="">Choose a room</option>
                            {data.rooms.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
                        </select>
                    </label>
                    <label className={account.field}>Course
                        <select required disabled={busy} value={course} onChange={event => setCourse(event.target.value)}>
                            <option value="">Choose a course</option>
                            <option value="*">All courses (including future courses)</option>
                            {data.courses.map(name => <option key={name}>{name}</option>)}
                        </select>
                    </label>
                    <button disabled={busy} className={account.primary}>{busy ? 'Connecting…' : 'Connect to room'}</button>
                </form>}
        </>}
        <small className={styles.safeNote}>Dates may be specific to the connecting admin. Check your own dates on the university platform. Disconnecting stops updates and keeps existing posts and deadlines.</small>
    </section>;
}
