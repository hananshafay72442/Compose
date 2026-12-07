import { createContext, useContext, useEffect, useState } from 'react';
import { api } from '../../api';
const AccountContext = createContext(null);

export function AccountProvider({ initialUser, children }) {
    const [account, setAccount] = useState({ user: initialUser, settings: null });
    const [error, setError] = useState('');
    const [attempt, setAttempt] = useState(0);
    useEffect(() => {
        const controller = new AbortController();
        api('/account', { signal: controller.signal }).then(data => {
            if (!controller.signal.aborted) { setAccount(data); setError(''); }
        }).catch(err => { if (!controller.signal.aborted) setError(err.message); });
        return () => controller.abort();
    }, [attempt, initialUser.id]);
    useEffect(() => {
        const refresh = () => { if (!document.hidden) setAttempt(value => value + 1); };
        window.addEventListener('focus', refresh);
        document.addEventListener('visibilitychange', refresh);
        return () => { window.removeEventListener('focus', refresh); document.removeEventListener('visibilitychange', refresh); };
    }, []);
    async function saveSettings(values) {
        const previous = account.settings;
        setAccount(current => ({ ...current, settings: { ...current.settings, ...values } }));
        try {
            const result = await api('/account/settings', { method: 'PATCH', body: values });
            setAccount(current => ({ ...current, settings: result.settings }));
            return result.settings;
        } catch (err) {
            setAccount(current => ({ ...current, settings: previous }));
            throw err;
        }
    }
    async function saveProfile(values) {
        const previous = account.user;
        setAccount(current => ({ ...current, user: { ...current.user, ...values } }));
        try {
            const result = await api('/account/profile', { method: 'PATCH', body: values });
            setAccount(current => ({ ...current, user: result.user }));
        } catch (err) {
            setAccount(current => ({ ...current, user: previous }));
            throw err;
        }
    }
    async function addPassword(values) {
        const result = await api('/account/setup', { method: 'POST', body: values });
        setAccount(current => ({ ...current, user: result.user }));
        return result.message;
    }
    return <AccountContext.Provider value={{ ...account, error, retry: () => setAttempt(value => value + 1), saveSettings, saveProfile, addPassword }}>{children}</AccountContext.Provider>;
}
// eslint-disable-next-line react-refresh/only-export-components
export function useAccount() { return useContext(AccountContext); }
