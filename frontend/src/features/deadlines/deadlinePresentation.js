import { useEffect, useState } from 'react';

const day = 86_400_000;
const formatters = new Map();

export const deadlineLabels = {
    overdue: 'Overdue',
    past: 'Past event',
    today: 'Today',
    tomorrow: 'Tomorrow',
    upcoming: 'Coming up',
    completed: 'Completed',
};

export function useDeadlineClock(enabled = true) {
    const [now, setNow] = useState(Date.now);
    useEffect(() => {
        if (!enabled) return;
        let timer;
        function tick() {
            clearTimeout(timer);
            if (document.hidden) return;
            const current = Date.now();
            setNow(current);
            timer = setTimeout(tick, 1000 - current % 1000);
        }
        timer = setTimeout(tick, 0);
        document.addEventListener('visibilitychange', tick);
        return () => {
            clearTimeout(timer);
            document.removeEventListener('visibilitychange', tick);
        };
    }, [enabled]);
    return now;
}

function formatsFor(zone) {
    if (!formatters.has(zone)) {
        formatters.set(zone, {
            calendar: new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }),
            date: new Intl.DateTimeFormat('en', { timeZone: zone, day: 'numeric', month: 'short', year: 'numeric' }),
            time: new Intl.DateTimeFormat('en', { timeZone: zone, hour: 'numeric', minute: '2-digit', hour12: true }),
        });
    }
    return formatters.get(zone);
}

export function deadlineDay(value, zone) {
    const parts = Object.fromEntries(formatsFor(zone).calendar.formatToParts(value).map(part => [part.type, part.value]));
    return Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day));
}

// Calendar groups follow the selected time zone. Time remaining uses elapsed time.
export function deadlineDate(value, zone, dateOnly) {
    const due = new Date(value);
    const formats = formatsFor(zone);
    if (dateOnly) {
        const day = new Date(dateOnly + 'T12:00:00Z');
        return {
            date: new Intl.DateTimeFormat('en', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' }).format(day),
            time: 'All day',
            day: Date.parse(dateOnly + 'T00:00:00Z'), timestamp: due.getTime(),
        };
    }
    return {
        date: formats.date.format(due),
        time: formats.time.format(due),
        day: deadlineDay(due, zone),
        timestamp: due.getTime(),
    };
}

export function deadlineDaysRemaining(due, today) {
    return Math.max(0, Math.round((due.day - today) / day));
}

export function deadlineState(due, today, now, completed, isEvent = false) {
    if (completed) return 'completed';
    if (due.timestamp <= now) return isEvent ? 'past' : 'overdue';
    if (due.day === today) return 'today';
    return due.day === today + day ? 'tomorrow' : 'upcoming';
}

export function deadlineCountdown(remaining) {
    const seconds = Math.ceil(remaining / 1000);
    return [
        { value: Math.floor(seconds / 86400), short: 'Days', unit: 'day' },
        { value: Math.floor(seconds / 3600) % 24, short: 'Hrs', unit: 'hour' },
        { value: Math.floor(seconds / 60) % 60, short: 'Min', unit: 'minute' },
        { value: seconds % 60, short: 'Sec', unit: 'second' },
    ];
}

export function deadlineSource(row) {
    if (row.source !== 'moellim') return { provider: null, name: row.roomName };
    const [provider, ...course] = (row.roomName || '').split(' · ');
    return { provider: course.length ? provider : 'University', name: course.length ? course.join(' · ') : provider };
}
