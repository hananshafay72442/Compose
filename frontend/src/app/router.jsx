import { createBrowserRouter, redirect } from 'react-router';
import { getUser } from '../features/auth/authApi';

import HomePage from '../pages/home/HomePage.jsx';
import LoginPage from '../pages/login/LoginPage.jsx';
import RegisterPage from '../pages/register/RegisterPage.jsx';

import DashboardLayout from '../layouts/dashboard/DashboardLayout.jsx';
import RoomError from '../features/rooms/RoomError';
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
            { index: true, lazy: async () => ({ Component: (await import('../pages/dashboard/DashboardPage.jsx')).default }) },
            {
                path: 'rooms',
                errorElement: <RoomError />,
                children: [
                    { index: true, lazy: async () => ({ Component: (await import('../pages/rooms/RoomPage.jsx')).default }) },
                    { path: 'new', lazy: async () => ({ Component: (await import('../features/rooms/RoomCreate')).default }) },
                    { path: 'join', lazy: async () => ({ Component: (await import('../features/rooms/RoomJoin')).default }) },
                    { path: ':token', lazy: async () => ({ Component: (await import('../features/rooms/RoomDetail')).default }) },
                ],
            },
            { path: 'notifications', lazy: async () => ({ Component: (await import('../features/notifications/NotificationsPage')).default }) },
            { path: 'university', lazy: async () => ({ Component: (await import('../pages/moellim/MoellimPage')).default }) },
            { path: 'moellim', loader: ({ request }) => redirect('/dashboard/university' + new URL(request.url).search) },
            { path: 'support', lazy: async () => ({ Component: (await import('../pages/support/SupportPage')).default }) },
            { path: 'settings', Component: SettingsPage },
            { path: 'profile', Component: ProfilePage },
            { path: 'deadlines', Component: DeadlinesPage },
            { path: 'events', loader: ({ request }) => redirect('/dashboard/deadlines' + new URL(request.url).search) },
        ],
    },
]);
