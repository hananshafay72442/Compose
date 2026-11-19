import { lazy, Suspense } from 'react';
import Skeleton from '../components/Skeleton';

const EventsPanel = lazy(() => import('../features/events/EventsPanel.jsx'));
const Settings = lazy(() => import('./settings/SettingsPage.jsx'));
const Profile = lazy(() => import('./profile/ProfilePage.jsx'));

export function EventsPage() {
    return <Suspense fallback={<Skeleton kind="workspace" />}><EventsPanel /></Suspense>;
}
export function SettingsPage() {
    return <Suspense fallback={<Skeleton kind="workspace" />}><Settings /></Suspense>;
}
export function ProfilePage() {
    return <Suspense fallback={<Skeleton kind="workspace" />}><Profile /></Suspense>;
}
