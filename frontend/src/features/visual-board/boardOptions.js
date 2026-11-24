export const colors = [
    ['lavender', 'Lavender'],
    ['paper', 'White'],
    ['yellow', 'Yellow'],
    ['mint', 'Mint'],
];
export const kinds = {
    note: 'Sticky note',
    heading: 'Heading',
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
