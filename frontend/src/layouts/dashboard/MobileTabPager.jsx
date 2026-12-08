import { useRef } from 'react';
import { Route, Routes, useLocation } from 'react-router';
import DashboardPage from '../../pages/dashboard/DashboardPage';
import RoomPage from '../../pages/rooms/RoomPage';
import MoellimPage from '../../pages/moellim/MoellimPage';
import PersonalCalendar from '../../features/calendar/PersonalCalendar';
import ChatsPage from '../../pages/chats/ChatsPage';
import useMobileTabSwipe from './useMobileTabSwipe';
import { mobileTabs } from './mobileTabs';
import styles from './MobileTabPager.module.css';

function MobileHome() { return <DashboardPage mobile />; }
function MobileRooms() { return <RoomPage mobile />; }
function MobileChats() { return <ChatsPage mobile />; }
const pages = [MobileHome, MobileRooms, PersonalCalendar, MobileChats, MoellimPage];

export default function MobileTabPager() {
    const viewport = useRef(null);
    const location = useLocation();
    const index = mobileTabs.findIndex(tab => tab.to === location.pathname);
    const preview = useMobileTabSwipe(viewport);
    const visible = preview == null || preview === index ? [index] : [index, preview];

    return <div className={styles.viewport} ref={viewport} data-mobile-tab-pager>
        {visible.map(position => {
            const Page = pages[position];
            const active = position === index;
            return <div key={position} className={styles.panel} data-tab-panel={position}
                data-active={active} data-home={position === 0} inert={!active} aria-hidden={!active}
                style={{ '--panel-side': Math.sign(position - index) }}>
                <Routes location={active ? location : { pathname: mobileTabs[position].to, search: '', hash: '' }}>
                    <Route path="*" element={<Page />} />
                </Routes>
            </div>;
        })}
    </div>;
}
