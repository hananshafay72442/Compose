import { createBrowserRouter } from 'react-router';
import { getUser } from '../features/auth/authApi';

import HomePage from '../pages/home/HomePage.jsx';
import LoginPage from '../pages/login/LoginPage.jsx';
import RegisterPage from '../pages/register/RegisterPage.jsx';

import DashboardLayout from '../layouts/dashboard/DashboardLayout.jsx';
import DashboardPage from '../pages/dashboard/DashboardPage.jsx';
import RoomPage from '../pages/rooms/RoomPage.jsx';
import SettingsPage from '../pages/settings/SettingsPage.jsx';

export const router = createBrowserRouter([
    { path: '/', Component: HomePage },
    { path: '/login', Component: LoginPage },
    { path: '/register', Component: RegisterPage },

    {
        path: '/dashboard',
        Component: DashboardLayout,

        loader: async () => {
            const user = await getUser();

            if (!user) {
                throw redirect('/login');
            }

            return user;
        },
        
        children: [
            {
                index: true,
                Component: DashboardPage,
            },
        ],

        children: [
            { index: true, Component: DashboardPage },
            { path: 'rooms', Component: RoomPage },
            { path: 'settings', Component: SettingsPage },
        ],
    },
]);