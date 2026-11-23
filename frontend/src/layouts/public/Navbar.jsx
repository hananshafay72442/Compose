import { Link } from 'react-router';
import { useRef, useState } from 'react';
import ComposeLogo from '../../brand/logo/react/ComposeLogo.jsx'
import styles from './Navbar.module.css'

export default function Navbar({ className = '' }) {
    const navRef = useRef(null);
    const menuButtonRef = useRef(null);
    const [menuOpen, setMenuOpen] = useState(false);
    const magneticProps = {
        className: styles.magneticLink,
        onPointerMove: handleTextMove,
        onPointerLeave: resetTextPosition,
    };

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
    }

    function handleKeyDown(event) {
        if (event.key === 'Escape' && menuOpen && menuButtonRef.current?.getClientRects().length) {
            closeMenu();
            menuButtonRef.current.focus();
        }
    }

    return (
        <nav className={`${styles.navbar} ${className}`} aria-label="Main navigation" ref={navRef}
            onPointerEnter={handlePointerMove} onPointerMove={handlePointerMove} onKeyDown={handleKeyDown}>
            <Link className={styles.logo} to="/" aria-label="Compose home" onClick={closeMenu}>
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
                aria-controls="public-navigation"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen(open => !open)}
            >
                {menuOpen ? 'Close' : 'Menu'}
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path d={menuOpen ? 'M6 6l12 12M18 6L6 18' : 'M4 6h16M4 12h16M4 18h16'}
                        stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
                </svg>
            </button>

            <div className={styles.navigation} id="public-navigation" data-open={menuOpen}>
                <ul>
                    <li>
                        <Link to="/" {...magneticProps} onClick={closeMenu}>
                            <span>Home</span>
                        </Link>
                    </li>
                    <li>
                        <a href="#about" {...magneticProps} onClick={closeMenu}>
                            <span>About</span>
                        </a>
                    </li>
                    <li>
                        <Link to="/dashboard" {...magneticProps} onClick={closeMenu}>
                            <span>Dashboard</span>
                        </Link>
                    </li>
                    <li>
                        <a href="#how-it-works" {...magneticProps} onClick={closeMenu}>
                            <span>How it works</span>
                        </a>
                    </li>
                </ul>

                <div className={styles.authLinks}>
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
                </div>
            </div>
        </nav>
    );
}
