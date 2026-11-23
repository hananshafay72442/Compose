import { lazy } from 'react';
import LazyPanel from '../components/LazyPanel';

const EventsPanel = lazy(() => import('../features/events/EventsPanel.jsx'));
const Settings = lazy(() => import('./settings/SettingsPage.jsx'));
const Profile = lazy(() => import('./profile/ProfilePage.jsx'));

export function EventsPage() {
    return <LazyPanel><EventsPanel /></LazyPanel>;
}
export function SettingsPage() {
    return <LazyPanel><Settings /></LazyPanel>;
}
export function ProfilePage() {
    return <LazyPanel><Profile /></LazyPanel>;
}

