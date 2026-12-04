import { Link, NavLink } from 'react-router';
import TrustAnimal from './TrustAnimal';
import styles from './Trust.module.css';

export default function TrustLayout({ title, intro, feedback, children }) {
    return <div className={styles.page}>
        <a href="#trust-main" className={styles.skip}>Skip to content</a>
        <header className={styles.top}><Link to="/">Compose</Link><Link to="/dashboard">Your workspace →</Link></header>
        <div className={styles.hero}><div><p className={styles.eyebrow}>{feedback ? 'Made better together' : 'Compose · Trust & choices'}</p><h1>{title}</h1><p>{intro}</p></div><TrustAnimal feedback={feedback}/></div>
        <nav className={styles.tabs} aria-label="Information and feedback">{[['privacy-policy','Privacy'],['terms-of-service','Terms'],['cookies','Cookies & choices'],['accessibility','Accessibility'],['feedback','Feedback']].map(([path, label]) => <NavLink key={path} to={'/' + path}>{label}</NavLink>)}</nav>
        <main id="trust-main" tabIndex={-1}>{children}</main>
        <footer className={styles.bottom}>Operated by Compose Team · <a href="mailto:trilogicode@gmail.com">trilogicode@gmail.com</a> · <Link to="/feedback">Feedback</Link></footer>
    </div>;
}
