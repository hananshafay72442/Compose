import ComposeAvatar from '../../brand/avatar/ComposeAvatar';
import styles from './AuthPage.module.css';

export default function AuthCompanion({ showPassword }) {
    return (
        <aside className={styles.companion} data-password-visible={showPassword} aria-hidden="true">
            <div className={styles.avatarStage}>
                <ComposeAvatar size="var(--companion-size)" showPassword={showPassword} companionMotion showShadow={false} label="" />
            </div>
        </aside>
    );
}
