export const mobileTabs = [
    { to: '/dashboard', label: 'Dashboard' },
    { to: '/dashboard/rooms', label: 'Rooms' },
    { to: '/dashboard/deadlines', label: 'Deadlines' },
    { to: '/dashboard/university', label: 'University' },
    { to: '/dashboard/profile', label: 'Profile' },
];

export function mobileSwipeTarget(path, { dx, dy, duration, width, velocity }) {
    const index = mobileTabs.findIndex(tab => tab.to === path);
    const distance = Math.abs(dx);
    if (index < 0 || duration <= 0 || distance <= Math.abs(dy) * 1.35) return null;
    const speed = velocity ?? dx / duration;
    const projected = dx + speed * 100;
    if (Math.sign(projected) !== Math.sign(dx)) return null;
    const threshold = Math.min(120, Math.max(72, width * .28));
    const deliberate = distance >= threshold && Math.abs(projected) >= threshold * .6;
    const flick = distance >= 36 && Math.abs(speed) >= .5 && Math.sign(speed) === Math.sign(dx);
    if (!deliberate && !flick) return null;
    return mobileTabs[index + (dx < 0 ? 1 : -1)]?.to || null;
}
