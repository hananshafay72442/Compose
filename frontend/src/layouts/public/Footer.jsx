import { Link } from 'react-router';
import wordmark from '../../brand/logo/compose-signature.svg';
import styles from './Footer.module.css';

export default function Footer({ signedIn }) {
    return <footer className={styles.footer}>
        <div className={styles.inner}>
            <div className={styles.directory}>
                <div className={styles.invitation}>
                    <h2>Pull up a chair.</h2>
                    <Link className={styles.action} to={signedIn ? '/dashboard' : '/register'}>
                        {signedIn ? 'Open dashboard' : 'Join Compose'}
                    </Link>
                </div>
                <nav aria-label="Explore Compose">
                    <h3>Explore</h3>
                    <a href="#about">About Compose</a><a href="#room-preview">Room preview</a>
                    <a href="#projects">Project teams</a><a href="#students">Study groups</a><a href="#how-it-works">How it works</a>
                </nav>
                <nav aria-label="Account">
                    <h3>Workspace</h3>
                    {signedIn ? <Link to="/dashboard/profile">Profile</Link> : <><Link to="/login">Sign in</Link><Link to="/register">Create an account</Link></>}
                    <Link to="/dashboard">Dashboard</Link>
                </nav>
            </div>
            <div className={styles.colophon}>
                <span>© {new Date().getFullYear()} Compose</span><a href="#hero">Back to top</a>
            </div>
            <img className={styles.signature} src={wordmark} alt="Compose" width="535" height="120" />
        </div>
    </footer>;
}
