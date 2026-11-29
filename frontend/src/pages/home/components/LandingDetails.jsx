import { useId, useState } from 'react';
import LandingArt, { LandingIcon } from './LandingArt';
import LandingCta from './LandingCta';
import RoomSetupArt from './RoomSetupArt';
import styles from './LandingDetails.module.css';

const views = [
    {
        id: 'overview', label: 'Overview', icon: 'room',
        title: 'See what needs your attention.',
        text: 'Room announcements, upcoming events, and open deadlines give the team a shared starting point.',
    },
    {
        id: 'chat', label: 'Conversations', icon: 'chat',
        title: 'Keep the discussion with the work.',
        text: 'Use a group for each topic so replies, mentions, and shared files stay easy to find.',
    },
    {
        id: 'board', label: 'Visual Board', icon: 'board',
        title: 'Lay out the pieces together.',
        text: 'Bring related notes and resources onto a visual board your whole room can use.',
    },
];

function OverviewArt() {
    return <>
        <div className={styles.previewFeature}><LandingIcon name="chat" /><div><small>Announcement</small><strong>Review the new layout</strong></div></div>
        <div className={styles.overviewRows}>
            <div><LandingIcon name="calendar" /><span>Team check-in</span><time dateTime="09:00">09:00</time></div>
            <div><LandingIcon name="check" /><span>Prototype brief</span><span>Due Friday</span></div>
        </div>
    </>;
}

export function RoomPreview() {
    const id = useId();
    const [index, setIndex] = useState(0);
    const current = views[index];

    function navigateTabs(event, from) {
        const { key } = event;
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(key)) return;
        event.preventDefault();
        const next = key === 'Home' ? 0 : key === 'End' ? views.length - 1
            : (from + (key === 'ArrowRight' ? 1 : -1) + views.length) % views.length;
        setIndex(next);
        document.getElementById(`${id}-${views[next].id}`)?.focus();
    }

    return (
        <section id="room-preview" className={styles.roomSection} aria-labelledby="room-preview-title">
            <div className={styles.roomLead}>
                <h2 id="room-preview-title">See what goes<br /> into a room.</h2>
                <p>Take a look inside an example project room. Switch views to see where the team plans, talks, and collects ideas.</p>
            </div>
            <div className={styles.preview}>
                <div className={styles.previewBar}>
                    <span className={styles.previewIcon}><LandingIcon name="room" /></span>
                    <strong>Design Studio</strong>
                    <small>Example room</small>
                </div>
                <div className={styles.tabs} role="tablist" aria-label="Example room views">
                    {views.map((view, i) => (
                        <button key={view.id} type="button" role="tab" id={`${id}-${view.id}`}
                            aria-controls={`${id}-panel`} aria-selected={index === i} tabIndex={index === i ? 0 : -1}
                            onClick={() => setIndex(i)} onKeyDown={event => navigateTabs(event, i)}>
                            <LandingIcon name={view.icon} />{view.label}
                        </button>
                    ))}
                </div>
                <div id={`${id}-panel`} className={styles.previewPanel} role="tabpanel" tabIndex={0}
                    aria-labelledby={`${id}-${current.id}`}>
                    <div className={styles.previewContent} key={current.id} data-landing-art>
                        <h3>{current.title}</h3>
                        <p>{current.text}</p>
                        <div className={styles.previewArt} aria-hidden="true">
                            {current.id === 'overview' ? <OverviewArt /> : <LandingArt type={current.id} />}
                        </div>
                    </div>
                </div>
            </div>
        </section>
    );
}

const steps = [
    { title: 'Create a room', text: 'Set up a room for a course, project, or team and give it a name everyone will recognize.' },
    { title: 'Invite your team', text: 'Share your room’s invite link or code so teammates can join from their Compose dashboard.' },
    { title: 'Start working together', text: 'Open a group conversation, add a deadline, or pin your first reference to the Visual Board.' },
    { title: 'Share room updates', text: 'Post an announcement for the whole room when plans change or there’s news everyone should see.' },
    { title: 'Track deadlines and events', text: 'Add due dates and meetings to the room so teammates can see what’s coming up in one place.' },
    { title: 'Review videos together', text: 'Open a recording in the Video Workbench and leave notes tied to the exact moment you’re discussing.' },
];

export function GettingStarted({ signedIn }) {
    const id = useId();
    const [opened, setOpened] = useState(0);

    return (
        <section id="how-it-works" className={styles.startSection} aria-labelledby="start-title">
            <div className={styles.startInner}>
                <div className={styles.startLead}>
                    <h2 id="start-title">Start with<br /> a room.</h2>
                    <p>Set up a place for the next thing your team is working on.</p>
                    <LandingCta to={signedIn ? '/dashboard/rooms/new' : '/register'} className={styles.startLink}>
                        {signedIn ? 'Create a room' : 'Create an account'}
                    </LandingCta>
                </div>
                <div className={styles.startArt}><RoomSetupArt step={opened} /></div>
                <ol className={styles.steps}>
                    {steps.map((step, index) => {
                        const open = opened === index;
                        const panelId = `${id}-${index}`;
                        return <li key={step.title} className={styles.step} data-open={open}>
                            <h3>
                                <button type="button" aria-expanded={open} aria-controls={panelId}
                                    onClick={() => setOpened(open ? null : index)}>
                                    <span className={styles.stepNumber} aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
                                    <span>{step.title}</span>
                                    <span className={styles.stepIcon} aria-hidden="true" />
                                </button>
                            </h3>
                            <div id={panelId} className={styles.stepPanel} aria-hidden={!open}>
                                <div>
                                    <div className={styles.stepReply}>
                                        <p>{step.text}</p>
                                        <span className={styles.replyIcon} aria-hidden="true"><LandingIcon name="chat" /></span>
                                    </div>
                                </div>
                            </div>
                        </li>;
                    })}
                </ol>
            </div>
        </section>
    );
}
