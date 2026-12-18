// A join or reconnect snapshot is a baseline, never a notification.
export function newlyRaised(previous, people, self) {
    if (!previous) return [];
    return Object.values(people).filter(person =>
        person.id !== self && person.hand && previous[person.id]?.hand === false);
}

export function playHandRaise(audio) {
    if (!audio || audio.state !== 'running') return false;
    try {
        const start = audio.currentTime;
        // Two soft, rising bell tones. Only the local speakers hear them.
        for (const [offset, hz, volume] of [[0, 659.25, 0.075], [0.115, 880, 0.065]]) {
            const tone = audio.createOscillator();
            const envelope = audio.createGain();
            const at = start + offset;
            tone.type = 'sine';
            tone.frequency.value = hz;
            envelope.gain.setValueAtTime(0, at);
            envelope.gain.linearRampToValueAtTime(volume, at + 0.009);
            envelope.gain.exponentialRampToValueAtTime(0.0001, at + 0.34);
            tone.connect(envelope);
            envelope.connect(audio.destination);
            tone.start(at);
            tone.stop(at + 0.35);
        }
        return true;
    } catch {
        // Visual hand indicators still work without Web Audio.
        return false;
    }
}
