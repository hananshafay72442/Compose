import { useEffect, useState } from 'react';
import { FILE_SIZE_LABEL } from '../../app/uploadLimits.js';
import { api } from '../../api';
import { Link } from 'react-router';
import AccountNavigation from '../../features/account/AccountNavigation';
import SupportGuide from './SupportGuide';
import TicketConversation from './TicketConversation';
import styles from './SupportPage.module.css';

const answers = [
    { topic: 'Rooms', title: 'How do I create or join a room?', text: 'Choose New to create a room and pick its purpose and picture. To join, choose Join and enter the invitation code shared by a room member. Rooms that require approval will wait for an admin to approve your request.' },
    { topic: 'Rooms', title: 'Where are the room tools and settings?', text: 'Open Tools in the room sidebar to find the resource library, documents, boards, video workbench and other available tools. Use the settings button in the room header to manage the room. Admins control which features and permissions are available.' },
    { topic: 'Rooms', title: 'How do invitations and room permissions work?', text: 'Use Invite in the room header to copy the invitation code or link. Room admins can control messaging, file sharing, group creation and joining. Only the owner can delete a room or transfer ownership. Rotating an invitation code expires the previous invitation.' },
    { topic: 'Messages', title: 'How do I reply, edit or select messages?', text: 'Open the message’s three-dot menu or press and hold it on a touch screen. You can also double-click a message to reply. Your text messages can be edited for 15 minutes after sending. Select lets you copy, forward text messages or delete multiple messages when you have permission.' },
    { topic: 'Messages', title: 'Can I schedule a message or share a file?', text: `Use the clock beside the message composer to schedule a message and manage scheduled sends. Use the attachment button to share a supported file up to ${FILE_SIZE_LABEL}. Room admins may disable uploads, set a storage limit or require approval before files appear.` },
    { topic: 'Account & alerts', title: 'Why am I missing notifications?', text: 'Check notification settings and enable device notifications on this browser. Confirm that browser and device permissions allow them, and that the room is not muted. On iPhone or iPad, add Compose to your Home Screen before enabling web push. Closed-site alerts depend on the server running and your device accepting push notifications.', link: '/dashboard/settings', label: 'Open notification settings' },
    { topic: 'Account & alerts', title: 'How do deadline reminders work?', text: 'In Settings, choose how long before a room deadline you want a reminder. Check your display time zone if a due time looks wrong. You can review your notifications from the bell or the Notifications tab on mobile.', link: '/dashboard/deadlines', label: 'View deadlines' },
    { topic: 'Account & alerts', title: 'Why won’t my Moellim account connect?', text: 'University Credentials tries the API first and falls back to a university web session when token issuance is disabled. Web sessions import courses and pending work with due dates, and may expire; disconnect and reconnect if requested. Full activity synchronization needs an API service enabled by the university. CAPTCHA or additional sign-in steps may prevent web connections.', link: '/dashboard/university', label: 'Open Moellim' },
    { topic: 'Account & alerts', title: 'How do I update or delete my account?', text: 'Open Profile to change your name, bio or avatar, manage linked sign-in accounts, or change your password when available. Account deletion is also in Profile and requires a recent sign-in. Review the deletion confirmation for how shared content and room ownership are handled.', link: '/dashboard/profile', label: 'Open profile' },
];
const topics = ['All', 'Rooms', 'Messages', 'Account & alerts'];

export default function SupportPage() {
    const [query, setQuery] = useState('');
    const [topic, setTopic] = useState('All');
    const filtered = answers.filter(answer => (topic === 'All' || answer.topic === topic)
        && `${answer.title} ${answer.text}`.toLowerCase().includes(query.trim().toLowerCase()));
    return <section className={styles.page}>
        <AccountNavigation />
        <header className={styles.hero}>
            <div className={styles.heroCopy}><p className={styles.eyebrow}>Compose support</p><h1>How can we help?</h1><p>Find an answer or tell us what went wrong.</p></div>
                <label data-search-field className={styles.search}><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="6" /><path d="m15 15 5 5" /></svg>
                    <input type="search" aria-label="Search help" placeholder="Search rooms, messages, notifications…" value={query} onChange={event => setQuery(event.target.value)} />
                </label>
            <SupportGuide facing="left" className={styles.heroArt} />
        </header>
        <div className={styles.layout}>
            <section className={styles.help} aria-label="Help articles">
                <div className={styles.topics} role="group" aria-label="Help topics">{topics.map(value => <button type="button" key={value} aria-pressed={topic === value} onClick={() => setTopic(value)}>{value}</button>)}</div>
                <div className={styles.questions}>{filtered.map(answer => <details key={answer.title}>
                    <summary>{answer.title}<span aria-hidden="true">+</span></summary>
                    <div><p>{answer.text}</p>{answer.link && <Link to={answer.link}>{answer.label} <span aria-hidden="true">→</span></Link>}</div>
                </details>)}</div>
                {!filtered.length && <div className={styles.noResults}><h2>No matching answers</h2><p>Try a different search or share feedback with us.</p><button type="button" onClick={() => { setQuery(''); setTopic('All'); }}>Show all help</button></div>}
            </section>
            <FeedbackPanel />
        </div>
    </section>;
}

function FeedbackPanel() {
    const [tickets, setTickets] = useState([]);
    const [loading, setLoading] = useState(true);
    const [selected, setSelected] = useState(null);
    const [error, setError] = useState('');
    useEffect(() => {
        const controller = new AbortController();
        api('/support', { signal: controller.signal }).then(data => setTickets(data.tickets)).catch(err => {
            if (!controller.signal.aborted) setError(err.message);
        }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
        return () => controller.abort();
    }, []);
    return <aside className={styles.report} aria-labelledby="feedback-title" data-startup-pending={loading}>
        <h2 id="feedback-title">Feedback</h2>
        <p>Share your experience with Compose or suggest an improvement.</p>
        <Link className={styles.primary} to="/feedback">Leave feedback <span aria-hidden="true">→</span></Link>
        {error && <p role="alert" className={styles.formError}>{error}</p>}
        {tickets.length > 0 && <section className={styles.ticketList} aria-label="Your submissions"><h3>Your submissions</h3>
            {tickets.map(ticket => <div key={ticket.id}><span><small>#{ticket.id} · {({ feedback: 'Feedback', problem: 'Problem', suggestion: 'Suggestion', access: 'Accessibility', privacy: 'Privacy', security: 'Security' }[ticket.kind] || 'Report')}</small><strong><button type="button" className={styles.ticketLink} onClick={() => setSelected(ticket.id)}>{ticket.title}</button></strong></span><span className={styles.ticketStatus}>{({open:'Pending',pending:'Pending',resolved:'Resolved',closed:'Closed'})[ticket.status] || ticket.status}</span></div>)}
        </section>}
        {selected !== null && <TicketConversation key={selected} ticketId={selected} onClose={() => setSelected(null)} onChange={ticket => setTickets(current => current.map(row => row.id === ticket.id ? {...row, status:ticket.status} : row))} />}
    </aside>;
}
