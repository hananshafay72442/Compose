export const roomTypes = [
    { value: 'general', label: 'General', description: 'Everyday conversations with friends and groups.', picture: 'room-1' },
    { value: 'university', label: 'University', description: 'A shared space for your classes and semester.', picture: 'room-2' },
    { value: 'project', label: 'Project', description: 'Plan, build and review work together.', picture: 'room-3' },
    { value: 'study', label: 'Study Group', description: 'Revise, share notes and prepare for exams.', picture: 'room-4' },
    { value: 'community', label: 'Community', description: 'Bring a club, interest group or community together.', picture: 'room-5' },
];
export const roomPictures = ['Conversation', 'Campus', 'Rocket', 'Study notes', 'Growing together', 'Music', 'Code', 'Coffee', 'Outdoors']
    .map((label, index) => ({ id: `room-${index + 1}`, label }));
export function roomType(preset) { return roomTypes.find(type => type.value === preset) || roomTypes[0]; }
