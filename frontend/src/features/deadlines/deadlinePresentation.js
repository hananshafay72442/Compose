import { useEffect, useState } from 'react';

const minute = 60_000;
const day = 86_400_000;
const formatters = new Map();

export function useDeadlineClock(enabled = true) {
    const [now, setNow] = useState(Date.now);
    useEffect(() => {
        if (!enabled) return;
        function tick() {
            if (!document.hidden) setNow(Date.now());
        }
        const timer = setInterval(tick, 10_000);
        document.addEventListener('visibilitychange', tick);
        return () => {
            clearInterval(timer);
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

function calendarDay(formatter, value) {
    const parts = Object.fromEntries(formatter.formatToParts(value).map(part => [part.type, part.value]));
    return Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day));
}

// Calendar groups follow the selected time zone. Time remaining uses elapsed time.
export function deadlineTime(value, zone, now) {
    const due = new Date(value);
    const formats = formatsFor(zone);
    const daysAway = (calendarDay(formats.calendar, due) - calendarDay(formats.calendar, now)) / day;
    const remaining = due.getTime() - now;
    return {
        date: formats.date.format(due),
        time: formats.time.format(due),
        group: remaining <= 0 ? 'Overdue' : daysAway === 0 ? 'Today' : daysAway === 1 ? 'Tomorrow' : 'Coming up',
        remaining,
    };
}

export function deadlineCountdown(remaining, completed) {
    if (completed) return { state: 'completed', text: 'Completed' };
    if (remaining <= 0) return { state: 'overdue', text: 'Overdue' };
    const state = remaining <= 60 * minute ? 'soon' : 'upcoming';
    const total = Math.floor(remaining / minute);
    if (total === 0) return { state, text: '<1m left', label: 'Less than one minute left' };
    const units = [
        [Math.floor(total / 1440), 'd', 'day'],
        [Math.floor(total / 60) % 24, 'h', 'hour'],
        [total % 60, 'm', 'minute'],
    ].filter(([value]) => value > 0);
    return {
        state,
        text: units.map(([value, short]) => `${value}${short}`).join(' ') + ' left',
        label: units.map(([value, , name]) => `${value} ${name}${value === 1 ? '' : 's'}`).join(', ') + ' left',
    };
}

export function deadlineSource(row) {
    if (row.source !== 'moellim') return { provider: null, name: row.roomName };
    const [provider, ...course] = (row.roomName || '').split(' · ');
    return { provider: course.length ? provider : 'University', name: course.length ? course.join(' · ') : provider };
}
