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
        <div><span>University</span><Heading>Your learning, connected.</Heading><p>Course work, due dates and your team. One place to keep up.</p></div>
        <svg className={styles.universityArt} viewBox="0 0 280 164" fill="none" aria-hidden="true">
            <path d="M18 120c-5-48 65-103 143-80s100 65 75 97" stroke="var(--accent-quiet)" strokeWidth="1.5" strokeDasharray="3 6" />
            <g className={styles.floatingPage}>
                <path d="M40 23h51l17 18v87H28V35a12 12 0 0 1 12-12Z" fill="var(--surface)" stroke="var(--accent-strong)" strokeWidth="2" strokeLinejoin="round" />
                <path d="M91 23v18h17" fill="var(--accent-selection)" stroke="var(--accent-strong)" strokeWidth="2" strokeLinejoin="round" />
                <path d="M42 52h35" stroke="var(--accent)" strokeWidth="4" strokeLinecap="round" />
                <path d="M42 65h47M42 75h30" stroke="var(--text-muted)" strokeWidth="2" strokeLinecap="round" />
                <rect x="40" y="91" width="22" height="22" rx="6" fill="var(--action)" />
                <path d="m46 102 4 4 7-9" stroke="var(--text-on-accent)" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M72 99h20m-20 9h14" stroke="var(--accent-strong)" strokeWidth="2" strokeLinecap="round" />
            </g>
            <g>
                <rect x="133" y="46" width="113" height="91" rx="12" fill="var(--surface)" stroke="var(--accent-strong)" strokeWidth="2" />
                <path d="M145 46h89a12 12 0 0 1 12 12v17H133V58a12 12 0 0 1 12-12Z" fill="var(--action)" />
                <path d="M133 75h113" stroke="var(--accent-strong)" strokeWidth="2" />
                <path d="M159 36v20m61-20v20" stroke="var(--accent-strong)" strokeWidth="3.5" strokeLinecap="round" />
                <path d="M159 46v10m61-10v10" stroke="var(--text-on-accent)" strokeWidth="3.5" strokeLinecap="round" />
                <g fill="var(--accent-selection)" stroke="var(--accent-quiet)" strokeWidth="1.2">
                    <rect x="149" y="87" width="15" height="13" rx="3" /><rect x="181" y="87" width="15" height="13" rx="3" />
                    <rect x="149" y="111" width="15" height="13" rx="3" /><rect x="181" y="111" width="15" height="13" rx="3" />
                </g>
                <rect x="213" y="87" width="15" height="13" rx="3" fill="var(--action)" />
                <path d="m216 93 3 3 6-6" stroke="var(--text-on-accent)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            </g>
            <g className={styles.universityPulse}>
                <circle cx="233" cy="132" r="20" fill="var(--surface)" stroke="var(--accent-strong)" strokeWidth="2" />
                <path d="m224 132 6 6 12-14" stroke="var(--accent-strong)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
            </g>
            <path d="M119 16v8m-4-4h8M261 101v8m-4-4h8" stroke="var(--accent-quiet)" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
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
    return <section className={styles.sharing}><header className={styles.sectionHeading}><h2>Share with a room</h2></header><p>Connect individual courses or all your courses to a room you manage. Their deadlines stay updated for everyone, with room reminders and notifications. Only the task title, due date, course and source link are shared.</p>{error && <p role="alert" className={styles.errorNotice}>{error}</p>}{notice && <p role="status" className={styles.notice}>{notice}</p>}{data && <><div className={styles.sharedRooms}>{data.links.map(link=><div key={link.id}><span><strong>{data.rooms.find(row=>row.id===link.roomId)?.name || 'Room connection'}</strong><small>{link.course === '*' ? 'All courses · includes future courses' : link.course}</small></span><button type="button" className={account.quiet} disabled={busy} onClick={()=>change(`/moellim/sharing/${link.id}`,'DELETE')}>{link.course === '*' ? 'Disconnect all courses' : 'Disconnect course'}</button></div>)}</div>{!data.rooms.length ? <p>You need to be a room owner or admin to share a university course.</p> : <form className={styles.shareForm} onSubmit={event=>{event.preventDefault();change('/moellim/sharing','POST',{roomId:Number(room),course});}}><label className={account.field}>Room<select required disabled={busy} value={room} onChange={e=>setRoom(e.target.value)}><option value="">Choose a room</option>{data.rooms.map(row=><option key={row.id} value={row.id}>{row.name}</option>)}</select></label><label className={account.field}>Course<select required disabled={busy} value={course} onChange={e=>setCourse(e.target.value)}><option value="">Choose a course</option><option value="*">All courses (including future courses)</option>{data.courses.map(name=><option key={name}>{name}</option>)}</select></label><button disabled={busy} className={account.primary}>{busy?'Connecting…':'Connect to room'}</button></form>}</>}<small className={styles.safeNote}>Dates may be specific to the connecting admin. Members should confirm their own dates on the university platform. Disconnecting stops updates; existing room deadlines remain.</small></section>;
}
