import HeroVisual from './HeroVisual';
import { LandingIcon } from './LandingArt';
import LandingCta from './LandingCta';
import styles from './Hero.module.css';

export default function Hero({ signedIn }) {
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
                        <a className={styles.secondary} href="#about">
                            Explore Compose <LandingIcon name="down" />
                        </a>
                    </div>
                </div>
                <HeroVisual />
            </div>
        </section>
    );
}
