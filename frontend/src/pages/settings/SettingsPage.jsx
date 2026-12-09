import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useAccount } from '../../features/account/AccountContext';
import { api } from '../../api';
import { REMINDERS, timeZone } from '../../features/events/eventTime';
import { enableBrowserPush, disableBrowserPush, pushSupported, testBrowserPush } from '../../features/notifications/browserPush';
import { SettingsLoading } from '../../features/account/AccountLoading';
import styles from '../../features/account/Account.module.css';
import AccountNavigation from '../../features/account/AccountNavigation';
import Switch from '../../components/Switch';
import AppearanceSettings from './AppearanceSettings';
import desktop from './DesktopAccount.module.css';
import GitHubIntegration from '../../features/account/GitHubIntegration';
import { rememberNotificationChoice } from '../../features/notifications/notificationPromptChoice';

export default function SettingsPage() {
    const account = useAccount();
    return <section className={styles.page + ' ' + desktop.page}><header className={styles.heading}><h1>Settings</h1><p>Keep Compose working the way you do.</p></header>
        <AccountNavigation />
        <div className={desktop.settingsGrid}><div className={desktop.appearance}><AppearanceSettings /></div>
        <section className={styles.card + ' ' + desktop.tutorials}><h2>Product tutorials</h2><p className={styles.hint}>Take a quick tour of your workspace or revisit room collaboration.</p><div className={styles.actions}><Link className={styles.quiet} to="/dashboard?tour=workspace">Replay workspace tour</Link><Link className={styles.quiet} to="/dashboard/rooms?tour=room">Replay room tour</Link></div></section>
        {account.error && <p role="alert" className={styles.error}>{account.error} <button type="button" onClick={account.retry}>Retry</button></p>}
        {account.settings && <div className={desktop.integrations}><GitHubIntegration reload={account.retry}/></div>}
        {account.settings && (account.user.hasPassword || account.user.googleLinked) && <div className={desktop.security}><PasswordForm user={account.user} addPassword={account.addPassword} /></div>}
        {!account.settings ? !account.error && <SettingsLoading user={account.user} /> : <Preferences userId={account.user.id} settings={account.settings} saveSettings={account.saveSettings} />}</div>
    </section>;
}

function PasswordForm({ user, addPassword }) {
    const [query] = useSearchParams();
    const [busy, setBusy] = useState(false);
    const [state, setState] = useState(null);
    const adding = !user.hasPassword;
    const needsSignIn = adding && (user.recentlyAuthenticated === false || state?.needsSignIn);
    const action = adding ? 'Add a password' : 'Change password';

    async function submit(event) {
        event.preventDefault();
        if (busy) return;
        const form = event.currentTarget;
        const body = Object.fromEntries(new FormData(form));
        setBusy(true);
        setState(null);
        try {
            let message;
            if (adding) {
                message = await addPassword({ password: body.newPassword, confirm_password: body.confirmPassword });
            } else {
                await api('/account/password', { method: 'PUT', body });
                message = 'Password changed. Your other sessions have been signed out.';
            }
            form.reset();
            setState({ message });
        } catch (err) {
            setState({ error: err.message, needsSignIn: adding && err.status === 403 });
        } finally {
            setBusy(false);
        }
    }

    return <form className={styles.card} onSubmit={submit}>
        <h2>{action}</h2>
        {adding && <p className={styles.hint}>Optional. Add a password to sign in with your email as well as Google.</p>}
        {adding && query.has('google') && !state?.error && !state?.message && <p className={styles.error} role="alert">Google could not confirm your sign-in. Try again with your linked Google account.</p>}
        {state?.error && <p role="alert" className={styles.error}>{state.error}</p>}
        {state?.message && <p role="status" className={styles.status}>{state.message}</p>}
        {needsSignIn ? (
            <a className={styles.primary} href="/api/auth/google/reauth">Confirm with Google</a>
        ) : <>
            {!adding && <label className={styles.field}>Current password<input name="currentPassword" type="password" autoComplete="current-password" maxLength={128} required disabled={busy} /></label>}
            <label className={styles.field}>New password<input name="newPassword" type="password" autoComplete="new-password" minLength={15} maxLength={128} required disabled={busy} /></label>
            <label className={styles.field}>Confirm new password<input name="confirmPassword" type="password" autoComplete="new-password" minLength={15} maxLength={128} required disabled={busy} /></label>
            <button className={styles.primary} disabled={busy} type="submit">{busy ? 'Saving…' : action}</button>
        </>}
    </form>;
}

function Preferences({ userId, settings, saveSettings }) {
    const [values,setValues] = useState({...settings,deadlineReminderMinutes:settings.deadlineReminderMinutes ?? 1440,deadlineFifteenEnabled:settings.deadlineFifteenEnabled ?? true,deadlineDueEnabled:settings.deadlineDueEnabled ?? true,timezone:settings.timezone || timeZone()});
    const [busy,setBusy] = useState(false), [status,setStatus] = useState(''), [error,setError] = useState('');
    const [pushConfig,setPushConfig] = useState(null), [pushBusy,setPushBusy] = useState(false);
    const [deviceEnabled,setDeviceEnabled] = useState(false);
    const zones = [...new Set([timeZone(), 'UTC', ...(Intl.supportedValuesOf?.('timeZone') || [])])];
    useEffect(() => {
        let stopped=false;
        api('/notifications/push-config').then(data => { if(!stopped) setPushConfig(data); }).catch(() => { if(!stopped) setPushConfig({configured:false}); });
        navigator.serviceWorker?.getRegistration().then(async registration => {
            const subscription = await registration?.pushManager?.getSubscription();
            if(!stopped) setDeviceEnabled(Boolean(subscription && 'Notification' in window && Notification.permission === 'granted'));
        }).catch(() => {});
        return () => {stopped=true;};
    }, []);
    function change(key,value) { setValues(current => ({...current,[key]:value})); setStatus(''); }
    async function save(event) {
        event.preventDefault(); setBusy(true); setStatus(''); setError('');
        try { await saveSettings({notificationsEnabled:values.notificationsEnabled,deadlineReminderMinutes:values.deadlineReminderMinutes,deadlineFifteenEnabled:values.deadlineFifteenEnabled,deadlineDueEnabled:values.deadlineDueEnabled,timezone:values.timezone}); setStatus('Settings saved.'); }
        catch(err) {setError(err.message);} finally {setBusy(false);}
    }
    async function browserAlerts(enable) {
        setPushBusy(true); setError(''); setStatus('');
        try {
            if(enable) {
                await enableBrowserPush(pushConfig, { reconnect: deviceEnabled });
                await saveSettings({pushEnabled:true,notificationsEnabled:true});
                setValues(current => ({...current,notificationsEnabled:true})); setDeviceEnabled(true);
            } else {
                await saveSettings({pushEnabled:false});
                await disableBrowserPush(); setDeviceEnabled(false);
            }
            rememberNotificationChoice(userId, enable ? 'enabled' : 'disabled');
            setStatus(enable ? 'Browser alerts enabled on this device.' : 'Browser alerts turned off.');
        } catch(err) {setError(err.message);} finally {setPushBusy(false);}
    }
    async function testPush() {
        setPushBusy(true);setError('');setStatus('');
        try { await testBrowserPush(); setStatus('Test notification accepted by the push provider. Check your system notification tray.'); }
        catch(err){setError(err.message);}finally{setPushBusy(false);}
    }
    return <><form className={styles.card + ' ' + desktop.preferences} onSubmit={save}><h2>Notifications & reminders</h2>
        <label className={styles.toggle}><span><strong>Room notifications</strong><small>Receive announcements, new deadlines, reminders, chat messages, mentions, replies, assignments and review decisions. The Compose inbox remains available.</small></span><Switch aria-label="Room notifications" checked={values.notificationsEnabled} onChange={event => change('notificationsEnabled',event.target.checked)} disabled={busy || pushBusy} /></label>
        <label className={styles.field}>Deadline reminder<select className={styles.settingsSelect} value={values.deadlineReminderMinutes} onChange={event => change('deadlineReminderMinutes', Number(event.target.value))} disabled={busy || pushBusy}><option value={0}>Off</option>{REMINDERS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select><small className={styles.hint}>Choose when Compose reminds you about deadlines in your rooms.</small></label>
        <label className={styles.toggle}><span><strong>15-minute deadline alert</strong><small>Remind me 15 minutes before a deadline, independently of my chosen reminder.</small></span><Switch aria-label="15-minute deadline alert" checked={values.deadlineFifteenEnabled} onChange={event => change('deadlineFifteenEnabled',event.target.checked)} disabled={busy || pushBusy} /></label>
        <label className={styles.toggle}><span><strong>Deadline due-time alert</strong><small>Notify me when an unfinished deadline reaches its due time. This does not mark the work as done.</small></span><Switch aria-label="Deadline due-time alert" checked={values.deadlineDueEnabled} onChange={event => change('deadlineDueEnabled',event.target.checked)} disabled={busy || pushBusy} /></label>
        <label className={styles.field}>Display time zone<select className={styles.settingsSelect} value={values.timezone} onChange={event => change('timezone',event.target.value)} disabled={busy || pushBusy}>{zones.map(zone => <option key={zone} value={zone}>{zone.replaceAll('_',' ')}</option>)}</select><small className={styles.hint}>Deadlines are shown in this time zone. New due times are entered in your device’s time zone.</small></label>
        <button className={styles.primary} type="submit" disabled={busy || pushBusy}>{busy ? 'Saving…' : 'Save settings'}</button>
    </form>
    <section className={styles.card + ' ' + desktop.devices}><h2>Device notifications</h2><p className={styles.hint}>Receive notifications on your home screen and notification tray, even when Compose is not open. Notifications include message previews, sender and room names, announcement titles, deadline titles and due times, task details and review decisions. These details may be visible on your lock screen; use your device's notification privacy settings to hide previews. On iPhone or iPad, add Compose to your Home Screen first, then open the installed web app and enable notifications. On Android, enable notifications in your browser or installed Compose app.</p>
        <label className={styles.toggle} aria-busy={pushBusy}><span><strong>Browser alerts</strong><small>{pushBusy ? 'Updating browser alerts…' : 'Allow notifications on your connected devices.'}</small></span><Switch aria-label="Browser alerts" checked={Boolean(settings.pushEnabled)} disabled={pushBusy || busy || !pushConfig?.configured || !pushSupported()} onChange={event => browserAlerts(event.target.checked)} /></label>
        {!pushSupported() ? <p className={styles.hint}>Use a browser that supports notifications over HTTPS or localhost.</p> : pushConfig?.configured === false ? <p className={styles.hint}>Browser alerts are not available yet. Your Compose inbox reminders still work.</p> : settings.pushEnabled && <div className={styles.actions}><button type="button" className={styles.quiet} disabled={pushBusy || busy || !pushConfig} onClick={() => browserAlerts(true)}>{pushBusy ? 'Updating…' : deviceEnabled ? 'Reconnect this browser' : 'Connect this browser'}</button>{deviceEnabled && <button type="button" className={styles.quiet} disabled={pushBusy || busy} onClick={testPush}>Send test notification</button>}</div>}
        <p className={styles.hint}>{settings.pushEnabled ? `${deviceEnabled ? 'This browser is connected.' : 'Connect this browser to receive alerts here.'} Turning browser alerts off stops them on all your devices.` : 'Compose will never request notification permission just for opening a page.'}</p>
    </section>
    {error && <p className={styles.error} role="alert">{error}</p>}{status && <p className={styles.status} role="status">{status}</p>}
    <p className={styles.hint}>Update your name and bio on <Link to="/dashboard/profile">your profile</Link>.</p></>;
}
