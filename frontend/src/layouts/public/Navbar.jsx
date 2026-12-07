import ProfileAvatar from '../../features/account/avatars/ProfileAvatar';
import { Link, useLocation, useNavigation } from 'react-router';
import { useEffect, useRef, useState } from 'react';
import ComposeLogo from '../../brand/logo/react/ComposeLogo.jsx';
import { signOut } from '../../features/notifications/browserPush';
import styles from './Navbar.module.css';

export default function Navbar({ className = '', user }) {
    const { pathname, hash, search } = useLocation();
    const navigation = useNavigation();
    const dashboardLoading = navigation.state === 'loading' &&
        navigation.location?.pathname.startsWith('/dashboard');
    const onHome = pathname === '/';
    const sectionBase = onHome ? '' : '/';
    const navRef = useRef(null);
    const menuButtonRef = useRef(null);
    const accountRef = useRef(null);
    const accountButtonRef = useRef(null);
    const [menuOpen, setMenuOpen] = useState(false);
    const [accountOpen, setAccountOpen] = useState(false);
    const [leaving, setLeaving] = useState(false);
    const [signOutError, setSignOutError] = useState('');
    const magneticProps = {
        className: styles.magneticLink,
        onPointerMove: handleTextMove,
        onPointerLeave: resetTextPosition,
    };

    useEffect(() => {
        if (!accountOpen) return;
        function dismiss(event) {
            if (!accountRef.current?.contains(event.target)) setAccountOpen(false);
        }
        document.addEventListener('pointerdown', dismiss);
        return () => document.removeEventListener('pointerdown', dismiss);
    }, [accountOpen]);

    useEffect(() => {
        const navbar = navRef.current;
        const root = document.documentElement;
        let frame = 0;
        function update() {
            frame = 0;
            const distance = root.scrollHeight - root.clientHeight;
            const progress = distance > 0 ? Math.max(0, Math.min(1, window.scrollY / distance)) : 0;
            navbar.style.setProperty('--page-progress', String(progress));
        }
        function schedule() {
            if (!frame) frame = window.requestAnimationFrame(update);
        }
        window.addEventListener('scroll', schedule, { passive: true });
        window.addEventListener('resize', schedule);
        const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(schedule);
        observer?.observe(document.body);
        schedule();
        return () => {
            window.removeEventListener('scroll', schedule);
            window.removeEventListener('resize', schedule);
            observer?.disconnect();
            window.cancelAnimationFrame(frame);
        };
    }, [pathname]);

    function handlePointerMove(event) {
        if(event.pointerType !== "mouse") return;

        const navbar = navRef.current;
        if(!navbar) return;

        const rect = navbar.getBoundingClientRect();
        const x = event.clientX - rect.left;
        const y = event.clientY - rect.top;

        navbar.style.setProperty(`--cursor-x`, `${x}px`);
        navbar.style.setProperty(`--cursor-y`, `${y}px`);
    }

    function handleTextMove(event) {
        if(event.pointerType !== "mouse") return;

        const link = event.currentTarget;
        const rect = link.getBoundingClientRect();

        const x = event.clientX - rect.left - rect.width / 2;
        const y = event.clientY - rect.top - rect.height / 2;

        link.style.setProperty("--text-x", `${x * 0.2}px`);
        link.style.setProperty("--text-y", `${y * 0.2}px`);
        link.style.setProperty("--text-rotation", `${x * 0.08}deg`);
    }

    function resetTextPosition(event) {
        const link = event.currentTarget;

        link.style.setProperty("--text-x", `0px`);
        link.style.setProperty("--text-y", `0px`);
        link.style.setProperty("--text-rotation", `0deg`);
    }

    function createRippleEffect(event) {
        if (event.pointerType !== "mouse") return;

        const link = event.currentTarget;
        const rect = link.getBoundingClientRect();

        const diameter = Math.hypot(rect.width, rect.height) * 2;
        const x = event.clientX - rect.left;
        const y = event.clientY - rect.top;

        link.style.setProperty("--cursor-x", `${x}px`);
        link.style.setProperty("--cursor-y", `${y}px`);
        link.style.setProperty("--diameter", `${diameter}px`);
    }

    function closeMenu() {
        setMenuOpen(false);
        setAccountOpen(false);
    }

    function goHome(event) {
        if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.altKey || event.ctrlKey || event.shiftKey) return;
        closeMenu();
        if (!onHome) return;
        window.scrollTo({ top: 0, behavior: 'instant' });
        if (!hash && !search) event.preventDefault();
    }

    function handleKeyDown(event) {
        if (event.key !== 'Escape') return;
        if (accountOpen) {
            setAccountOpen(false);
            accountButtonRef.current?.focus();
        } else if (menuOpen && menuButtonRef.current?.getClientRects().length) {
            closeMenu();
            menuButtonRef.current.focus();
        }
    }

    async function handleSignOut() {
        setLeaving(true);
        setSignOutError('');
        try {
            await signOut('/');
        } catch (error) {
            setSignOutError(error.message);
            setLeaving(false);
        }
    }

    return (
        <nav className={`${styles.navbar} ${className}`} aria-label="Main navigation" ref={navRef} data-signed-in={Boolean(user)} data-loading={dashboardLoading}
            onPointerEnter={handlePointerMove} onPointerMove={handlePointerMove} onKeyDown={handleKeyDown}>
            <span className={styles.scrollTrack} aria-hidden="true"><span /></span>
            {dashboardLoading && <svg className={styles.loadingBorder} role="progressbar" aria-label="Opening dashboard">
                <rect x="1" y="1" rx="15" pathLength="100" />
            </svg>}
            <Link className={styles.logo} to="/" aria-label="Compose home" onClick={goHome}>
                <ComposeLogo
                    palette="theme"
                    motion="fold"
                    width={140}
                    label=""
                />
            </Link>

            <button
                type="button"
                className={styles.menuButton}
                ref={menuButtonRef}
                aria-label={menuOpen ? 'Close' : 'Menu'}
                aria-controls="public-navigation"
                aria-expanded={menuOpen}
                onClick={() => { setAccountOpen(false); setMenuOpen(open => !open); }}
            >
                <span>{menuOpen ? 'Close' : 'Menu'}</span>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path d={menuOpen ? 'M6 6l12 12M18 6L6 18' : 'M4 6h16M4 12h16M4 18h16'}
                        stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
                </svg>
            </button>

            <div className={styles.navigation} id="public-navigation" data-open={menuOpen}>
                <ul>
                    <li>
                        <Link to="/" {...magneticProps} onClick={goHome}>
                            <span>Home</span>
                        </Link>
                    </li>
                    <li>
                        <a href={sectionBase + '#about'} {...magneticProps} onClick={closeMenu}>
                            <span>About</span>
                        </a>
                    </li>
                    <li>
                        <Link to="/dashboard" {...magneticProps} onClick={closeMenu}>
                            <span>Dashboard</span>
                        </Link>
                    </li>
                    <li>
                        <a href={sectionBase + '#how-it-works'} {...magneticProps} onClick={closeMenu}>
                            <span>How it works</span>
                        </a>
                    </li>
                </ul>

                {!user && <div className={styles.authLinks}>
                    <Link {...magneticProps} to="/login" onClick={closeMenu}>
                        <span>Sign In</span>
                    </Link>
                    <Link id={styles.registerButton} onPointerEnter={createRippleEffect} to="/register" onClick={closeMenu}>
                        <span className={styles.ripple} aria-hidden="true" />
                        <span>Get Started</span>
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                            <path
                                d="M7 17 17 7M7 7h10v10"
                                stroke="currentColor"
                                strokeWidth="1.7"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                            />
                        </svg>
                    </Link>
                </div>}
            </div>
            {user && <div className={styles.account} ref={accountRef}>
                <button type="button" ref={accountButtonRef} className={styles.accountButton} title={user.name}
                    aria-expanded={accountOpen} aria-controls="landing-account"
                    onClick={() => { setMenuOpen(false); setAccountOpen(open => !open); }}>
                    <ProfileAvatar avatar={user.avatar} name={user.name} className={styles.accountAvatar} />
                    <span className={styles.accountName}>{user.name}</span>
                    <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                        <path d="m7 10 5 5 5-5" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                </button>
                <div className={styles.accountPanel} id="landing-account" hidden={!accountOpen}>
                    <Link to="/dashboard/profile" onClick={closeMenu}>Your profile</Link>
                    <button type="button" onClick={handleSignOut} disabled={leaving}>{leaving ? 'Signing out…' : 'Sign out'}</button>
                    {signOutError && <p role="alert">{signOutError}</p>}
                </div>
            </div>}
        </nav>
    );
}
