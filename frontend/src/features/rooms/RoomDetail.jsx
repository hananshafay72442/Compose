import { useCallback, useEffect, useState } from 'react';
import { Link, useLoaderData } from 'react-router';
import { RoomMessaging } from '../messaging';
import { roomRequest } from './workspaceApi';
import RoomSettings from './RoomSettings';
import styles from './RoomWorkspace.module.css';

export default function RoomDetail() {
    const room = useLoaderData();
    return <RoomWorkspace key={room.token} initialRoom={room} />;
}

function RoomWorkspace({ initialRoom }) {
    const [workspace, setWorkspace] = useState(null);
    const [selectedId, setSelectedId] = useState(null);
    const [showSettings, setShowSettings] = useState(false);
    const [error, setError] = useState('');
    const [groupName, setGroupName] = useState('');
    const [creating, setCreating] = useState(false);
    const [createError, setCreateError] = useState('');
    const [copyStatus, setCopyStatus] = useState('');
    const root = '/room/' + initialRoom.token;

    const refresh = useCallback(async signal => {
        const data = await (await roomRequest(root + '/workspace', { signal })).json();
        setWorkspace(data);
        setError('');
        return data;
    }, [root]);

    useEffect(() => {
        const controller = new AbortController();
        let timer;
        async function poll() {
            try { await refresh(controller.signal); }
            catch (err) {
                if (controller.signal.aborted) return;
                if (err.status === 401 || err.status === 404) setWorkspace(null);
                setError(err.message);
            } finally {
                if (!controller.signal.aborted) timer = setTimeout(poll, 5000);
            }
        }
        poll();
        return () => { controller.abort(); clearTimeout(timer); };
    }, [refresh]);

    const room = workspace?.room || initialRoom;
    const group = workspace?.groups.find(item => item.id === selectedId) || workspace?.groups[0];
    const admin = room.role === 'owner' || room.role === 'admin';
    const canCreate = admin || room.settings?.membersCanCreateGroups;
    const inviteUrl = window.location.origin + '/dashboard/rooms/join?token=' + room.token;

    async function createGroup(event) {
        event.preventDefault();
        setCreating(true);
        setCreateError('');
        try {
            const created = await (await roomRequest(root + '/groups', {
                method: 'POST', body: { name: groupName },
            })).json();
            setGroupName('');
            await refresh();
            setSelectedId(created.id);
            setShowSettings(false);
        } catch (err) { setCreateError(err.message); }
        finally { setCreating(false); }
    }

    async function copyInvite() {
        try {
            await navigator.clipboard.writeText(inviteUrl);
            setCopyStatus('Invite link copied.');
        } catch { setCopyStatus('Select and copy the link below.'); }
    }

    return (
        <section className={styles.workspace}>
            <header className={styles.heading}>
                <div>
                    <Link to="/dashboard/rooms" className={styles.back}>← Your rooms</Link>
                    <div className={styles.title}><h1>{room.roomName}</h1>
                        <span>{room.preset === 'project' ? 'Project' : 'University'}</span></div>
                    <p>{room.description || 'A shared space for your team.'}</p>
                </div>
                <button type="button" className={styles.outline} aria-pressed={showSettings}
                    onClick={() => setShowSettings(value => !value)}>{showSettings ? 'Back to chat' : 'Room settings'}</button>
            </header>
            {error && <p className={styles.error} role="alert">{error}</p>}
            <div className={styles.shell}>
                <aside className={styles.groups} aria-label="Room groups">
                    <div className={styles.groupHeading}><strong>Groups</strong><span>{workspace?.groups.length || 0}</span></div>
                    <nav aria-label="Choose a group">
                        {workspace?.groups.map(item => (
                            <button key={item.id} type="button" className={item.id === group?.id && !showSettings ? styles.selected : ''}
                                aria-current={item.id === group?.id && !showSettings ? 'page' : undefined}
                                onClick={() => { setSelectedId(item.id); setShowSettings(false); }}>
                                <span aria-hidden="true">#</span><span>{item.name}</span>
                            </button>
                        ))}
                    </nav>
                    {canCreate && <form className={styles.newGroup} onSubmit={createGroup}>
                        <label htmlFor="new-group">New group</label>
                        <div><input id="new-group" placeholder="e.g. Design" required maxLength={60}
                            value={groupName} disabled={creating} onChange={event => setGroupName(event.target.value)} />
                            <button type="submit" aria-label="Create group" disabled={creating || !groupName.trim()}>+</button></div>
                        {createError && <p className={styles.error} role="alert">{createError}</p>}
                    </form>}
                    <div className={styles.invite}>
                        <strong>{room.memberCount} {room.memberCount === 1 ? 'member' : 'members'}</strong>
                        <span>Room token <b>{room.token}</b></span>
                        <button type="button" className={styles.outline} onClick={copyInvite}>Copy invite link</button>
                        {copyStatus && <><p role="status">{copyStatus}</p><input aria-label="Invite link" readOnly
                            value={inviteUrl} onFocus={event => event.target.select()} /></>}
                        {room.settings?.allowJoining === false && <p>New members cannot join right now.</p>}
                    </div>
                </aside>
                <div className={styles.content}>
                    {!workspace ? <p className={styles.loading} role="status">{error ? 'Workspace unavailable.' : 'Opening your workspace…'}</p>
                        : showSettings ? <RoomSettings room={room} group={group} members={workspace.members} onRefresh={refresh} />
                        : group ? <RoomMessaging room={room} group={group} onWorkspaceChange={refresh} />
                        : <p className={styles.loading}>Create a group to start a conversation.</p>}
                </div>
            </div>
        </section>
    );
}
