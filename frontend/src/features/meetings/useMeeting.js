import { useEffect, useRef, useState } from 'react';
import { roomSocket } from '../rooms/roomSocket';
import { createPeerMedia } from './peerMedia';

const SIGNAL_GRACE = 12_000;
const OFF = { microphone: false, camera: false, sharing: false, hand: false };
const CAMERA = { width: { ideal: 640 }, height: { ideal: 360 }, frameRate: { ideal: 24, max: 30 } };

const DEFAULT_INPUTS = { microphone: {}, camera: { facingMode: { ideal: 'user' } } };
const INITIAL_SELECTION = { microphone: { id: '', label: '' }, camera: { id: '', label: '' } };

async function listInputs(devices) {
    try {
        const available = await devices?.enumerateDevices?.();
        return available?.filter(device => device.kind === 'audioinput' || device.kind === 'videoinput') ?? [];
    } catch {
        return [];
    }
}

async function inputTrack(devices, kind, selection) {
    const video = kind === 'camera';
    const stream = await devices.getUserMedia(video
        ? { video: { ...CAMERA, ...selection } }
        : { audio: selection });
    const track = video ? stream.getVideoTracks()[0] : stream.getAudioTracks()[0];
    stream.getTracks().filter(item => item !== track).forEach(item => item.stop());
    if (!track) throw new Error('Your device did not provide a ' + kind + ' track.');
    return track;
}

async function nextCameraDevice(devices, id) {
    const available = (await listInputs(devices)).filter(device => (
        device.kind === 'videoinput' && device.deviceId && device.deviceId !== 'default'
    ));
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
    if (error.name === 'OverconstrainedError' && kind !== 'sharing') return `The selected ${device} is unavailable.`;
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
    const [localMedia, setLocalMedia] = useState({});
    const [status, setStatus] = useState(OFF);
    const [messages, setMessages] = useState([]);
    const [boardSocket, setBoardSocket] = useState(null);
    const [presentation, setPresentation] = useState(null);
    const [canSwitchCamera, setCanSwitchCamera] = useState(false);
    const [inputDevices, setInputDevices] = useState([]);
    const [inputSelection, setInputSelection] = useState(INITIAL_SELECTION);
    const [inputBusy, setInputBusy] = useState({});
    const [error, setError] = useState('');
    const [retry, setRetry] = useState(0);
    const [canRetry, setCanRetry] = useState(false);
    const controller = useRef(null);
    const preferredInputs = useRef({ ...DEFAULT_INPUTS });

    useEffect(() => {
        const socket = roomSocket('/meetings');
        const clientKey = Array.from(crypto.getRandomValues(new Uint8Array(16)),
            value => value.toString(16).padStart(2, '0')).join('');
        const local = {};
        const pending = new Set();
        let current = { ...OFF };
        let media;
        let mediaId;
        let generation = 0;
        let graceTimer;
        const recoveries = new Map();
        let active = true;
        let ended = false;
        let admitted = false;
        let started = false;
        let deviceRead = 0;
        const preferences = preferredInputs.current;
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
            setLocalMedia(tracks());
            media?.update();
            syncStatus();
        }

        function stop(kind) {
            cancelRecovery(kind);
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

        async function refreshDevices() {
            const request = ++deviceRead;
            const available = await listInputs(devices);
            if (!active || request !== deviceRead) return;
            setInputDevices(available);
            const camera = local.camera;
            const videoInputs = available.filter(device => (
                device.kind === 'videoinput' && device.deviceId && device.deviceId !== 'default'
            ));
            setCanSwitchCamera(Boolean(camera && (videoInputs.length > 1 ||
                (!videoInputs.length && camera.getSettings().facingMode))));
        }

        function rememberInput(kind, selection, track) {
            preferences[kind] = selection;
            const facingDeviceId = selection.facingMode?.exact ? track?.getSettings().deviceId : null;
            setInputSelection(previous => ({
                ...previous,
                [kind]: { id: selection.deviceId?.exact ?? facingDeviceId ?? '', label: track?.label ?? '' },
            }));
        }

        function cancelRecovery(kind) {
            clearTimeout(recoveries.get(kind));
            recoveries.delete(kind);
        }

        function recoverInput(kind, endedTrack, attempt = 0) {
            if (!active || ended || local[kind] !== endedTrack) return;
            if (kind === 'sharing' || pending.has(kind)) {
                stop(kind);
                return;
            }
            // Keep the toggle available to cancel recovery. Never reopen a
            // screen share or silently substitute a different selected device.
            const stillWanted = () => active && !ended && local[kind] === endedTrack && recoveries.has(kind);
            const timer = setTimeout(async () => {
                if (!stillWanted()) return;
                try {
                    const selection = preferences[kind];
                    const track = await inputTrack(devices, kind, selection);
                    if (!stillWanted()) {
                        track.stop();
                        return;
                    }
                    replaceTrack(kind, track);
                    rememberInput(kind, selection, track);
                    refreshDevices();
                } catch (failure) {
                    if (!stillWanted()) return;
                    if (attempt < 2 && !['NotAllowedError', 'SecurityError'].includes(failure.name)) {
                        recoverInput(kind, endedTrack, attempt + 1);
                    } else {
                        stop(kind);
                        setError(mediaFailure(kind, failure));
                    }
                }
            }, [350, 1000, 2500][attempt]);
            recoveries.set(kind, timer);
        }

        function replaceTrack(kind, track) {
            cancelRecovery(kind);
            const old = local[kind];
            if (old) {
                old.onended = null;
                old.stop();
            }
            local[kind] = track;
            track.onended = () => recoverInput(kind, track);
            current = { ...current, [kind]: true };
            syncMedia();
        }

        function setPending(kind, busy) {
            if (busy) pending.add(kind);
            else pending.delete(kind);
            if (active && kind !== 'sharing') setInputBusy(previous => ({ ...previous, [kind]: busy }));
        }

        async function switchInput(kind, selection) {
            const old = local[kind];
            if (!old || !admitted || pending.has(kind) || recoveries.has(kind)) return;
            setPending(kind, true);
            setError('');
            const { facingMode, deviceId } = old.getSettings();
            const cycling = !selection;
            const canReplace = () => active && admitted && local[kind] === old;
            let released = false;
            try {
                if (cycling) {
                    selection = facingMode === 'user' || facingMode === 'environment'
                        ? { facingMode: { exact: facingMode === 'user' ? 'environment' : 'user' } }
                        : await nextCameraDevice(devices, deviceId);
                    if (!selection) throw new Error('No other camera is available.');
                }
                if (!canReplace()) return;

                async function acquire() {
                    try {
                        return await inputTrack(devices, kind, selection);
                    } catch (failure) {
                        if (!cycling || !selection.facingMode || !canReplace()
                            || !['OverconstrainedError', 'NotFoundError'].includes(failure.name)) throw failure;
                        const alternate = await nextCameraDevice(devices, deviceId);
                        if (!alternate || !canReplace()) throw failure;
                        selection = alternate;
                        return inputTrack(devices, kind, selection);
                    }
                }

                let track;
                try {
                    track = await acquire();
                } catch (failure) {
                    if (kind !== 'camera' || !['NotReadableError', 'AbortError'].includes(failure.name) || !canReplace()) throw failure;
                    // Some phones can only open one camera at a time.
                    old.onended = null;
                    old.stop();
                    released = true;
                    track = await acquire();
                }
                if (!canReplace()) {
                    track.stop();
                    return;
                }
                replaceTrack(kind, track);
                rememberInput(kind, selection, track);
                refreshDevices();
            } catch (failure) {
                if (canReplace() && released) {
                    try {
                        const previousSelection = deviceId ? { deviceId: { exact: deviceId } } : preferences[kind];
                        const restored = await inputTrack(devices, kind, previousSelection);
                        if (canReplace()) {
                            replaceTrack(kind, restored);
                            rememberInput(kind, preferences[kind], restored);
                            refreshDevices();
                        } else restored.stop();
                    } catch {
                        if (local[kind] === old) stop(kind);
                    }
                }
                if (active) setError(mediaFailure(kind, failure));
            } finally {
                if (released && local[kind] === old) stop(kind);
                setPending(kind, false);
            }
        }

        function selectInput(kind, deviceId) {
            if (!admitted || pending.has(kind) || recoveries.has(kind)) return;
            const selection = deviceId ? { deviceId: { exact: deviceId } } : DEFAULT_INPUTS[kind];
            const track = local[kind];
            if (track && track.getSettings().deviceId !== deviceId) return switchInput(kind, selection);
            setError('');
            rememberInput(kind, selection, track);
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
            setPending(kind, true);
            setError('');
            try {
                if (!devices) throw new Error('Media controls require a supported browser and a secure connection.');
                if (kind === 'sharing') {
                    const stream = await devices.getDisplayMedia?.({ video: true });
                    if (!stream) throw new Error('Screen sharing requires a supported browser.');
                    const [track] = stream.getVideoTracks();
                    stream.getTracks().filter(item => item !== track).forEach(item => item.stop());
                    if (!track) throw new Error('Your device did not provide a screen track.');
                    if (active && admitted) replaceTrack(kind, track);
                    else track.stop();
                    return;
                }
                let selection = preferences[kind];
                let track;
                try {
                    track = await inputTrack(devices, kind, selection);
                } catch (failure) {
                    if (!active || !admitted || !selection.facingMode || failure.name !== 'OverconstrainedError') throw failure;
                    selection = DEFAULT_INPUTS[kind];
                    track = await inputTrack(devices, kind, selection);
                }
                if (!active || !admitted) {
                    track.stop();
                    return;
                }
                replaceTrack(kind, track);
                rememberInput(kind, selection, track);
                refreshDevices();
            } catch (failure) {
                if (active && failure.name !== 'AbortError') setError(mediaFailure(kind, failure));
            } finally {
                setPending(kind, false);
            }
        }

        function closePeers() {
            clearTimeout(graceTimer);
            graceTimer = undefined;
            media?.close();
            media = undefined;
            mediaId = undefined;
            setStreams({});
            setPeerStates({});
        }

        function stopCall(message, retryable = false) {
            ended = true;
            admitted = false;
            generation++;
            beforeJoin.length = 0;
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
            const attempt = ++generation;
            setConnection(started ? 'reconnecting' : 'connecting');
            socket.timeout(8000).emit('meeting:join', { token, id, clientKey, resumeId: mediaId }, (timeout, result) => {
                if (!active || ended || !socket.connected || generation !== attempt) return;
                if (timeout || !result?.ok) {
                    const retryable = Boolean(timeout || result?.status === 409);
                    stopCall(result?.error ?? 'Could not connect to the meeting. Try joining again.', retryable);
                    return;
                }
                clearTimeout(graceTimer);
                graceTimer = undefined;
                if (media && result.self !== mediaId) closePeers();
                mediaId = result.self;
                admitted = true;
                started = true;
                setSelf(result.self);
                setPeople(Object.fromEntries(result.people.map(person => [person.id, person])));
                setMessages(result.messages);
                setPresentation(result.presentation ?? null);
                setBoardSocket(socket);
                media ??= createPeerMedia({
                    localId: result.self, iceServers: result.iceServers, tracks,
                    signal: (to, data) => admitted && socket.connected && socket.emit('meeting:signal', { to, ...data }),
                    onMedia: (peer, stream) => setStreams(previous => ({ ...previous, [peer]: stream })),
                    onConnection: (peer, value) => setPeerStates(previous => ({ ...previous, [peer]: value })),
                });
                const ids = new Set(result.people.map(person => person.id));
                const keepPresent = previous => Object.fromEntries(Object.entries(previous).filter(([key]) => ids.has(key)));
                setStreams(keepPresent);
                setPeerStates(keepPresent);
                media.reconcile(ids);
                for (const handle of beforeJoin.splice(0)) handle();
                syncStatus();
                setConnection('connected');
                refreshDevices();
                setError(typeof RTCPeerConnection === 'undefined' ? 'This browser supports meeting tools but cannot connect audio and video.' : '');
            });
        });
        socket.on('disconnect', () => {
            if (ended || !active) return;
            ++generation;
            admitted = false;
            beforeJoin.length = 0;
            if (!socket.active) {
                stopCall('Disconnected from the meeting.', true);
                return;
            }
            // Socket.IO can reconnect while the independent WebRTC links
            // continue carrying media. Bound that window if access cannot be verified.
            if (media && graceTimer === undefined) {
                graceTimer = setTimeout(() => {
                    stopCall('Meeting connection lost. Please join again.', true);
                }, SIGNAL_GRACE);
            }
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
        devices?.addEventListener('devicechange', refreshDevices);

        controller.current = {
            toggle,
            switchCamera: () => switchInput('camera'),
            selectInput,
            refreshDevices,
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
            clearTimeout(graceTimer);
            controller.current = null;
            socket.removeAllListeners();
            socket.disconnect();
            devices?.removeEventListener('devicechange', refreshDevices);
            media?.close();
            for (const kind of Object.keys(local)) stop(kind);
        };
    }, [token, id, retry]);

    return {
        connection, self, people, streams, peerStates, localMedia, status, messages, boardSocket, error, canRetry,
        presentation, canSwitchCamera, switchingCamera: Boolean(inputBusy.camera),
        inputDevices, inputSelection, inputBusy,
        refreshDevices: () => controller.current?.refreshDevices(),
        selectInput: (kind, deviceId) => controller.current?.selectInput(kind, deviceId),
        toggle: kind => controller.current?.toggle(kind),
        switchCamera: () => controller.current?.switchCamera(),
        send: (event, data) => controller.current?.send(event, data) ?? Promise.reject(new Error('Join the meeting first.')),
        reconnect: () => { setConnection('connecting'); setError(''); setRetry(value => value + 1); },
    };
}
