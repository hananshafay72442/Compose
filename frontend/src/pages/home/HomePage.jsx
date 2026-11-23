import Navbar from '../../layouts/public/Navbar';
import Footer from '../../layouts/public/Footer';
import ThemeToggle from '../../components/ThemeToggle';
import Hero from './components/Hero';
import FeatureRail from './components/FeatureRail';
import { GettingStarted, RoomPreview } from './components/LandingDetails';
import styles from './HomePage.module.css';

export default function HomePage() {
    return (
        <div className={styles.page}>
            <a className={styles.skipLink} href="#main">Skip to content</a>
            <Navbar className={styles.navbar} />
            <main id="main" className={styles.main} tabIndex={-1}>
                <Hero />
                <FeatureRail />
                <RoomPreview />
                <GettingStarted />
            </main>
            <Footer />
            <ThemeToggle />
        </div>
    );
}
