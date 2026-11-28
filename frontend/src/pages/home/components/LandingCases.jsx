import { useEffect, useState } from 'react';
import RoomCover from './RoomCovers';
import { LandingIcon } from './LandingArt';
import styles from './LandingCases.module.css';
import useWorkTrail from './useWorkTrail';

const rooms = [
    { id: 'projects', label: 'Project teams', name: 'Website redesign', steps: [
        ['board', 'Visual Board', 'Pin the brief.', 'Put the brief, sketches and reference links on one board before the first review.'],
        ['video', 'Video Workbench', 'Review the prototype.', 'Leave a note at 02:14 in the walkthrough. The designer can jump straight to the moment you mean.'],
        ['calendar', 'Room deadlines', 'Hand it over.', 'Set a date for final changes so everyone knows when the design is ready to ship.'],
    ] },
    { id: 'students', label: 'Study groups', name: 'Software Engineering', steps: [
        ['room', 'Resource Library', 'Gather the readings.', 'Keep lecture slides, links and the assignment sheet together in a course folder.'],
        ['chat', 'Group conversations', 'Divide the work.', 'Share the folder in your group and agree on who will write each section.'],
        ['calendar', 'University deadlines', 'Check the due date.', 'Connect a course to the room so classmates can see when the assignment is due.'],
    ] },
];

const widePath = 'M8 8 C55 8 170 18 170 100 C170 201 324 200 502 194 S829 229 792 177 C755 125 654 157 605 204 C579 229 565 257 580 300 C483 389 283 363 155 375 C29 388 57 460 111 437 C160 414 134 368 104 394 C68 425 79 494 230 500 C242 574 395 582 586 582 H978';
const slimPath = 'M4 5 C13 12 28 37 28 100 C28 175 9 160 9 200 S28 252 28 300 C28 366 7 375 9 416 C10 456 22 459 21 432 C18 410 7 464 28 500 C45 530 27 575 59 595';

function RouteLine({ slim }) {
    const d = slim ? slimPath : widePath;
    return <svg className={slim ? styles.slimLine : styles.wideLine} viewBox={slim ? "0 0 360 600" : "0 0 1000 600"} preserveAspectRatio="none" aria-hidden="true">
        <path d={d} className={styles.guide} /><path d={d} className={styles.thread} pathLength="1" data-trail-path />
    </svg>;
}

function TrailTip() {
    return <svg className={styles.trailTip} viewBox="-29 -12 35 24" width="35" height="24"
        aria-hidden="true" focusable="false" data-trail-tip>
        <path className={styles.tipPaper} d="M-27-5v10l9 1 4 3L1 0l-15-9-4 3Z" />
        <path className={styles.tipInk} d="m-15-7 13 7-13 7-4-3v-8Z" />
        <path className={styles.tipDetail} d="M-13 0h11m-22-2v4" />
        <circle cx="-13" r="1.6" className={styles.tipEye} />
    </svg>;
}

const stopMotion = ['pin', 'review', 'finish'];

const roomFromHash = () => rooms.findIndex(room => '#' + room.id === window.location.hash);

export default function LandingCases() {
    const [index, setIndex] = useState(() => Math.max(0, roomFromHash()));
    const trail = useWorkTrail();
    const room = rooms[index];
    useEffect(() => {
        function followHash() { const next = roomFromHash(); if (next !== -1) setIndex(next); }
        window.addEventListener('hashchange', followHash);
        return () => window.removeEventListener('hashchange', followHash);
    }, []);

    function choose(i) {
        setIndex(i);
        // Keep a directly linked cover in sync if the visitor switches examples.
        if (roomFromHash() >= 0) window.history.replaceState(window.history.state, '', '#' + rooms[i].id);
    }
    return <section className={styles.cases} aria-labelledby="cases-title">
        <div className={styles.inner}>
            <header className={styles.heading}>
                <h2 id="cases-title">Follow the work<span>.</span></h2>
                <p>Choose a room to explore a project handoff or a week of group work.</p>
            </header>
            <div className={styles.covers} role="group" aria-label="Choose an example room">
                {rooms.map((item, i) => <button id={item.id} type="button" key={item.id}
                    aria-pressed={index === i} aria-controls="room-trail" onClick={() => choose(i)}
                    className={styles.cover} data-study={i === 1}>
                    <span className={styles.poster}><RoomCover study={i === 1} /></span>
                    <span className={styles.caption}>
                        <span><small>{item.label}</small><strong>{item.name}</strong></span>
                        <span className={styles.choiceMark} aria-hidden="true">{index === i ? <LandingIcon name="check" /> : '+'}</span>
                    </span>
                </button>)}
            </div>
            <div className={styles.trail} id="room-trail" ref={trail} role="region" aria-label={room.name + ' walkthrough'}>
                <RouteLine slim={false} /><RouteLine slim />
                <ol className={styles.stops}>
                    {room.steps.map(([icon, label, title, copy], position) => <li key={stopMotion[position]} data-trail-stop={stopMotion[position]}>
                        <span className={styles.stamp} data-trail-stamp><LandingIcon name={icon} /></span>
                        <div className={styles.stopCopy}>
                            <small>{label}</small>
                            <h3>{title}</h3>
                            <p>{copy}</p>
                            <span className={styles.stopCue} aria-hidden="true" />
                        </div>
                    </li>)}
                </ol>
                <TrailTip />
            </div>
        </div>
    </section>;
}
