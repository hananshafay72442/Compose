import ThemeToggle from '../../components/ThemeToggle';
import PasswordSetupPrompt from '../../features/auth/PasswordSetupPrompt';
import { useLoaderData } from 'react-router';
import Navbar from '../../layouts/public/Navbar';
import Footer from '../../layouts/public/Footer';
import Hero from './components/Hero';
import FeatureRail from './components/FeatureRail';
import LandingCases from './components/LandingCases';
import { GettingStarted, RoomPreview } from './components/LandingDetails';
import styles from './HomePage.module.css';

export default function HomePage() {
    const user = useLoaderData();

    return (
        <div className={styles.page}>
            <a className={styles.skipLink} href="#main">Skip to content</a>
            <Navbar className={styles.navbar} user={user} />
            <main id="main" className={styles.main} tabIndex={-1}>
                <Hero signedIn={Boolean(user)} />
                <FeatureRail />
                <RoomPreview />
                <LandingCases />
                <GettingStarted signedIn={Boolean(user)} />
            </main>
            <Footer signedIn={Boolean(user)} />
            <ThemeToggle />
            <PasswordSetupPrompt user={user} />
        </div>
    );
}
