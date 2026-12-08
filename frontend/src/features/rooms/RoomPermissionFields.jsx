import Switch from '../../components/Switch';
import styles from './RoomWorkspace.module.css';

export function MessagingOptions({ inherit = false }) {
    return <>
        {inherit && <option value="inherit">Use room permissions</option>}
        <option value="all">All members</option>
        <option value="admins">Admins only</option>
        <option value="disabled">Messaging paused</option>
    </>;
}

export default function RoomPermissionFields({ settings, disabled, onChange }) {
    return <>
        <label className={styles.field}>Who can send messages in other groups?
            <select value={settings.messagingMode} disabled={disabled} onChange={event => onChange('messagingMode', event.target.value)}>
                <MessagingOptions /></select>
            <small>All room members can message in General.</small>
        </label>
        <label className={styles.field}>Who can create deadlines?
            <select value={settings.eventCreationMode || 'all'} disabled={disabled} onChange={event => onChange('eventCreationMode', event.target.value)}>
                <option value="all">All members</option><option value="admins">Admins only</option>
            </select></label>
        <label className={styles.field}>Who can share videos?
            <select value={settings.videoSharingMode} disabled={disabled} onChange={event => onChange('videoSharingMode', event.target.value)}>
                <option value="all">All members</option><option value="admins">Admins only</option><option value="disabled">Sharing paused</option>
            </select></label>
        <label className={styles.field}>Who can annotate the whiteboard?
            <select value={settings.whiteboardMode} disabled={disabled} onChange={event => onChange('whiteboardMode', event.target.value)}>
                <option value="all">All members</option><option value="admins">Admins only</option><option value="disabled">View only</option>
            </select></label>
        {[
            ['whiteboardEnabled', 'Enable Whiteboard', 'Enabled by default for project rooms.'],
            ['allowUploads', 'Allow file sharing by default', 'Individual permissions can grant or deny uploads. File approval and storage limits still apply.'],
            ['requireUploadApproval', 'Review file uploads', 'Files appear in the conversation after a room admin approves them.'],
            ['membersCanCreateGroups', 'Allow members to create groups', 'Admins can always create groups.'],
            ['allowJoining', 'Allow new members to join', 'People with your room token or invite link can join.'],
            ['requireJoinApproval', 'Approve new members', 'Invite links and room codes create a join request for an admin to review.'],
        ].map(([key, title, hint]) => <label className={styles.toggle} key={key}>
            <span><strong>{title}</strong><small>{hint}</small></span><Switch aria-label={title} checked={Boolean(settings[key])}
                disabled={disabled} onChange={event => onChange(key, event.target.checked)} /></label>)}
        <label className={styles.field}>Room file storage limit (MB)
            <input type="number" min={1} max={10240} step={1} placeholder="No room limit"
                value={settings.uploadLimitMb ?? ''} disabled={disabled}
                onChange={event => onChange('uploadLimitMb', event.target.value === '' ? null : event.target.valueAsNumber)} />
        </label>
    </>;
}
