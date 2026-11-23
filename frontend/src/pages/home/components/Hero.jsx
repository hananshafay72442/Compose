import { Link } from 'react-router';
import HeroVisual from './HeroVisual';
import { LandingIcon } from './LandingArt';
import styles from './Hero.module.css';

export default function Hero() {
    return (
        <section id="hero" className={styles.hero} aria-labelledby="hero-title">
            <div className={styles.copy}>
                <h1 id="hero-title">Make good work<br className={styles.desktopBreak} /> happen <span>together.</span></h1>
                <p>Give your team a room for the whole project. Share ideas, review videos, and keep deadlines in view.</p>
                <div className={styles.actions}>
                    <Link className={styles.primary} to="/register">Get started</Link>
                    <a className={styles.secondary} href="#about">
                        Explore Compose <LandingIcon name="down" />
                    </a>
                </div>
            </div>
            <HeroVisual />
        </section>
    );
}
