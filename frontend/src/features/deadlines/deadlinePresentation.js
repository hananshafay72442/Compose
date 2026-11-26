// Calendar labels use the display time zone; countdowns use elapsed time.
export function deadlineTime(value, zone, now) {
    const due = new Date(value);
    const date = new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' });
    const dayKey = value => {
        const parts = Object.fromEntries(date.formatToParts(new Date(value)).map(part => [part.type, part.value]));
        return `${parts.year}-${parts.month}-${parts.day}`;
    };
    const today = dayKey(now);
    const tomorrow = new Date(Date.parse(`${today}T00:00:00Z`) + 86400000).toISOString().slice(0, 10);
    const key = dayKey(value);
    const delta = due.getTime() - now;
    const overdue = delta < 0;
    const days = Math.round((Date.parse(`${key}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000);
    return {
        day: new Intl.DateTimeFormat('en', { timeZone: zone, day: '2-digit' }).format(due),
        month: new Intl.DateTimeFormat('en', { timeZone: zone, month: 'short' }).format(due),
        date: new Intl.DateTimeFormat('en', { timeZone: zone, weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }).format(due),
        time: new Intl.DateTimeFormat('en', { timeZone: zone, hour: 'numeric', minute: '2-digit', hour12: true }).format(due),
        group: overdue ? 'Overdue' : key === today ? 'Today' : key === tomorrow ? 'Tomorrow' : 'Coming up',
        status: overdue ? 'Overdue' : delta < 3600000 ? `Due in ${Math.max(1, Math.ceil(delta / 60000))} min` : key === today ? 'Due today' : days === 1 ? 'Due tomorrow' : `In ${days} days`,
        overdue,
    };
}
