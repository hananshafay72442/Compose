import { useLayoutEffect } from 'react';
import { createBrowserRouter, redirect, Outlet } from 'react-router';
import ConnectionErrorGate from './ConnectionErrorGate';
import { finishStartup, waitForStartup } from './finishStartup.js';
import { routePaths } from './routePaths';
import { api } from '../api';
import { getUser } from '../features/auth/authApi';


import { ErrorPreviewPage, NotFoundPage, RouteErrorPage } from '../pages/errors/ErrorPage';

function loadPublicUser({ request }) {
    // Keep public pages available if the session check is temporarily unavailable.
    return getUser(request.signal).catch(() => null);
}

async function redirectSignedIn(args) {
    const user = await loadPublicUser(args);
    return user ? redirect(user.isSupportAdmin ? '/admin' : '/dashboard') : null;
}

async function publicWorkspace(args) {
    const user = await loadPublicUser(args);
    if (user?.isSupportAdmin) throw redirect('/admin');
    return user;
}

async function requireAdmin({ request }) {
    const user = await getUser(request.signal);
    if (!user) throw redirect('/login?next=' + encodeURIComponent(new URL(request.url).pathname));
    if (!user.isSupportAdmin) throw redirect('/dashboard');
    return user;
}

const routes = [
    { path: routePaths.home, loader: publicWorkspace, lazy: async () => ({ Component: (await import('../pages/home/HomePage.jsx')).default }) },
    ...[routePaths.privacyPolicy, routePaths.termsOfService, routePaths.cookies, routePaths.accessibility].map(path => ({ path, lazy: async () => ({ Component: (await import('../pages/trust/PolicyPage')).default }) })),
    { path: '/privacy', loader: ({ request }) => redirect(routePaths.privacyPolicy + new URL(request.url).search) },
    { path: '/terms', loader: ({ request }) => redirect(routePaths.termsOfService + new URL(request.url).search) },
    { path: '/feedback', loader: publicWorkspace, lazy: async () => ({ Component: (await import('../pages/trust/FeedbackPage')).default }) },
    ...['/forgot-password', '/reset-password'].map(path => ({ path, lazy: async () => ({ Component: (await import('../pages/login/PasswordRecoveryPage')).default }) })),
    { path: routePaths.login, loader: redirectSignedIn, lazy: async () => ({ Component: (await import('../pages/login/LoginPage.jsx')).default }) },
    { path: routePaths.register, loader: redirectSignedIn, lazy: async () => ({ Component: (await import('../pages/register/RegisterPage.jsx')).default }) },
    { path: routePaths.verifyEmail, lazy: async () => ({ Component: (await import('../pages/register/RegisterPage.jsx')).default }) },
    { path: '/complete-account', lazy: async () => ({ Component: (await import('../pages/register/RegisterPage.jsx')).default }) },
    { path: routePaths.errorPreview, Component: ErrorPreviewPage },
    { path: routePaths.admin, loader: requireAdmin, lazy: async () => ({ Component: (await import('../pages/admin/SupportAdminPage.jsx')).default }) },
    { path: routePaths.adminProfile, loader: requireAdmin, lazy: async () => ({ Component: (await import('../pages/admin/AdminProfilePage.jsx')).default }) },
    { path: routePaths.adminSupport, loader: () => redirect('/admin') },
    {
        path: routePaths.resourcePdf,
        loader: async ({ params, request }) => {
            const { token, resourceId } = params;
            if (!/^\d+$/.test(resourceId)) throw new Response(null, { status: 404 });
            const resource = await api(`/room/${encodeURIComponent(token)}/resources/${resourceId}`, { signal: request.signal });
            if (!resource.previewUrl) throw new Response(null, { status: 404 });
            return resource;
        },
        lazy: async () => ({ Component: (await import('../features/library/PdfReader')).default }),
    },

    {
        path: routePaths.dashboard,
        id: 'dashboard',
        lazy: async () => ({ Component: (await import('../layouts/dashboard/DashboardLayout.jsx')).default }),
        shouldRevalidate: () => false,

        loader: async ({ request }) => {
            const user = await getUser(request.signal);

            if (!user) {
                const url = new URL(request.url);
                throw redirect('/login?next=' + encodeURIComponent(url.pathname + url.search));
            }

            if (user.isSupportAdmin) throw redirect('/admin');
            return user;
        },

        children: [
            { index: true, lazy: async () => ({ Component: (await import('../pages/dashboard/DashboardPage.jsx')).default }) },
            {
                path: routePaths.rooms,
                children: [
                    { index: true, lazy: async () => ({ Component: (await import('../pages/rooms/RoomPage.jsx')).default }) },
                    { path: routePaths.newRoom, lazy: async () => ({ Component: (await import('../features/rooms/RoomCreate')).default }) },
                    { path: routePaths.joinRoom, lazy: async () => ({ Component: (await import('../features/rooms/RoomJoin')).default }) },
                    { path: routePaths.room, lazy: async () => ({ Component: (await import('../features/rooms/RoomDetail')).default }) },
                ],
            },
            { path: routePaths.notifications, lazy: async () => ({ Component: (await import('../features/notifications/NotificationsPage')).default }) },
            { path: routePaths.university, lazy: async () => ({ Component: (await import('../pages/moellim/MoellimPage')).default }) },
            { path: routePaths.moellim, loader: ({ request }) => redirect('/dashboard/university' + new URL(request.url).search) },
            { path: routePaths.support, lazy: async () => ({ Component: (await import('../pages/support/SupportPage')).default }) },
            { path: routePaths.settings, lazy: async () => ({ Component: (await import('../pages/settings/SettingsPage.jsx')).default }) },
            { path: routePaths.profile, lazy: async () => ({ Component: (await import('../pages/profile/ProfilePage.jsx')).default }) },
            { path: routePaths.deadlines, lazy: async () => ({ Component: (await import('../features/deadlines/DeadlinesPanel.jsx')).default }) },
            { path: routePaths.chats, lazy: async () => ({ Component: (await import('../pages/chats/ChatsPage')).default }) },
            { path: routePaths.calendar, lazy: async () => ({ Component: (await import('../features/calendar/PersonalCalendar')).default }) },
            { path: routePaths.events, loader: ({ request }) => redirect('/dashboard/deadlines' + new URL(request.url).search) },
        ],
    },
    { path: '*', Component: NotFoundPage },
];

function StartupRoute() {
    useLayoutEffect(() => waitForStartup(), []);
    return <>
        <Outlet />
        <ConnectionErrorGate />
    </>;
}

function StartupError() {
    useLayoutEffect(() => { finishStartup(); }, []);
    return <RouteErrorPage />;
}

function InitialFallback() { return null; }

export const router = createBrowserRouter([{
    Component: StartupRoute,
    ErrorBoundary: StartupError,
    HydrateFallback: InitialFallback,
    children: routes,
}]);
