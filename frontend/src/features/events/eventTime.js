export const REMINDERS = [[15, '15 minutes before'], [30, '30 minutes before'], [60, '1 hour before'], [120, '2 hours before'], [1440, '1 day before'], [10080, '1 week before']];
export function timeZone() { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; }
export function formatEventTime(value, zone = timeZone()) {
    return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short', timeZone: zone || timeZone() }).format(new Date(value));
}
export function localDateTime(value) {
    const date = new Date(value);
    const pad = value => String(value).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
