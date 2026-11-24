import { Link } from 'react-router';
import ComposeLogo from '../../brand/logo/react/ComposeLogo';
import styles from './Footer.module.css';

export default function Footer({ signedIn }) {
    return (
        <footer className={styles.footer}>
            <div className={styles.inner}>
                <div className={styles.brand}>
                    <a href="#hero" aria-label="Compose, back to top"><ComposeLogo palette="theme" width={139} label="" /></a>
                    <p>© {new Date().getFullYear()} Compose</p>
                </div>
                <nav aria-label="Explore Compose" className={styles.links}>
                    <h2>Explore</h2>
                    <ul>
                        <li><a href="#about">About Compose</a></li>
                        <li><a href="#room-preview">Room preview</a></li>
                        <li><a href="#projects">For project teams</a></li>
                        <li><a href="#students">For students</a></li>
                        <li><a href="#how-it-works">How it works</a></li>
                    </ul>
                </nav>
                <nav aria-label="Account" className={styles.links}>
                    <h2>Account</h2>
                    <ul>
                        {signedIn ? <li><Link to="/dashboard/profile">Profile</Link></li> : <>
                            <li><Link to="/login">Sign in</Link></li>
                            <li><Link to="/register">Create an account</Link></li>
                        </>}
                        <li><Link to="/dashboard">Dashboard</Link></li>
                    </ul>
                </nav>
            </div>
        </footer>
    );
}
