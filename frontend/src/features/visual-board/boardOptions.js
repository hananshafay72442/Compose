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
    resource: 'Library resource',
    event: 'Event',
    deadline: 'Deadline',
    task: 'Room task',
    'video-note': 'Video note',
};
export const sourceKinds = ['resource', 'file', 'announcement', 'event', 'deadline', 'task', 'video-note'];

export function pinTitle(pin) {
    return pin.title || `${kinds[pin.kind]} unavailable`;
}
