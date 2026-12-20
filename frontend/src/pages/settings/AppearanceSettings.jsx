import { useState } from 'react';
import { changeAppearance } from '../../components/appearance';
import AccentSwatches from '../../components/AccentSwatches';
import Switch from '../../components/Switch';
import styles from '../../features/account/Account.module.css';
import appearanceStyles from './AppearanceSettings.module.css';

export default function AppearanceSettings() {
    const [theme,setTheme] = useState(() => document.documentElement.dataset.theme || 'light');
    const [wallpaper, setWallpaper] = useState(() => document.documentElement.dataset.wallpaper || 'doodles');
    return <section className={styles.card + ' ' + appearanceStyles.mobileAppearance}>
        <h2>Appearance</h2>
        <label className={styles.toggle}>
            <span><strong>Dark mode</strong><small>Switch between light and dark appearance.</small></span>
            <Switch aria-label="Dark mode" checked={theme === 'dark'} onChange={event => changeAppearance(event.currentTarget, 'theme', event.target.checked ? 'dark' : 'light', setTheme)} />
        </label>
        <div role="group" aria-label="Accent color" className={appearanceStyles.palette}>
            <strong>Accent color</strong>
            <div className={appearanceStyles.options}><AccentSwatches /></div>
        </div>
        <label className={styles.toggle}>
            <span><strong>Chat doodles</strong><small>Show a campus pattern behind messages.</small></span>
            <Switch aria-label="Chat doodles" checked={wallpaper === 'doodles'}
                onChange={event => changeAppearance(event.currentTarget, 'wallpaper', event.target.checked ? 'doodles' : 'plain', setWallpaper)} />
        </label>
        <p className={styles.hint}>Appearance is saved on this device.</p>
    </section>;
}
