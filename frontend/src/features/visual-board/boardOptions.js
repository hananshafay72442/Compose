export const colors = [
    ['lavender', 'Lavender'],
    ['paper', 'White'],
    ['yellow', 'Yellow'],
    ['mint', 'Mint'],
];
const whiteboardPaper = { lavender: '#e5d8f8', paper: '#ffdfca', yellow: '#ffedab', mint: '#cdebd7' };

export function whiteboardCardColor(color) {
    return whiteboardPaper[color] || whiteboardPaper.paper;
}
export const kinds = {
    note: 'Sticky note',
    heading: 'Heading',
    checklist: 'Checklist',
    link: 'Link',
    file: 'Shared file',
    announcement: 'Announcement',
    document: 'Shared document',
    resource: 'Library resource',
    event: 'Event',
    deadline: 'Deadline',
    task: 'Room task',
    'video-note': 'Video note',
};
export const sourceKinds = ['document', 'resource', 'file', 'announcement', 'event', 'deadline', 'task', 'video-note'];

export function pinTitle(pin) {
    return pin.title || `${kinds[pin.kind]} unavailable`;
}
