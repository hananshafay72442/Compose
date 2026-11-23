export const lanes = [
    ['ideas', 'Ideas'],
    ['progress', 'In progress'],
    ['updates', 'Team updates'],
];
export const colors = [
    ['lavender', 'Lavender'],
    ['paper', 'White'],
    ['yellow', 'Yellow'],
    ['mint', 'Mint'],
];
export const kinds = {
    note: 'Sticky note',
    checklist: 'Checklist',
    link: 'Link',
    file: 'Shared file',
    announcement: 'Announcement',
    event: 'Event',
    deadline: 'Deadline',
};
export const sourceKinds = ['file', 'announcement', 'event', 'deadline'];

export function pinTitle(pin) {
    return pin.title || `${kinds[pin.kind]} unavailable`;
}
