const nav = path => 'nav[aria-label="Dashboard navigation"] a[href="' + path + '"]';
const room = label => 'nav[aria-label="Room navigation"] a[aria-label="' + label + '"]';

export const workspaceSteps = [
    { title: 'Welcome to Compose.', description: 'A shared space for your projects, university work and ideas. Let’s show you around.' },
    { title: 'Everything at a glance', description: 'See the latest announcements and upcoming deadlines from your rooms, all in one place.', targets: ['[data-tour="dashboard-updates"]'] },
    { title: 'Find your people', description: 'Create a room for your project or join your team using an invitation code.', targets: ['[data-tour="room-actions"]', nav('/dashboard/rooms')] },
    { title: 'Work together', description: 'Inside a room, chat with teammates, share resources and use collaborative tools. We’ll show you around your first room.', targets: [nav('/dashboard/rooms'), '[data-tour="room-actions"]'] },
    { title: 'Stay ahead of deadlines', description: 'Use Calendar to keep track of upcoming work and important dates.', targets: [nav('/dashboard/calendar')] },
    { title: 'Organize your university work', description: 'Access your courses and university synchronization from one dedicated space.', targets: [nav('/dashboard/university')] },
    { title: 'You’re ready to compose.', description: 'Create your first room or join your team to get started.' },
];

export const roomSteps = [
    { title: 'Welcome to your room.', description: 'This is where your team works together. Take a quick look at your collaboration tools.' },
    { title: 'Conversations', description: 'Open a group to chat, share updates and coordinate with your teammates.', targets: ['[data-tour="room-conversations"]', room('Conversations'), '#room-sidebar [aria-label="Choose a group"]', '#room-sidebar'] },
    { title: 'Announcements', description: 'Keep track of important room updates.', targets: ['[data-tour="room-announcements"]', room('Announcements')] },
    { title: 'Room deadlines', description: 'See what is due and track shared deadlines.', targets: ['[data-tour="room-deadlines"]', room('Deadlines')] },
    { title: 'Resource Library', description: 'Access shared files and collaborative documents from the room library.', targets: ['[data-tour="room-library"]', room('Resource Library')] },
    { title: 'Room tools', description: 'Explore Contributions, Visual Board, Whiteboard, Video Workbench and Tasks, where available.', targets: ['[data-tour="room-tools"]', room('Tools')] },
];

export function dismissalSettings(kind, skipped, replay = false) {
    if (kind === 'room') return { roomTourSeen: true };
    return skipped && !replay
        ? { workspaceTourSeen: true, roomTourSeen: true }
        : { workspaceTourSeen: true };
}

// Place the guide beside the highlighted control if possible; otherwise use a
// centered card, including when an anchor is absent or hidden on this device.
export function placeCard(target, card, viewport, inset = 16) {
    const gap = 16;
    const w = card.width, h = card.height;
    const clamp = (value, max) => Math.max(inset, Math.min(value, max - inset));
    const center = { left: clamp((viewport.width - w) / 2, viewport.width - w),
        top: clamp((viewport.height - h) / 2, viewport.height - h) };
    if (!target) return center;
    const x = clamp((target.left + target.right - w) / 2, viewport.width - w);
    const y = clamp((target.top + target.bottom - h) / 2, viewport.height - h);
    if (target.bottom + gap + h <= viewport.height - inset) return { left: x, top: target.bottom + gap };
    if (target.top - gap - h >= inset) return { left: x, top: target.top - gap - h };
    if (target.right + gap + w <= viewport.width - inset) return { left: target.right + gap, top: y };
    if (target.left - gap - w >= inset) return { left: target.left - gap - w, top: y };
    return center;
}
