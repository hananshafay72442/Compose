import { useCallback, useEffect, useRef, useState } from 'react';
import { newlyRaised, playHandRaise } from './handRaise';

export function playCallAudio(element, onBlocked) {
    const stream = element.srcObject;
    if (!stream || !element.isConnected) return;
    element.play().then(() => {
        if (element.srcObject === stream) onBlocked(element, false);
    }, error => {
        if (element.srcObject === stream && error.name === 'NotAllowedError') onBlocked(element, true);
    });
}

const SPEECH_LEVEL = 0.018;
const SPEECH_HOLD_MS = 220;

export function useMeetingAudio(microphones, { people, self, connection }) {
    const previousPeople = useRef(null);
    const [chimeBlocked, setChimeBlocked] = useState(false);
    const [announcement, setAnnouncement] = useState('');
    const context = useRef(null);
    const meters = useRef(new Map());
    const [speaking, setSpeaking] = useState(() => new Map());

    const getContext = useCallback(() => {
        const AudioContext = window.AudioContext ?? window.webkitAudioContext;
        if (!context.current && AudioContext) {
            try { context.current = new AudioContext(); }
            catch { return null; }
        }
        return context.current;
    }, []);

    const resume = useCallback(() => {
        const audio = getContext();
        if (audio && audio.state !== 'running') audio.resume().catch(() => {});
    }, [getContext]);

    useEffect(() => {
        if (connection !== 'connected') return;
        // Warm the same audio context used by the voice meters, including
        // calls where all microphones are initially muted.
        const audio = getContext();
        if (!audio) return;
        const update = () => setChimeBlocked(audio.state === 'suspended');
        audio.addEventListener('statechange', update);
        update();
        return () => audio.removeEventListener('statechange', update);
    }, [connection, getContext]);

    useEffect(() => {
        const connected = connection === 'connected';
        const raised = connected ? newlyRaised(previousPeople.current, people, self) : [];
        previousPeople.current = connected ? people : null;
        setAnnouncement(raised.map(person => person.name + ' raised a hand.').join(' '));
        if (raised.length) playHandRaise(getContext());
    }, [people, self, connection, getContext]);

    useEffect(() => {
        const active = meters.current;
        for (const [id, meter] of active) {
            if (microphones.get(id) === meter.track) continue;
            meter.source.disconnect();
            meter.analyser.disconnect();
            active.delete(id);
        }
        if (!microphones.size) return;
        const audio = getContext();
        if (!audio) return;
        for (const [id, track] of microphones) {
            if (active.has(id) || track.readyState === 'ended') continue;
            try {
                const source = audio.createMediaStreamSource(new MediaStream([track]));
                const analyser = audio.createAnalyser();
                analyser.fftSize = 1024;
                // Keep the meter separate from playback so it can't cause an echo.
                source.connect(analyser);
                active.set(id, { track, source, analyser, samples: new Float32Array(analyser.fftSize), lastVoice: -Infinity });
            } catch {
                // Some browsers restrict analysis even when the media track works.
            }
        }
    }, [microphones, getContext]);

    const hasMicrophones = microphones.size > 0;
    useEffect(() => {
        if (!hasMicrophones) return;
        const timer = setInterval(() => {
            const next = new Map();
            if (context.current?.state === 'running') {
                const now = performance.now();
                for (const [id, meter] of meters.current) {
                    if (!meter.track.enabled || meter.track.muted || meter.track.readyState !== 'live') continue;
                    meter.analyser.getFloatTimeDomainData(meter.samples);
                    let squares = 0;
                    for (const sample of meter.samples) squares += sample * sample;
                    if (squares / meter.samples.length >= SPEECH_LEVEL ** 2) meter.lastVoice = now;
                    if (now - meter.lastVoice <= SPEECH_HOLD_MS) next.set(id, meter.track);
                }
            }
            setSpeaking(previous => previous.size === next.size && [...next].every(([id, track]) => previous.get(id) === track)
                ? previous : next);
        }, 60);
        return () => clearInterval(timer);
    }, [hasMicrophones]);

    useEffect(() => {
        const active = meters.current;
        return () => {
            for (const { source, analyser } of active.values()) {
                source.disconnect();
                analyser.disconnect();
            }
            active.clear();
            context.current?.close().catch(() => {});
            context.current = null;
        };
    }, []);

    return { speaking, resume, chimeBlocked, announcement };
}
