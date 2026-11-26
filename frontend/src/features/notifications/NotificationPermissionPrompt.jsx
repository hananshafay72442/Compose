import { useEffect, useId, useState } from 'react';
import { Link } from 'react-router';
import { api } from '../../api';
import { useAccount } from '../account/AccountContext';
import NotificationIcon from '../../components/icons/NotificationIcon';
import { enableBrowserPush, pushSupported } from './browserPush';
import styles from './NotificationPermissionPrompt.module.css';
import { notificationChoiceMade, rememberNotificationChoice } from './notificationPromptChoice';

export default function NotificationPermissionPrompt({ active }) {
    const { user, settings, saveSettings } = useAccount();
    const title = useId();
    const [offer, setOffer] = useState(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [blocked, setBlocked] = useState(false);

    useEffect(() => {
        if (!active || !settings || notificationChoiceMade(user.id)) return;
        const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
        const install = ios && !matchMedia('(display-mode: standalone)').matches && !navigator.standalone;
        if ((!pushSupported() && !install) || ('Notification' in window && Notification.permission === 'denied')) return;
        const controller = new AbortController();
        const timer = setTimeout(async () => {
            try {
                const config = await api('/notifications/push-config', { signal: controller.signal });
                if (controller.signal.aborted || !config.configured || notificationChoiceMade(user.id)) return;
                if (!install && settings.pushEnabled && Notification.permission === 'granted') {
                    const registration = await navigator.serviceWorker.getRegistration().catch(() => null);
                    const subscription = await registration?.pushManager?.getSubscription().catch(() => null);
                    if (subscription) return;
                }
                if (!controller.signal.aborted && (!('Notification' in window) || Notification.permission !== 'denied')) setOffer({ config, install });
            } catch { /* An unavailable notification service must not interrupt the dashboard. */ }
        }, 1500);
        return () => { clearTimeout(timer); controller.abort(); };
    }, [active, settings, user.id]);

    function dismiss() { rememberNotificationChoice(user.id, 'dismissed'); setOffer(null); }
    async function enable() {
        setBusy(true); setError('');
        try {
            await enableBrowserPush(offer.config);
            await saveSettings({ pushEnabled: true, notificationsEnabled: true });
            rememberNotificationChoice(user.id, 'enabled');
            setOffer(null);
        } catch (err) {
            setError(err.message || 'Notifications could not be enabled. You can try again in Settings.');
            setBlocked('Notification' in window && Notification.permission === 'denied');
        } finally { setBusy(false); }
    }

    if (!active || !offer) return null;
    return <aside className={styles.prompt} aria-labelledby={title} aria-busy={busy} data-notification-permission-prompt>
        <div className={styles.heading}><span className={styles.icon}><NotificationIcon /></span>
            <h2 id={title}>{offer.install ? 'Keep your reminders close' : 'Stay up to date with Compose'}</h2></div>
        <p>{offer.install ? 'Add Compose to your Home Screen, then turn on notifications in the installed app.' : 'Get messages, university updates and deadline reminders, even when Compose is closed.'}</p>
        {error && <p className={styles.error} role="status">{error}</p>}
        <div className={styles.actions}>
            <button type="button" className={styles.later} disabled={busy} onClick={dismiss}>Not now</button>
            {offer.install || blocked ? <Link className={styles.enable} to="/dashboard/settings" onClick={dismiss}>{offer.install ? 'Set up notifications' : 'Open settings'}</Link>
                : <button type="button" className={styles.enable} disabled={busy} onClick={enable}>{busy ? 'Enabling…' : error ? 'Try again' : 'Enable notifications'}</button>}
        </div>
    </aside>;
}
