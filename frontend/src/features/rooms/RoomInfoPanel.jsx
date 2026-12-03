import { useEffect, useId, useRef, useState } from 'react';
import ProfileAvatar from '../account/avatars/ProfileAvatar';
import RoomPicture from './avatars/RoomPicture';
import { MemberCount, RoomIcon, RoomMark } from './RoomIdentity';
import RoomSettings, { GroupPermissions, RoomNotificationPreference } from './RoomSettings';
import SidebarResizeHandle from './SidebarResizeHandle';
import styles from './RoomInfoPanel.module.css';
import workspaceStyles from './RoomWorkspace.module.css';

export default function RoomInfoPanel({ room, group, members, initialTab = 'info', onClose, onRefresh, onInvite, onRoomSettings }) {
    const panel = useRef(null);
    const scroll = useRef(null);
    const closeButton = useRef(null);
    const close = useRef(onClose);
    const headingId = useId();
    const [tab, setTab] = useState(initialTab);
    const [query, setQuery] = useState('');
    const [refreshError, setRefreshError] = useState('');
    const admin = room.role === 'owner' || room.role === 'admin';
    const online = members.filter(member => member.online).length;
    const name = group?.name ?? room.roomName;
    const modes = [room.settings.messagingMode, group?.messagingMode];
    const messaging = room.archived ? 'This room is archived. Conversations are read-only.'
        : group?.isGeneral ? 'All room members can send messages here.'
        : modes.includes('disabled') ? 'Messaging is paused.'
        : modes.includes('admins') ? 'Only room admins can send messages.'
        : 'Members with messaging access can send messages.';
    const list = members.filter(member => member.name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))
        .sort((a, b) => Number(Boolean(b.online)) - Number(Boolean(a.online)) || a.name.localeCompare(b.name));
    function selectTab(next) {
        setTab(next);
        scroll.current.scrollTop = 0;
    }

    useEffect(() => { close.current = onClose; }, [onClose]);
    useEffect(() => {
        const element = panel.current;
        const opener = document.activeElement;
        const mobile = matchMedia('(max-width: 800px)');
        function display() {
            const active = element.contains(document.activeElement) ? document.activeElement : null;
            element.close();
            if (mobile.matches) {
                element.setAttribute('aria-modal', 'true');
                element.showModal();
            } else {
                element.removeAttribute('aria-modal');
                element.show();
            }
            (active || closeButton.current)?.focus({ preventScroll: true });
        }
        function escape(event) {
            // A confirmation popup owns Escape while it is open above this panel.
            if (event.key === 'Escape' && !mobile.matches && !document.querySelector('dialog[open][aria-modal="true"]')) {
                event.preventDefault();
                close.current();
            }
        }
        display();
        mobile.addEventListener('change', display);
        document.addEventListener('keydown', escape);
        return () => {
            mobile.removeEventListener('change', display);
            document.removeEventListener('keydown', escape);
            element.close();
            if (opener?.isConnected) opener.focus({ preventScroll: true });
        };
    }, []);

    useEffect(() => {
        let active = true;
        async function update() {
            if (document.hidden) return;
            try { await onRefresh(); if (active) setRefreshError(''); }
            catch { if (active) setRefreshError('Could not update member status. Retrying automatically.'); }
        }
        update();
        const timer = setInterval(update, 15000);
        return () => { active = false; clearInterval(timer); };
    }, [onRefresh]);

    return <dialog ref={panel} id="room-info-panel" className={styles.panel} aria-labelledby={headingId}
        onCancel={event => {
            // React portals bubble a nested confirmation's cancel event here too.
            if (event.target !== event.currentTarget) return;
            event.preventDefault(); onClose();
        }}>
        <SidebarResizeHandle side="info" />
        <header className={styles.header}>
            <button ref={closeButton} type="button" className={styles.close} aria-label="Close room details" onClick={onClose}>
                <RoomIcon name="add" />
            </button>
            <h2 id={headingId}>{group ? 'Group info' : 'Room info'}</h2>
        </header>
        <div ref={scroll} className={styles.scroll}>
            <div className={styles.identity}>
                {group ? <RoomMark name={name} id={group.id} /> : <RoomPicture avatar={room.avatar} preset={room.preset} />}
                <h3>{name}</h3>
                {group && <p>Group in {room.roomName}</p>}
                <p><MemberCount count={members.length} /><span aria-hidden="true"> · </span><span className={styles.onlineCount}>{online} online</span></p>
            </div>
            <div className={styles.tabs} role="group" aria-label="Room detail sections">
                <button type="button" aria-pressed={tab === 'info'} onClick={() => selectTab('info')}>Info & members</button>
                <button type="button" aria-pressed={tab === 'settings'} onClick={() => selectTab('settings')}>Settings</button>
            </div>
            {tab === 'info' ? <>
                <section className={styles.section} aria-label="About this conversation">
                    <h3>About</h3>
                    {room.description?.trim() && room.description.trim().toLocaleLowerCase() !== room.roomName.trim().toLocaleLowerCase()
                        && <p className={styles.description}>{room.description}</p>}
                    <p>{messaging}</p>
                </section>
                <section className={styles.section} aria-label="Room members">
                    <div className={styles.sectionHeading}><h3>Members <span>{members.length}</span></h3>
                        {onInvite && <button type="button" className={styles.invite} onClick={onInvite}><RoomIcon name="invite" size={17} />Invite</button>}
                    </div>
                    {members.length > 5 && <label data-search-field className={styles.search}>
                        <RoomIcon name="search" size={17} /><input type="search" aria-label="Search members" placeholder="Search members" value={query} onChange={event => setQuery(event.target.value)} />
                    </label>}
                    {refreshError && <p className={styles.refreshError} role="status">{refreshError}</p>}
                    <ul className={styles.members}>{list.map(member => <li key={member.id}>
                        <ProfileAvatar avatar={member.avatar} name={member.name} className={styles.avatar} />
                        <span className={styles.member}><strong>{member.name}{member.id === room.userId && <small> (you)</small>}</strong>
                            <span className={styles.presence} data-online={Boolean(member.online)}>{member.online ? 'Online' : 'Offline'}</span>
                        </span>
                        {member.role !== 'member' && <span className={styles.role}>{member.role}</span>}
                    </li>)}</ul>
                    {!list.length && <p className={styles.empty}>{query.trim() ? 'No members match your search.' : 'No members to show.'}</p>}
                </section>
            </> : <div className={`${styles.settings} ${workspaceStyles.infoSettings}`}>
                {group ? <>
                    <RoomNotificationPreference token={room.token} />
                    {admin && !room.archived ? <GroupPermissions room={room} group={group} onRefresh={onRefresh} />
                        : <section className={workspaceStyles.settingBlock}><h3>Group permissions</h3><p>{messaging}</p><p>Room admins manage group settings.</p></section>}
                    <button type="button" className={styles.roomSettings} onClick={onRoomSettings}><RoomIcon name="settings" size={18} />Open room settings<RoomIcon name="forward" size={16} /></button>
                </> : <RoomSettings room={room} members={members} onRefresh={onRefresh} />}
            </div>}
        </div>
    </dialog>;
}
