import ComposeAvatar from '../../brand/avatar/ComposeAvatar';
import styles from './AuthPage.module.css';

export default function AuthCompanion({ showPassword }) {
    return (
        <aside className={styles.companion} aria-label="Your Compose companion">
            <div className={styles.companionIntro}>
                <p className={styles.eyebrow}>BETTER IN GOOD COMPANY</p>
                <h2>A place for your<br />next great idea.</h2>
                <p>Bring your notes, plans, and people together.</p>
            </div>

            <div className={styles.avatarStage}>
                <ComposeAvatar size={214} showPassword={showPassword} label="" />
            </div>

            <p className={styles.companionStatus}>
                <span className={styles.statusDot} aria-hidden="true" />
                {showPassword ? 'Looking your way.' : 'Eyes closed. Carry on.'}
            </p>
        </aside>
    );
}
