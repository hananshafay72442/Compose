export const mobileTabs = [
    { to: '/dashboard', label: 'Dashboard' },
    { to: '/dashboard/rooms', label: 'Rooms' },
    { to: '/dashboard/deadlines', label: 'Deadlines' },
    { to: '/dashboard/university', label: 'University' },
    { to: '/dashboard/profile', label: 'Profile' },
];

export function mobileSwipeTarget(path, { dx, dy, duration, width }) {
    const index = mobileTabs.findIndex(tab => tab.to === path);
    const distance = Math.abs(dx);
    if (index < 0 || duration <= 0 || duration > 900 || distance <= Math.abs(dy) * 1.35) return null;
    const deliberate = distance >= Math.min(100, Math.max(64, width * .22));
    const flick = distance >= 44 && distance / duration >= .5;
    if (!deliberate && !flick) return null;
    return mobileTabs[index + (dx < 0 ? 1 : -1)]?.to || null;
}
