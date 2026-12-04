import { useEffect, useId, useState } from 'react';
import { Link, useLoaderData } from 'react-router';
import { api } from '../../api';
import ComposeLogo from '../../brand/logo/react/ComposeLogo';
import TrustAnimal from './TrustAnimal';
import styles from './Feedback.module.css';

function Arrow() {
    return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6"/></svg>;
}

export default function FeedbackPage() {
    const user = useLoaderData();
    const id = useId();
    const [title, setTitle] = useState('');
    const [details, setDetails] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [sent, setSent] = useState(null);
    useEffect(() => { const old = document.title; document.title = 'Feedback · Compose'; return () => { document.title = old; }; }, []);
    async function submit(event) {
        event.preventDefault();
        if (busy || !details.trim()) return;
        setBusy(true); setError(''); setSent(null);
        try {
            const ticket = await api('/support', { method: 'POST', body: { kind: 'feedback', title: title.trim(), details: details.trim() } });
            setSent(ticket.id); setTitle(''); setDetails('');
        } catch (err) { setError(err.message); }
        finally { setBusy(false); }
    }
    return <div className={styles.page}>
        <a className={styles.skip} href="#feedback-main">Skip to feedback</a>
        <header className={styles.header}>
            <Link to="/" aria-label="Compose home"><ComposeLogo width={148}/></Link>
            <nav aria-label="Feedback navigation"><Link to="/dashboard/support">Help</Link><Link to="/dashboard" className={styles.workspace}>Your workspace<Arrow/></Link></nav>
        </header>
        <main id="feedback-main" className={styles.main} tabIndex={-1}>
            <section className={styles.intro} aria-labelledby="feedback-heading">
                <div><h1 id="feedback-heading">Help shape Compose.</h1><p>Tell us what’s working for you and what we could do better.</p></div>
                <div className={styles.art}><TrustAnimal feedback/></div>
                <p className={styles.contact}>Need a hand? <Link to="/dashboard/support">Visit Support<Arrow/></Link></p>
            </section>
            <section className={styles.card} aria-labelledby="review-heading">
                <header className={styles.cardHeader}><h2 id="review-heading">{user ? 'Leave feedback' : 'Share your feedback'}</h2><p>{user ? 'An idea, a rough edge, or your experience so far.' : 'Sign in to send a review and follow its status.'}</p></header>
                {user ? <form className={styles.form} onSubmit={submit} aria-busy={busy}>
                    {sent && <div className={styles.success} role="status"><strong>Thanks for your feedback.</strong><p>Submission #{sent} is saved. <Link to="/dashboard/support">View its status</Link></p></div>}
                    <div className={styles.field}>
                        <label htmlFor={`${id}-title`}>Title <span>(optional)</span></label>
                        <input id={`${id}-title`} maxLength={120} value={title} onChange={event => setTitle(event.target.value)} disabled={busy} placeholder="A short title for your review"/>
                    </div>
                    <div className={styles.field}>
                        <label htmlFor={`${id}-review`}>Review</label>
                        <textarea id={`${id}-review`} required rows={7} maxLength={2000} value={details} onChange={event => setDetails(event.target.value)} disabled={busy} placeholder="What has your experience with Compose been like?" aria-describedby={`${id}-hint ${id}-count`}/>
                        <div className={styles.fieldFooter}><p id={`${id}-hint`}>Leave out passwords and private information.</p><span id={`${id}-count`}>{details.length.toLocaleString()} / 2,000</span></div>
                    </div>
                    {error && <p className={styles.error} role="alert">{error}</p>}
                    <div className={styles.submitRow}><p>Sent privately to Compose Team.<br/>We use your account email to reply. <Link to="/privacy-policy">Privacy</Link></p>
                        <button type="submit" className={styles.primary} disabled={busy || !details.trim()}>{busy ? <><span className={styles.spinner} aria-hidden="true"/>Sending…</> : <>Send feedback<Arrow/></>}</button>
                    </div>
                </form> : <div className={styles.signIn}>
                    <Link className={styles.primary} to="/login?next=%2Ffeedback">Sign in to leave feedback<Arrow/></Link>
                    <p>New to Compose? <Link to="/register">Create an account</Link></p>
                </div>}
            </section>
        </main>
        <footer className={styles.footer}><span>Compose Team · <a href="mailto:trilogicode@gmail.com">trilogicode@gmail.com</a></span><nav aria-label="Policies"><Link to="/privacy-policy">Privacy</Link><Link to="/terms-of-service">Terms</Link><Link to="/cookies">Cookies</Link><Link to="/accessibility">Accessibility</Link></nav></footer>
    </div>;
}
