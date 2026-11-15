import { Link } from 'react-router';
import { useRef } from 'react';
import ComposeLogo from '../../brand/logo/react/ComposeLogo.jsx'
import styles from './Navbar.module.css'

export default function Navbar() {
    const navRef = useRef(null);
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

    return (
        <nav className={styles.navbar} ref={navRef} onPointerEnter={handlePointerMove} onPointerMove={handlePointerMove}>
            <Link to="/" aria-label="Compose home">
                <ComposeLogo
                palette="violet"
                motion="fold"
                width={140}
                label=""
                />
            </Link>

            <ul>
                <li>
                    <Link to="/" {...magneticProps}>
                        <span>Home</span>
                    </Link>
                </li>
                <li>
                    <Link to="/about" {...magneticProps}>
                        <span>About</span>
                    </Link>
                </li>
                <li>
                    <Link to="/dashboard" {...magneticProps}>
                        <span>Dashboard</span>
                    </Link>
                </li>
                <li>
                    <Link to="/how-it-works" {...magneticProps}>
                        <span>How it works</span>
                    </Link>
                </li>
            </ul>

            <div className={styles.authLinks}>
                <Link id={styles.signInButton}  {...magneticProps} to="/login">
                    <span>Sign In</span>
                </Link>
                <Link id={styles.registerButton} onPointerEnter={createRippleEffect} to="/register">
                    <div className={styles.ripple}></div>
                    <span>Get Started</span>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden >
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
        </nav>
    );
}