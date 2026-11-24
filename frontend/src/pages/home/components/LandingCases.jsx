import { useEffect, useRef, useState } from 'react';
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

const projectRoute = 'M100 54C175 54 226 22 300 22S425 54 500 54';

function useExampleEntrance() {
    const ref = useRef(null);

    useEffect(() => {
        const element = ref.current;
        if (!('IntersectionObserver' in window)) return;
        const observer = new IntersectionObserver(([entry]) => {
            if (entry.intersectionRatio < .2) return;
            element.dataset.entered = 'true';
            observer.disconnect();
        }, { threshold: .2 });
        observer.observe(element);
        return () => observer.disconnect();
    }, []);

    return ref;
}

function ProjectArtifact({ stage }) {
    return <svg className={styles.artifact} viewBox="0 0 132 100" fill="none" aria-hidden="true">
        <path className={styles.artifactGrid} d="M12 21h108M12 40h108M12 59h108M12 78h108M28 12v76m19-76v76m19-76v76m19-76v76m19-76v76" />
        {stage === 0 && <>
            <rect className={styles.artifactPanel} x="27" y="27" width="53" height="52" rx="6" transform="rotate(-13 53 53)" />
            <g transform="rotate(11 78 50)">
                <rect className={styles.artifactPanel} x="53" y="21" width="51" height="55" rx="6" />
                <circle className={styles.artifactAccent} cx="78" cy="21" r="5" />
                <path className={styles.artifactInk} d="M64 40h28m-28 8h24m-24 8h15" />
            </g>
        </>}
        {stage === 1 && <>
            <rect className={styles.artifactPanel} x="20" y="19" width="92" height="62" rx="7" />
            <path className={styles.artifactInk} d="M29 67h74M43 64v6m42-6v6" />
            <circle className={styles.artifactAccent} cx="66" cy="67" r="4" />
            <path className={styles.artifactAccent} d="M60 31l15 10-15 10z" />
        </>}
        {stage === 2 && <>
            <rect className={styles.artifactPanel} x="29" y="23" width="74" height="58" rx="8" />
            <path className={styles.artifactInk} d="M29 40h74M48 18v11m36-11v11" />
            <circle className={styles.artifactAccent} cx="66" cy="60" r="13" />
            <path className={styles.artifactCheck} d="m60 60 4 4 8-9" />
        </>}
    </svg>;
}

function ProjectExample() {
    const [stage, setStage] = useState(0);
    const example = useExampleEntrance();
    const current = projectStages[stage];
    const progress = stage * 50;

    return (
        <div className={styles.projectExample} ref={example}>
            <div className={styles.exampleHeader}>
                <span className={styles.exampleIcon}><LandingIcon name="room" /></span>
                <div><strong>Website redesign</strong><small>Example project room</small></div>
            </div>
            <div className={styles.stageTrack} role="group" aria-label="Project stages">
                <svg className={styles.projectRoute} viewBox="0 0 600 76" preserveAspectRatio="none" aria-hidden="true">
                    <path className={styles.routeBase} d={projectRoute} pathLength="100" />
                    <path className={styles.routeActive} d={projectRoute} pathLength="100" strokeDashoffset={100 - progress} />
                    <circle className={styles.routeMarker} r="5"
                        style={{ offsetPath: `path('${projectRoute}')`, offsetDistance: `${progress}%` }} />
                </svg>
                {projectStages.map(({ label }, index) => (
                    <button key={label} type="button" aria-pressed={index === stage} data-passed={index < stage}
                        onClick={() => setStage(index)}>
                        <span>{label}</span>
                    </button>
                ))}
            </div>
            <div className={styles.projectPreview} aria-live="polite">
                <div className={styles.stageCard} key={current.label}>
                    <div className={styles.stageCopy}>
                        <span className={styles.tool}><LandingIcon name={current.icon} />{current.tool}</span>
                        <h3>{current.title}</h3>
                        <p>{current.detail}</p>
                        <ul className={styles.stageItems}>
                            {current.items.map(item => <li key={item}><LandingIcon name="check" />{item}</li>)}
                        </ul>
                    </div>
                    <ProjectArtifact stage={stage} />
                </div>
            </div>
        </div>
    );
}

function StudyDay({ day }) {
    const current = studyDays[day];

    return <>
        <h3>{current.label}</h3>
        <ul className={styles.studyItems}>
            {current.items.map(([icon, title, tool]) => (
                <li key={title}>
                    <span className={styles.studyIcon}><LandingIcon name={icon} /></span>
                    <div><strong>{title}</strong><small>{tool}</small></div>
                </li>
            ))}
        </ul>
    </>;
}

function StudyExample() {
    const [selection, setSelection] = useState({ day: 0, previous: null });
    const { day, previous } = selection;
    const example = useExampleEntrance();
    const swipe = useRef(null);

    function selectDay(index) {
        const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        setSelection(current => current.day === index ? current : { day: index, previous: reducedMotion ? null : current.day });
    }

    function startSwipe(event) {
        if (event.pointerType === 'touch' && event.isPrimary) {
            swipe.current = { x: event.clientX, y: event.clientY };
        }
    }

    function finishSwipe(event) {
        if (event.pointerType !== 'touch' || !event.isPrimary || !swipe.current) return;
        const x = event.clientX - swipe.current.x;
        const y = event.clientY - swipe.current.y;
        swipe.current = null;
        if (Math.abs(x) < 44 || Math.abs(x) <= Math.abs(y) * 1.4) return;
        selectDay(Math.max(0, Math.min(studyDays.length - 1, day - Math.sign(x))));
    }

    return (
        <div className={styles.studyExample} ref={example}>
            <div className={styles.exampleHeader}>
                <span className={styles.exampleIcon}><LandingIcon name="calendar" /></span>
                <div><strong>Software Engineering</strong><small>Example study week</small></div>
            </div>
            <div className={styles.studyWeek}>
                <div className={styles.days} role="group" aria-label="Study week days">
                    {studyDays.map(({ label, short }, index) => (
                        <button key={label} type="button" aria-label={label} aria-pressed={index === day} onClick={() => selectDay(index)}>
                            <span>{short}</span><span className={styles.dayMark} aria-hidden="true" />
                        </button>
                    ))}
                </div>
                <div className={styles.studyPreview} data-direction={day < previous ? 'back' : 'forward'}
                    onPointerDown={startSwipe} onPointerUp={finishSwipe} onPointerCancel={() => { swipe.current = null; }}>
                    <div className={styles.studySheets} aria-live="polite">
                        <div key={day} className={styles.dayCard} data-turn={previous !== null}><StudyDay day={day} /></div>
                    </div>
                    {previous !== null && <div className={styles.turnSheet} key={previous} aria-hidden="true"
                        onAnimationEnd={() => setSelection(current => current.day === day && current.previous === previous
                            ? { day, previous: null } : current)}>
                        <StudyDay day={previous} />
                    </div>}
                </div>
            </div>
        </div>
    );
}

export default function LandingCases() {
    return <>
        <section id="projects" className={styles.project} aria-labelledby="projects-title">
            <div className={styles.sectionInner}>
                <div className={styles.lead}>
                    <span className={styles.eyebrow}>For project teams</span>
                    <h2 id="projects-title">Take a project from first brief to launch.</h2>
                    <p>Give your team a shared room to collect decisions, review a demo, and keep handoff dates visible. Try each stage of a website redesign to see where the work goes.</p>
                </div>
                <ProjectExample />
            </div>
        </section>
        <section id="students" className={styles.study} aria-labelledby="students-title">
            <div className={styles.sectionInner}>
                <div className={styles.lead}>
                    <span className={styles.eyebrow}>For students</span>
                    <h2 id="students-title">Keep group work on the same page.</h2>
                    <p>Plan an assignment with classmates, keep lecture links together, and mark the moments you want to revisit. Pick a day to see what a study room can help you organize.</p>
                </div>
                <StudyExample />
            </div>
        </section>
    </>;
}
