import { useEffect } from 'react';
import { useLocation } from 'react-router';
import { policies } from './policies';
import TrustLayout from './TrustLayout';
import { PreferenceControls } from '../../features/privacy/PrivacyNotice';
import styles from './Trust.module.css';

export default function PolicyPage() {
    const { pathname } = useLocation();
    const slug = pathname.replace(/^\/+|\/+$/g, '').toLowerCase();
    const key = ({'privacy-policy': 'privacy', 'terms-of-service': 'terms'})[slug] || slug;
    const policy = policies[key];
    useEffect(() => {
        const previous = document.title;
        document.title = `${policy.title} · Compose`;
        window.scrollTo(0, 0);
        return () => { document.title = previous; };
    }, [policy]);
    return <TrustLayout title={policy.title} intro={policy.intro}>
        <div className={styles.content}><nav className={styles.contents} aria-label="On this page">{policy.sections.map(([heading], i) => <a key={heading} href={'#section-' + i}>{heading}</a>)}</nav>
            <article className={styles.article}><p className={styles.meta}>Effective 1 December 2026 · Version 1</p>
                {policy.sections.map(([heading, ...paragraphs], i) => <section id={'section-' + i} key={heading}><h2>{heading}</h2>{paragraphs.map(p => <p key={p}>{p}</p>)}</section>)}
                {key === 'cookies' && <section aria-label="Analytics preferences"><PreferenceControls/></section>}
            </article>
        </div>
    </TrustLayout>;
}
