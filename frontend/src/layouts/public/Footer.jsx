import { useEffect, useRef } from 'react';
import { Link } from 'react-router';
import wordmark from '../../brand/logo/compose-signature.svg';
import LandingCta from '../../pages/home/components/LandingCta';
import styles from './Footer.module.css';

function useWordmarkBounce() {
    const footer = useRef(null);
    const signature = useRef(null);

    useEffect(() => {
        const mark = signature.current;
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
        let armed = true;
        let frame = 0;

        function checkBottom() {
            frame = 0;
            const page = document.scrollingElement;
            const remaining = page.scrollHeight - page.clientHeight - page.scrollTop;
            if (remaining > 48) armed = true;
            if (remaining > 2 || !armed || page.scrollHeight <= page.clientHeight || reduced.matches) return;
            armed = false;
            // Replay from the first frame, including after a quick return to the bottom.
            mark.getAnimations().forEach(animation => animation.cancel());
            mark.animate([
                { transform: 'scaleY(1)', offset: 0, easing: 'cubic-bezier(.45,0,.7,1)' },
                { transform: 'scaleY(.87)', offset: .17, easing: 'cubic-bezier(.16,.72,.22,1)' },
                { transform: 'scaleY(1.095)', offset: .46, easing: 'ease-in-out' },
                { transform: 'scaleY(.97)', offset: .69, easing: 'ease-in-out' },
                { transform: 'scaleY(1.014)', offset: .86, easing: 'ease-out' },
                { transform: 'scaleY(1)', offset: 1 },
            ], 860);
        }

        function schedule() {
            if (!frame && !reduced.matches) frame = requestAnimationFrame(checkBottom);
        }

        function stopListening() {
            window.removeEventListener('scroll', schedule);
            window.removeEventListener('resize', schedule);
            cancelAnimationFrame(frame);
            frame = 0;
        }

        function updateMotion() {
            stopListening();
            if (reduced.matches) {
                mark.getAnimations().forEach(animation => animation.cancel());
            } else if (nearFooter) {
                window.addEventListener('scroll', schedule, { passive: true });
                window.addEventListener('resize', schedule);
                schedule();
            }
        }

        let nearFooter = !('IntersectionObserver' in window);
        const observer = nearFooter ? null : new IntersectionObserver(([entry]) => {
            nearFooter = entry.isIntersecting;
            if (!nearFooter) armed = true;
            updateMotion();
        }, { rootMargin: '96px 0px' });
        observer?.observe(footer.current);
        reduced.addEventListener('change', updateMotion);
        updateMotion();

        return () => {
            observer?.disconnect();
            reduced.removeEventListener('change', updateMotion);
            stopListening();
            mark.getAnimations().forEach(animation => animation.cancel());
        };
    }, []);

    return { footer, signature };
}

function FooterLink({ href, to, children }) {
    const label = <span>{children}</span>;
    return to
        ? <Link className={styles.textLink} to={to}>{label}</Link>
        : <a className={styles.textLink} href={href}>{label}</a>;
}

export default function Footer({ signedIn }) {
    const { footer, signature } = useWordmarkBounce();
    return <footer ref={footer} className={styles.footer}>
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
                </nav>
            </div>
            <div className={styles.colophon}>
                <span>© {new Date().getFullYear()} Compose</span>
                <a className={styles.textLink} href="#hero">
                    <span>Back to top</span>
                    <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5"
                        strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M8 13V3m-4 4 4-4 4 4" /></svg>
                </a>
            </div>
            <img ref={signature} className={styles.signature} src={wordmark} alt="Compose" width="535" height="120" />
        </div>
    </footer>;
}
