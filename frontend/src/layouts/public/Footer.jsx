import { Link } from 'react-router';
import wordmark from '../../brand/logo/compose-signature.svg';
import LandingCta from '../../pages/home/components/LandingCta';
import styles from './Footer.module.css';

function FooterLink({ href, to, children }) {
    const label = <span>{children}</span>;
    return to
        ? <Link className={styles.textLink} to={to}>{label}</Link>
        : <a className={styles.textLink} href={href}>{label}</a>;
}

export default function Footer({ signedIn }) {
    return <footer className={styles.footer}>
        <div className={styles.inner}>
            <div className={styles.directory}>
                <div className={styles.invitation}>
                    <h2>Pull up a chair.</h2>
                    <LandingCta className={styles.action} to={signedIn ? '/dashboard' : '/register'}>
                        {signedIn ? 'Open dashboard' : 'Join Compose'}
                    </LandingCta>
                </div>
                <nav aria-label="Explore Compose">
                    <h3>Explore</h3>
                    <FooterLink href="#about">About Compose</FooterLink>
                    <FooterLink href="#room-preview">Room preview</FooterLink>
                    <FooterLink href="#projects">Project teams</FooterLink>
                    <FooterLink href="#students">Study groups</FooterLink>
                    <FooterLink href="#how-it-works">How it works</FooterLink>
                </nav>
                <nav aria-label="Account">
                    <h3>Workspace</h3>
                    {signedIn ? <FooterLink to="/dashboard/profile">Profile</FooterLink> : <>
                        <FooterLink to="/login">Sign in</FooterLink>
                        <FooterLink to="/register">Create an account</FooterLink>
                    </>}
                    <FooterLink to="/dashboard">Dashboard</FooterLink>
                    <FooterLink to="/feedback">Give feedback</FooterLink>
                    <FooterLink href="mailto:trilogicode@gmail.com">Contact Compose Team</FooterLink>
                    <FooterLink to="/privacy-policy">Privacy</FooterLink>
                    <FooterLink to="/terms-of-service">Terms</FooterLink>
                    <FooterLink to="/cookies">Cookies & choices</FooterLink>
                    <FooterLink to="/accessibility">Accessibility</FooterLink>
                </nav>
            </div>
            <div className={styles.colophon}>
                <span>© {new Date().getFullYear()} Compose</span>
                <span className={styles.creatorCredit}>Created by <strong>Hanan Shafay</strong> & <strong>Mohid Ahmed</strong></span>
                <a className={styles.textLink} href="#hero">
                    <span>Back to top</span>
                    <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5"
                        strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M8 13V3m-4 4 4-4 4 4" /></svg>
                </a>
            </div>
            <img className={styles.signature} src={wordmark} alt="Compose" width="535" height="120" />
        </div>
    </footer>;
}
