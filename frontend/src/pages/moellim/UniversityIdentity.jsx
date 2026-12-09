import RoomGlyph from '../../features/rooms/avatars/RoomGlyph';
import { useEffect, useState } from 'react';
import { api } from '../../api';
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
export function UniversitySharing() {
    const [data,setData] = useState(null), [room,setRoom] = useState(''), [course,setCourse] = useState('');
    const [busy,setBusy] = useState(false), [error,setError] = useState(''), [notice,setNotice] = useState('');
    useEffect(() => { const controller=new AbortController();api('/moellim/sharing',{signal:controller.signal}).then(setData).catch(err=>{if(!controller.signal.aborted)setError(err.message);});return()=>controller.abort(); },[]);
    async function change(path,method,body) {
        setBusy(true);setError('');setNotice('');
        try {await api(path,{method,body});setData(await api('/moellim/sharing'));setNotice(method === 'POST' ? 'Courses connected. Deadlines are shared with all room members.' : 'Room disconnected. Existing room deadlines stay available.');}
        catch(err){setError(err.message);}finally{setBusy(false);}
    }
    return <section className={styles.sharing}><header className={styles.sectionHeading}><h2>Share with a room</h2></header><p>Connect individual courses or all your courses to a room you manage. Their deadlines stay updated for everyone, with room reminders and notifications. Only the task title, due date, course and source link are shared.</p>{error && <p role="alert" className={styles.errorNotice}>{error}</p>}{notice && <p role="status" className={styles.notice}>{notice}</p>}{data && <><div className={styles.sharedRooms}>{data.links.map(link=><div key={link.id}><span><strong>{data.rooms.find(row=>row.id===link.roomId)?.name || 'Room connection'}</strong><small>{link.course === '*' ? 'All courses (including future courses)' : link.course}</small></span><button type="button" className={account.quiet} disabled={busy} onClick={()=>change(`/moellim/sharing/${link.id}`,'DELETE')}>{link.course === '*' ? 'Disconnect all courses' : 'Disconnect course'}</button></div>)}</div>{!data.rooms.length ? <p>You need to be a room owner or admin to share a university course.</p> : <form className={styles.shareForm} onSubmit={event=>{event.preventDefault();change('/moellim/sharing','POST',{roomId:Number(room),course});}}><label className={account.field}>Room<select required disabled={busy} value={room} onChange={e=>setRoom(e.target.value)}><option value="">Choose a room</option>{data.rooms.map(row=><option key={row.id} value={row.id}>{row.name}</option>)}</select></label><label className={account.field}>Course<select required disabled={busy} value={course} onChange={e=>setCourse(e.target.value)}><option value="">Choose a course</option><option value="*">All courses (including future courses)</option>{data.courses.map(name=><option key={name}>{name}</option>)}</select></label><button disabled={busy} className={account.primary}>{busy?'Connecting…':'Connect to room'}</button></form>}</>}<small className={styles.safeNote}>Dates may be specific to the connecting admin. Members should confirm their own dates on the university platform. Disconnecting stops updates; existing room deadlines remain.</small></section>;
}

