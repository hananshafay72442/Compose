import HeroVisual from './HeroVisual';
import { LandingIcon } from './LandingArt';
import LandingCta from './LandingCta';
import styles from './Hero.module.css';

export default function Hero({ signedIn }) {
    function moveExplore(event) {
        if (event.pointerType !== 'mouse' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        const link = event.currentTarget;
        const bounds = link.getBoundingClientRect();
        link.style.setProperty('--explore-x', `${(event.clientX - bounds.left - bounds.width / 2) * .15}px`);
        link.style.setProperty('--explore-y', `${(event.clientY - bounds.top - bounds.height / 2) * .2}px`);
    }

    function resetExplore(event) {
        event.currentTarget.style.removeProperty('--explore-x');
        event.currentTarget.style.removeProperty('--explore-y');
    }

    return (
        <section id="hero" className={styles.hero} aria-labelledby="hero-title">
            <div className={styles.inner}>
                <div className={styles.copy}>
                    <h1 id="hero-title">
                        <span className={styles.openingLine}>Make good work</span>{' '}
                        <span className={styles.closingLine}>happen <span className={styles.accentWord}>together.</span></span>
                    </h1>
                    <p>Give your team a room for the whole project. Share ideas, review videos, and keep deadlines in view.</p>
                    <div className={styles.actions}>
                        <LandingCta className={styles.primary} to={signedIn ? '/dashboard' : '/register'}>
                            {signedIn ? 'Open dashboard' : 'Get started'}
                        </LandingCta>
                        <a className={styles.secondary} href="#about"
                            onPointerMove={moveExplore} onPointerLeave={resetExplore} onBlur={resetExplore}>
                            <span className={styles.exploreLabel}>Explore Compose <LandingIcon name="down" /></span>
                        </a>
                    </div>
                </div>
                <HeroVisual />
            </div>
        </section>
    );
}
