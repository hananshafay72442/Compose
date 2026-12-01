import { useState } from 'react';
import { clearAnalyticsCookies, loadAnalytics, readPreferences, savePreferences } from './preferences';
import styles from '../../pages/trust/Trust.module.css';

export function PreferenceControls({ onSaved }) {
    const [saved, setSaved] = useState(false);
    function choose(enabled) {
        const wasLoaded = Boolean(document.getElementById('compose-analytics'));
        const value = savePreferences(enabled);
        if (enabled) loadAnalytics(value);
        else clearAnalyticsCookies();
        setSaved(readPreferences() ? 'Your choice has been saved for this browser.' : 'Storage is unavailable. Your choice applies to this page only.'); onSaved?.();
        // Unload scripts already running when withdrawing a previous choice.
        if (!enabled && wasLoaded) location.reload();
    }
    return <div><div className={styles.buttons}>
        <button type="button" onClick={() => choose(false)}>Use essential only</button>
        <button type="button" onClick={() => choose(true)}>Allow analytics</button>
    </div>{saved && <p role="status">{saved}</p>}</div>;
}
export default function PrivacyNotice() {
    const [visible, setVisible] = useState(() => !readPreferences());
    if (!visible) return null;
    return <aside className={styles.notice} aria-label="Privacy choices">
        <strong>Your privacy, your choice.</strong><p>Essential storage keeps Compose working. Optional Google analytics loads only if you allow it. You can change your choice on the <a href="/cookies">cookies page</a>.</p>
        <PreferenceControls onSaved={() => setVisible(false)} />
    </aside>;
}
