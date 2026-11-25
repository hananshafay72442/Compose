import { lazy } from 'react';
import LazyPanel from '../components/LazyPanel';

const DeadlinesPanel = lazy(() => import('../features/deadlines/DeadlinesPanel.jsx'));
const Settings = lazy(() => import('./settings/SettingsPage.jsx'));
const Profile = lazy(() => import('./profile/ProfilePage.jsx'));

export function DeadlinesPage() {
    return <LazyPanel><DeadlinesPanel /></LazyPanel>;
}
export function SettingsPage() {
    return <LazyPanel><Settings /></LazyPanel>;
}
export function ProfilePage() {
    return <LazyPanel><Profile /></LazyPanel>;
}

