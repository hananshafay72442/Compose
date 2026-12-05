import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useMatch, useParams, useRouteError, useRouteLoaderData } from 'react-router';
import ComposeLogo from '../../brand/logo/react/ComposeLogo.jsx';
import Navbar from '../../layouts/public/Navbar';
import LandingCta from '../home/components/LandingCta';
import RabbitArt from './RabbitArt';
import styles from './ErrorPage.module.css';

const pages = {
    400: { title: 'That request didn’t work', text: 'Check the address or return home and try again.', scene: 'letter' },
    401: { title: 'Please sign in again', text: 'Sign in to continue to this page.', scene: 'key' },
    403: { title: 'You don’t have access', text: 'If you need access to this page, ask the person who shared it.', scene: 'door' },
    404: { title: 'Page not found', text: 'The page you’re looking for may have moved or been removed.', scene: 'folder' },
    429: { title: 'Too many requests', text: 'Wait a moment before trying again.', scene: 'clock' },
    500: { title: 'Something went wrong', text: 'Compose ran into an unexpected problem. Try loading the page again.', scene: 'papers' },
    503: { title: 'Service unavailable', text: 'Compose is temporarily unavailable. Give it a moment, then try again.', scene: 'repair' },
    offline: { title: 'You’re offline', text: 'Check your connection and try again when you’re back online.', scene: 'cable' },
};

const retryCodes = new Set(['429', '500', '503', 'offline']);

function getPageCode(error) {
    const status = String(error?.status);
    if (Object.hasOwn(pages, status)) return status;
    if (['502', '504'].includes(status)) return '503';
    if (Number(status) >= 400 && Number(status) < 500) return '400';
    if (!navigator.onLine) return 'offline';
    if (error?.code === 'network_error') return '503';
    return '500';
}

export function ErrorPage({ code, room = false, user, preview = false, recovery }) {
    const heading = useRef(null);
    const [retryNote, setRetryNote] = useState('');
    const [checking, setChecking] = useState(false);
    const location = useLocation();
    const page = pages[code];
    const retry = retryCodes.has(code);
    const signInUrl = preview ? '/login' : '/login?next=' + encodeURIComponent(location.pathname + location.search);
    const home = room ? '/dashboard/rooms' : '/';
    const homeText = room ? 'Back to rooms' : 'Back to home';
    const isMissingRoom = code === '404' && room;
    const title = isMissingRoom ? 'Room not found' : page.title;
    const text = isMissingRoom ? 'The room may have been removed, or its link may be incorrect.' : page.text;

    useEffect(() => {
        const previousTitle = document.title;
        document.title = title + ' · Compose';
        heading.current?.focus();
        return () => { document.title = previousTitle; };
    }, [title, location.key]);

    async function retryPage() {
        if(checking)return;
        if (!navigator.onLine) {
            setRetryNote('You’re still offline. Try again after reconnecting.');
            return;
        }
        if(recovery){
            setChecking(true);setRetryNote('Checking the connection…');
            const ok=await recovery();
            if(!ok){setChecking(false);setRetryNote('Still unable to connect. Compose will keep checking.');}
            return;
        }
        window.location.reload();
    }

    return (
        <div className={styles.frame}>
            {preview && <meta name="robots" content="noindex" />}
            <div className={styles.panel}>
                {recovery?<div className={styles.recoveryBrand}><ComposeLogo palette="theme" motion="fold" width={140} label="Compose" /></div>:<Navbar className={styles.navbar} user={user} />}
                <main className={styles.main} aria-labelledby="error-title" data-error-code={code}>
                    <span className={styles.code}>{code === 'offline' ? 'Offline' : code}</span>
                    <h1 id="error-title" ref={heading} tabIndex={-1}>{title}</h1>
                    <p>{text}</p>
                    <div className={styles.actions}>
                        {code === '401' ? <LandingCta to={signInUrl}>Sign in</LandingCta>
                            : retry ? <LandingCta onClick={retryPage}>Try again</LandingCta>
                                : <LandingCta to={home}>{homeText}</LandingCta>}
                        {!recovery && (retry || code === '401') && <Link to={home} className={styles.secondary}>{homeText}</Link>}
                    </div>
                    {recovery && <p>Your current workspace stays open. Compose will reconnect automatically.</p>}
                    {retryNote && <p role="status">{retryNote}</p>}
                    <RabbitArt key={page.scene} scene={page.scene} />
                </main>
            </div>
        </div>
    );
}

export function RouteErrorPage() {
    const error = useRouteError();
    const match = useMatch('/dashboard/rooms/:token');
    const user = useRouteLoaderData('dashboard');
    const room = match && !['new', 'join'].includes(match.params.token);
    return <ErrorPage code={getPageCode(error)} room={Boolean(room)} user={user} />;
}

export function NotFoundPage() {
    return <ErrorPage code="404" />;
}

export function ErrorPreviewPage() {
    const { code } = useParams();
    return Object.hasOwn(pages, code) ? <ErrorPage code={code} preview /> : <NotFoundPage />;
}
