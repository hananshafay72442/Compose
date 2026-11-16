import { createBrowserRouter, redirect } from 'react-router';
import { getUser } from '../features/auth/authApi';

import HomePage from '../pages/home/HomePage.jsx';
import LoginPage from '../pages/login/LoginPage.jsx';
import RegisterPage from '../pages/register/RegisterPage.jsx';

import DashboardLayout from '../layouts/dashboard/DashboardLayout.jsx';
import DashboardPage from '../pages/dashboard/DashboardPage.jsx';
import RoomPage from '../pages/rooms/RoomPage.jsx';
import RoomCreate from '../features/rooms/RoomCreate';
import RoomJoin from '../features/rooms/RoomJoin';
import RoomDetail from '../features/rooms/RoomDetail';
import RoomError from '../features/rooms/RoomError';
import { getRoom, listRooms } from '../features/rooms/roomApi';
import SettingsPage from '../pages/settings/SettingsPage.jsx';

async function loadRoomData(request, load) {
    try {
        return await load();
    } catch (error) {
        if (error.status === 401) {
            const url = new URL(request.url);
            throw redirect('/login?next=' + encodeURIComponent(url.pathname + url.search));
        }
        throw error;
    }
}

export const router = createBrowserRouter([
    { path: '/', Component: HomePage },
    { path: '/login', Component: LoginPage },
    { path: '/register', Component: RegisterPage },

    {
        path: '/dashboard',
        Component: DashboardLayout,

        loader: async ({ request }) => {
            const user = await getUser();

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
                    { index: true, Component: RoomPage,
                        loader: ({ request }) => loadRoomData(request, () => listRooms({ signal: request.signal })) },
                    { path: 'new', Component: RoomCreate },
                    { path: 'join', Component: RoomJoin },
                    { path: ':token', Component: RoomDetail,
                        loader: ({ params, request }) => loadRoomData(request, () => getRoom(params.token, { signal: request.signal })) },
                ],
            },
            { path: 'settings', Component: SettingsPage },
        ],
    },
]);