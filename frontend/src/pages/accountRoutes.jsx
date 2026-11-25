import { lazy } from 'react';
import LazyPanel from '../components/LazyPanel';

const DeadlineHub = lazy(() => import('../features/schedule/SchedulePanel.jsx'));
const Settings = lazy(() => import('./settings/SettingsPage.jsx'));
const Profile = lazy(() => import('./profile/ProfilePage.jsx'));

export function DeadlinesPage() {
    return <LazyPanel><DeadlineHub /></LazyPanel>;
}
export function SettingsPage() {
    return <LazyPanel><Settings /></LazyPanel>;
}
export function ProfilePage() {
    return <LazyPanel><Profile /></LazyPanel>;
}

