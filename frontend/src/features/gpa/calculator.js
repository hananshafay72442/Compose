// Work in hundredths of a mark/credit and ten-thousandths of a point.
// Only the displayed average is rounded, never the semester subtotals.
const hundredths = value => Math.round(value * 100);

export function pointsFor(mark, rules) {
    const band = rules.bands.find(row => mark >= row.minimum);
    const deficit = Math.max(0, hundredths(rules.fullAt) - hundredths(mark));
    const points = rules.mode === 'bands' ? hundredths(band.points) * 100
        : mark < rules.zeroBelow ? 0
        : Math.max(0, hundredths(rules.maximum) * 100 - deficit * hundredths(rules.deduction));
    return { grade: band.grade, points: points / 10000 };
}

export function summarize(courses, rules) {
    let credits = 0, weighted = 0, graded = 0;
    for (const { credits: hours, mark } of courses) {
        if (mark == null) continue;
        const { points } = pointsFor(mark, rules);
        credits += hundredths(hours);
        weighted += Math.round(points * 10000) * hundredths(hours);
        graded++;
    }
    return {
        graded, credits: credits / 100, weighted: weighted / 1000000,
        average: credits ? Math.round(weighted / (credits * 100)) / 100 : null,
    };
}

// A stored mark is a snapshot. Only explicit personal edits override room details.
export function mergeCourses(shared, personal) {
    const saved = new Map(personal.courses.map(course => [course.id, course]));
    const ids = new Set(shared.map(course => course.id));
    return [
        ...shared.filter(course => !personal.hidden.includes(course.id)).map(course => {
            const mine = saved.get(course.id);
            return mine?.custom ? { ...mine, semester: course.semester } : { ...course, mark: mine?.mark ?? null };
        }),
        ...personal.courses.filter(course => !ids.has(course.id)),
    ];
}

export function personalRecord(shared, courses, hidden) {
    const ids = new Set(shared.map(course => course.id));
    return {
        courses: courses.filter(course => course.custom || course.mark != null || !ids.has(course.id)),
        hidden: hidden.filter(id => ids.has(id)),
    };
}

// Reuse the ID so the admin's mark stays attached to a single course after publishing.
export function roomCourse({ id, semester, name, credits }) {
    return { id, semester, name: name.trim(), credits: Number(credits) };
}

export function coursesToCopy(draft, mine) {
    const ids = new Set(draft.map(course => course.id));
    const key = course => course.semester + ':' + course.name.trim().toLowerCase().replace(/\s+/g, ' ');
    const names = new Set(draft.map(key));
    const additions = [];
    for (const course of mine) {
        if (ids.has(course.id) || names.has(key(course))) continue;
        additions.push(roomCourse(course));
        names.add(key(course));
    }
    return additions;
}
