import { useState } from 'react';
import { LandingIcon } from './LandingArt';
import styles from './LandingCases.module.css';

const projectStages = [
    {
        label: 'Plan',
        icon: 'board',
        tool: 'Visual Board',
        title: 'Pin the redesign brief',
        detail: 'Collect the brief, rough layouts, and references where everyone can find them.',
        items: ['Project brief', 'Layout references'],
    },
    {
        label: 'Review',
        icon: 'video',
        tool: 'Video Workbench',
        title: 'Review the prototype',
        detail: 'Leave feedback at the exact moment it applies in a recorded walkthrough.',
        items: ['02:14 · Navigation feedback', '04:08 · Mobile layout note'],
    },
    {
        label: 'Ship',
        icon: 'calendar',
        tool: 'Events and deadlines',
        title: 'Coordinate the handoff',
        detail: 'Set a deadline for final changes and schedule a check-in before launch.',
        items: ['Final changes due', 'Launch check-in'],
    },
];

const studyDays = [
    {
        short: 'Mon',
        label: 'Monday',
        items: [
            ['board', 'Share lecture references', 'Visual Board'],
            ['chat', 'Split the assignment sections', 'Group conversation'],
        ],
    },
    {
        short: 'Wed',
        label: 'Wednesday',
        items: [
            ['video', 'Revisit the example at 03:42', 'Video Workbench'],
            ['calendar', 'Meet for a study session', 'Room event'],
        ],
    },
    {
        short: 'Fri',
        label: 'Friday',
        items: [
            ['calendar', 'Check the submission deadline', 'Room deadline'],
            ['chat', 'Post what’s ready to submit', 'Group conversation'],
        ],
    },
];

function ProjectExample() {
    const [stage, setStage] = useState(0);
    const current = projectStages[stage];

    return (
        <div className={styles.projectExample}>
            <div className={styles.exampleHeader}>
                <span className={styles.exampleIcon}><LandingIcon name="room" /></span>
                <div><strong>Website redesign</strong><small>Example project room</small></div>
            </div>
            <div className={styles.stageTrack} style={{ '--stage': stage }} role="group" aria-label="Project stages">
                {projectStages.map(({ label }, index) => (
                    <button key={label} type="button" aria-pressed={index === stage} onClick={() => setStage(index)}>
                        {label}
                    </button>
                ))}
            </div>
            <div className={styles.projectPreview} aria-live="polite">
                <div className={styles.stageCard} key={current.label}>
                    <span className={styles.tool}><LandingIcon name={current.icon} />{current.tool}</span>
                    <h3>{current.title}</h3>
                    <p>{current.detail}</p>
                    <ul className={styles.stageItems}>
                        {current.items.map(item => <li key={item}><LandingIcon name="check" />{item}</li>)}
                    </ul>
                </div>
            </div>
        </div>
    );
}

function StudyExample() {
    const [day, setDay] = useState(0);
    const current = studyDays[day];

    return (
        <div className={styles.studyExample}>
            <div className={styles.exampleHeader}>
                <span className={styles.exampleIcon}><LandingIcon name="calendar" /></span>
                <div><strong>Software Engineering</strong><small>Example study week</small></div>
            </div>
            <div className={styles.studyWeek}>
                <div className={styles.days} role="group" aria-label="Study week days">
                    {studyDays.map(({ label, short }, index) => (
                        <button key={label} type="button" aria-label={label} aria-pressed={index === day} onClick={() => setDay(index)}>
                            <span>{short}</span><span className={styles.dayMark} aria-hidden="true" />
                        </button>
                    ))}
                </div>
                <div className={styles.studyPreview} aria-live="polite">
                    <div key={current.label} className={styles.dayCard}>
                        <h3>{current.label}</h3>
                        <ul className={styles.studyItems}>
                            {current.items.map(([icon, title, tool]) => (
                                <li key={title}>
                                    <span className={styles.studyIcon}><LandingIcon name={icon} /></span>
                                    <div><strong>{title}</strong><small>{tool}</small></div>
                                </li>
                            ))}
                        </ul>
                    </div>
                </div>
            </div>
        </div>
    );
}

export default function LandingCases() {
    return <>
        <section id="projects" className={styles.project} aria-labelledby="projects-title">
            <div className={styles.lead}>
                <span className={styles.eyebrow}>For project teams</span>
                <h2 id="projects-title">Take a project from first brief to launch.</h2>
                <p>Give your team a shared room to collect decisions, review a demo, and keep handoff dates visible. Try each stage of a website redesign to see where the work goes.</p>
            </div>
            <ProjectExample />
        </section>
        <section id="students" className={styles.study} aria-labelledby="students-title">
            <div className={styles.lead}>
                <span className={styles.eyebrow}>For students</span>
                <h2 id="students-title">Keep group work on the same page.</h2>
                <p>Plan an assignment with classmates, keep lecture links together, and mark the moments you want to revisit. Pick a day to see what a study room can help you organize.</p>
            </div>
            <StudyExample />
        </section>
    </>;
}
