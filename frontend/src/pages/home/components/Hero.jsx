import HeroVisual from './HeroVisual';
import { LandingIcon } from './LandingArt';
import LandingCta from './LandingCta';
import styles from './Hero.module.css';

export default function Hero() {
    return (
        <section id="hero" className={styles.hero} aria-labelledby="hero-title">
            <div className={styles.inner}>
                <div className={styles.copy}>
                    <h1 id="hero-title">Make good work<br className={styles.desktopBreak} /> happen <span>together.</span></h1>
                    <p>Give your team a room for the whole project. Share ideas, review videos, and keep deadlines in view.</p>
                    <div className={styles.actions}>
                        <LandingCta to="/register">Get started</LandingCta>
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
