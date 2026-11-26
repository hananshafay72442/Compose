import { createBrowserRouter, redirect } from 'react-router';
import { getUser } from '../features/auth/authApi';

import HomePage from '../pages/home/HomePage.jsx';
import LoginPage from '../pages/login/LoginPage.jsx';
import RegisterPage from '../pages/register/RegisterPage.jsx';

import MoellimPage from '../pages/moellim/MoellimPage';
import SupportPage from '../pages/support/SupportPage';
import DashboardLayout from '../layouts/dashboard/DashboardLayout.jsx';
import DashboardPage from '../pages/dashboard/DashboardPage.jsx';
import RoomPage from '../pages/rooms/RoomPage.jsx';
import RoomCreate from '../features/rooms/RoomCreate';
import RoomJoin from '../features/rooms/RoomJoin';
import RoomDetail from '../features/rooms/RoomDetail';
import RoomError from '../features/rooms/RoomError';
import NotificationsPage from '../features/notifications/NotificationsPage';
import { DeadlinesPage, SettingsPage, ProfilePage } from '../pages/accountRoutes.jsx';

function loadPublicUser({ request }) {
    // Keep public pages available if the session check is temporarily unavailable.
    return getUser(request.signal).catch(() => null);
}

async function redirectSignedIn(args) {
    const user = await loadPublicUser(args);
    return user ? redirect('/dashboard') : null;
}

export const router = createBrowserRouter([
    { path: '/', Component: HomePage, loader: loadPublicUser },
    { path: '/login', Component: LoginPage, loader: redirectSignedIn },
    { path: '/register', Component: RegisterPage, loader: redirectSignedIn },
    { path: '/verify-email', Component: RegisterPage },

    {
        path: '/dashboard',
        Component: DashboardLayout,
        shouldRevalidate: () => false,

        loader: async ({ request }) => {
            const user = await getUser(request.signal);

            if (!user) {
                const url = new URL(request.url);
                throw redirect('/login?next=' + encodeURIComponent(url.pathname + url.search));
            }

            return user;
        },

        children: [
            { index: true, Component: DashboardPage },
            {
                path: 'rooms',
                errorElement: <RoomError />,
                children: [
                    { index: true, Component: RoomPage },
                    { path: 'new', Component: RoomCreate },
                    { path: 'join', Component: RoomJoin },
                    { path: ':token', Component: RoomDetail },
                ],
            },
            { path: 'notifications', Component: NotificationsPage },
            { path: 'university', Component: MoellimPage },
            { path: 'moellim', loader: ({ request }) => redirect('/dashboard/university' + new URL(request.url).search) },
            { path: 'support', Component: SupportPage },
            { path: 'settings', Component: SettingsPage },
            { path: 'profile', Component: ProfilePage },
            { path: 'deadlines', Component: DeadlinesPage },
            { path: 'events', loader: ({ request }) => redirect('/dashboard/deadlines' + new URL(request.url).search) },
        ],
    },
]);
