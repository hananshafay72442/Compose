import { useEffect, useRef, useState } from 'react';
import { roomSocket } from '../rooms/roomSocket';
import { createPeerMedia } from './peerMedia';

const OFF = { microphone: false, camera: false, sharing: false, hand: false };
const CAMERA = { width: { ideal: 640 }, height: { ideal: 360 }, frameRate: { ideal: 24, max: 30 } };

async function cameras(devices) {
    try {
        return (await devices.enumerateDevices()).filter(device => device.kind === 'videoinput');
    } catch {
        return [];
    }
}

async function cameraTrack(devices, selection) {
    const stream = await devices.getUserMedia({ video: { ...CAMERA, ...selection } });
    const [track] = stream.getVideoTracks();
    if (track) return track;
    stream.getTracks().forEach(item => item.stop());
    throw new Error('Your device did not provide a camera track.');
}

async function nextCameraDevice(devices, id) {
    const available = (await cameras(devices)).filter(device => device.deviceId);
    if (available.length < 2) return null;
    const index = available.findIndex(device => device.deviceId === id);
    return { deviceId: { exact: available[(index + 1) % available.length].deviceId } };
}

function mediaFailure(kind, error) {
    const device = kind === 'camera' ? 'camera' : 'microphone';
    if (error.name === 'NotAllowedError') {
        if (kind === 'sharing') return 'Screen sharing was canceled or blocked.';
        if (document.featurePolicy?.allowsFeature(device) === false) {
            return `This page blocks ${device} access. Open Compose in its own tab or reload the page, then try again.`;
        }
        return `Allow ${device} access in your browser’s site settings, then try again.`;
    }
    if (kind !== 'sharing' && error.name === 'NotFoundError') return `No ${device} was found.`;
    if (kind !== 'sharing' && error.name === 'NotReadableError') return `Your ${device} is busy or unavailable.`;
    return error.message;
}

export function useMeeting(token, id) {
    const [connection, setConnection] = useState('connecting');
    const [self, setSelf] = useState(null);
    const [people, setPeople] = useState({});
    const [streams, setStreams] = useState({});
    const [peerStates, setPeerStates] = useState({});
    const [preview, setPreview] = useState(null);
    const [status, setStatus] = useState(OFF);
    const [messages, setMessages] = useState([]);
    const [boardSocket, setBoardSocket] = useState(null);
    const [presentation, setPresentation] = useState(null);
    const [canSwitchCamera, setCanSwitchCamera] = useState(false);
    const [switchingCamera, setSwitchingCamera] = useState(false);
    const [error, setError] = useState('');
    const [retry, setRetry] = useState(0);
    const [canRetry, setCanRetry] = useState(false);
    const controller = useRef(null);

    useEffect(() => {
        const socket = roomSocket('/meetings');
        const clientKey = Array.from(crypto.getRandomValues(new Uint8Array(16)),
            value => value.toString(16).padStart(2, '0')).join('');
        const local = {};
        const pending = new Set();
        let current = { ...OFF };
        let media;
        let active = true;
        let admitted = false;
        let started = false;
        let preferredCamera = { facingMode: { ideal: 'user' } };
        const beforeJoin = [];
        const devices = navigator.mediaDevices;

        function tracks() {
            return { audio: local.microphone, video: local.sharing ?? local.camera };
        }

        function syncStatus() {
            setStatus(current);
            if (admitted) socket.emit('meeting:status', current);
        }

        function syncMedia() {
            const { video } = tracks();
            setPreview(video ? new MediaStream([video]) : null);
            media?.update();
            syncStatus();
        }

        function stop(kind) {
            const track = local[kind];
            if (!track) return;
            delete local[kind];
            track.onended = null;
            track.stop();
            current = { ...current, [kind]: false };
            if (active) {
                if (kind === 'camera') setCanSwitchCamera(false);
                syncMedia();
            }
        }

        async function updateCameraChoices() {
            const track = local.camera;
            if (!track) return;
            const available = await cameras(devices);
            if (!active || local.camera !== track) return;
            const facing = track.getSettings().facingMode;
            setCanSwitchCamera(available.length > 1 || (!available.length && Boolean(facing)));
        }

        function replaceCamera(track) {
            const old = local.camera;
            if (old) {
                old.onended = null;
                old.stop();
            }
            local.camera = track;
            track.onended = () => stop('camera');
            current = { ...current, camera: true };
            syncMedia();
            updateCameraChoices();
        }

        async function switchCamera() {
            const old = local.camera;
            if (!old || !admitted || pending.has('camera')) return;
            pending.add('camera');
            setSwitchingCamera(true);
            setError('');
            const { facingMode, deviceId } = old.getSettings();
            const canReplace = () => active && admitted && local.camera === old;
            let released = false;
            try {
                let selection;
                if (facingMode === 'user' || facingMode === 'environment') {
                    selection = { facingMode: { exact: facingMode === 'user' ? 'environment' : 'user' } };
                } else {
                    selection = await nextCameraDevice(devices, deviceId);
                    if (!selection) throw new Error('No other camera is available.');
                }
                if (!canReplace()) return;

                async function openCamera() {
                    try {
                        return await cameraTrack(devices, selection);
                    } catch (failure) {
                        if (!['OverconstrainedError', 'NotFoundError'].includes(failure.name)
                            || !selection.facingMode || !canReplace()) throw failure;
                        const alternate = await nextCameraDevice(devices, deviceId);
                        if (!alternate || !canReplace()) throw failure;
                        selection = alternate;
                        return cameraTrack(devices, selection);
                    }
                }

                let track;
                try {
                    track = await openCamera();
                } catch (failure) {
                    if (!['NotReadableError', 'AbortError'].includes(failure.name) || !canReplace()) throw failure;
                    // Some phones can only open one camera at a time.
                    old.onended = null;
                    old.stop();
                    released = true;
                    track = await openCamera();
                }
                if (canReplace()) {
                    preferredCamera = selection;
                    replaceCamera(track);
                } else track.stop();
            } catch (failure) {
                if (canReplace() && released) {
                    try {
                        const restored = await cameraTrack(devices, deviceId ? { deviceId: { exact: deviceId } } : preferredCamera);
                        if (canReplace()) replaceCamera(restored);
                        else restored.stop();
                    } catch {
                        if (local.camera === old) stop('camera');
                    }
                }
                if (active) setError(failure.name === 'OverconstrainedError'
                    ? 'The other camera is unavailable.' : mediaFailure('camera', failure));
            } finally {
                if (released && local.camera === old) stop('camera');
                pending.delete('camera');
                if (active) setSwitchingCamera(false);
            }
        }

        async function toggle(kind) {
            if (pending.has(kind)) return;
            if (local[kind]) {
                stop(kind);
                return;
            }
            if (!admitted) return;
            if (kind === 'hand') {
                current = { ...current, hand: !current.hand };
                syncStatus();
                return;
            }
            pending.add(kind);
            setError('');
            try {
                if (!devices) throw new Error('Media controls require a supported browser and a secure connection.');
                if (kind === 'camera') {
                    let track;
                    try {
                        track = await cameraTrack(devices, preferredCamera);
                    } catch (failure) {
                        if (!active || !admitted || failure.name !== 'OverconstrainedError') throw failure;
                        preferredCamera = { facingMode: { ideal: 'user' } };
                        track = await cameraTrack(devices, preferredCamera);
                    }
                    if (active && admitted) replaceCamera(track);
                    else track.stop();
                    return;
                }
                const screen = kind === 'sharing';
                const stream = screen
                    ? await devices?.getDisplayMedia?.({ video: true })
                    : await devices?.getUserMedia?.({ audio: true });
                if (!stream) throw new Error('Media controls require a supported browser and a secure connection.');
                if (!active || !admitted) {
                    stream.getTracks().forEach(track => track.stop());
                    return;
                }
                const track = stream.getTracks()[0];
                if (!track) throw new Error('Your device did not provide a media track.');
                local[kind] = track;
                track.onended = () => stop(kind);
                current = { ...current, [kind]: true };
                syncMedia();
            } catch (failure) {
                if (active && failure.name !== 'AbortError') {
                    setError(mediaFailure(kind, failure));
                }
            } finally {
                pending.delete(kind);
            }
        }

        function closePeers() {
            media?.close();
            media = undefined;
            admitted = false;
            beforeJoin.length = 0;
            setStreams({});
            setPeerStates({});
        }

        function stopCall(message, retryable = false) {
            closePeers();
            for (const kind of Object.keys(local)) stop(kind);
            socket.disconnect();
            setBoardSocket(null);
            setPresentation(null);
            setConnection('ended');
            setCanRetry(retryable);
            setError(message);
        }

        const updatePeople = person => {
            setPeople(previous => ({ ...previous, [person.id]: person }));
            media?.ensure(person.id);
        };

        socket.on('connect', () => {
            setConnection(started ? 'reconnecting' : 'connecting');
            socket.timeout(8000).emit('meeting:join', { token, id, clientKey }, (timeout, result) => {
                if (!active || !socket.connected) return;
                if (timeout || !result?.ok) {
                    const retryable = Boolean(timeout || result?.status === 409);
                    stopCall(result?.error ?? 'Could not connect to the meeting. Try joining again.', retryable);
                    return;
                }
                admitted = true;
                started = true;
                setSelf(result.self);
                setPeople(Object.fromEntries(result.people.map(person => [person.id, person])));
                setMessages(result.messages);
                setPresentation(result.presentation ?? null);
                setBoardSocket(socket);
                media = createPeerMedia({
                    localId: result.self, iceServers: result.iceServers, tracks,
                    signal: (to, data) => socket.connected && socket.emit('meeting:signal', { to, ...data }),
                    onMedia: (peer, stream) => setStreams(previous => ({ ...previous, [peer]: stream })),
                    onConnection: (peer, value) => setPeerStates(previous => ({ ...previous, [peer]: value })),
                });
                result.people.forEach(person => media.ensure(person.id));
                for (const handle of beforeJoin.splice(0)) handle();
                syncStatus();
                setConnection('connected');
                setError(typeof RTCPeerConnection === 'undefined' ? 'This browser supports meeting tools but cannot connect audio and video.' : '');
            });
        });
        socket.on('disconnect', () => {
            closePeers();
            setConnection('reconnecting');
        });
        socket.on('connect_error', () => {
            if (!socket.active) {
                stopCall('Meeting access could not be verified. Check your sign-in and try again.', true);
                return;
            }
            setConnection('reconnecting');
            setError('Meeting connection interrupted. Reconnecting…');
        });
        socket.on('meeting:ended', ({ message }) => stopCall(message));
        socket.on('meeting:person', person => {
            if (!admitted) beforeJoin.push(() => updatePeople(person));
            else updatePeople(person);
        });
        socket.on('meeting:left', peer => {
            const remove = () => {
                media?.remove(peer);
                const withoutPeer = previous => {
                    const next = { ...previous };
                    delete next[peer];
                    return next;
                };
                setPeople(withoutPeer);
                setStreams(withoutPeer);
                setPeerStates(withoutPeer);
            };
            if (!admitted) beforeJoin.push(remove);
            else remove();
        });
        socket.on('meeting:signal', data => {
            if (!admitted) beforeJoin.push(() => media?.receive(data));
            else media?.receive(data);
        });
        function afterAdmission(callback) {
            if (admitted) callback();
            else beforeJoin.push(callback);
        }

        socket.on('meeting:chat', message => afterAdmission(() => setMessages(previous => [...previous.slice(-99), message])));
        socket.on('meeting:presentation', ({ presentation }) => afterAdmission(() => setPresentation(presentation)));
        devices?.addEventListener('devicechange', updateCameraChoices);

        controller.current = {
            toggle,
            switchCamera,
            send(event, data) {
                return new Promise((resolve, reject) => {
                    if (!admitted || !socket.connected) {
                        reject(new Error('The meeting is reconnecting. Please try again.'));
                        return;
                    }
                    socket.timeout(5000).emit('meeting:' + event, data, (timeout, result) => {
                        if (timeout || !result?.ok) reject(new Error(result?.error ?? 'The update could not be sent.'));
                        else resolve();
                    });
                });
            },
        };
        socket.connect();
        return () => {
            active = false;
            controller.current = null;
            socket.removeAllListeners();
            socket.disconnect();
            devices?.removeEventListener('devicechange', updateCameraChoices);
            media?.close();
            for (const kind of Object.keys(local)) stop(kind);
        };
    }, [token, id, retry]);

    return {
        connection, self, people, streams, peerStates, preview, status, messages, boardSocket, error, canRetry,
        presentation, canSwitchCamera, switchingCamera,
        toggle: kind => controller.current?.toggle(kind),
        switchCamera: () => controller.current?.switchCamera(),
        send: (event, data) => controller.current?.send(event, data) ?? Promise.reject(new Error('Join the meeting first.')),
        reconnect: () => { setConnection('connecting'); setError(''); setRetry(value => value + 1); },
    };
}
