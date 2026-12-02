import { useEffect, useState } from 'react';
import { Link, useLoaderData } from 'react-router';
import { api } from '../../api';
import TrustLayout from './TrustLayout';
import styles from './Trust.module.css';

export default function FeedbackPage() {
    const user = useLoaderData();
    const [kind, setKind] = useState('suggestion');
    const [title, setTitle] = useState('');
    const [details, setDetails] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [sent, setSent] = useState(null);
    useEffect(() => { const old = document.title; document.title = 'Feedback · Compose'; return () => { document.title = old; }; }, []);
    async function submit(event) {
        event.preventDefault(); if (busy) return;
        setBusy(true); setError(''); setSent(null);
        try { const ticket = await api('/support', { method: 'POST', body: { kind, title: title.trim(), details: details.trim() } }); setSent(ticket.id); setTitle(''); setDetails(''); }
        catch (err) { setError(err.message); }
        finally { setBusy(false); }
    }
    return <TrustLayout feedback title="A little feedback. A better Compose." intro="An idea, a rough edge, or something we should know. Our idea-collecting otter is listening.">
        <div className={styles.content}><aside><h2>Every detail helps.</h2><p className={styles.status}>Tell us what you were trying to do and what would make it better. Reports are saved privately and are not published as testimonials.</p><p>Contact Compose Team at <a href="mailto:trilogicode@gmail.com">trilogicode@gmail.com</a>, including if you cannot sign in. Never email passwords or access tokens.</p><p><Link to="/privacy">How we handle your information</Link></p><p><Link to="/dashboard/support">Need an answer? Visit support</Link></p></aside>
            <div className={styles.article}>{user ? <form className={styles.form} onSubmit={submit} aria-busy={busy}>
                <label>What’s on your mind?<select value={kind} onChange={e => setKind(e.target.value)} disabled={busy}><option value="suggestion">An idea or improvement</option><option value="problem">Something isn’t working</option><option value="access">Accessibility</option><option value="privacy">Privacy request</option><option value="security">Security concern</option></select></label>
                <label>A short summary<input required maxLength={120} value={title} onChange={e => setTitle(e.target.value)} disabled={busy} placeholder="What could we improve?"/></label>
                <label>Tell us more<textarea required rows={7} maxLength={2000} value={details} onChange={e => setDetails(e.target.value)} disabled={busy} placeholder="Include useful steps or an example, without private information."/></label>
                <p>Compose emails your report to the support team with your account email so they can reply. Leave out passwords, tokens and other people’s private information. For security concerns, describe the affected feature without uploading secrets or exploit data.</p>
                <button disabled={busy || !title.trim() || !details.trim()}>{busy ? 'Sending…' : 'Send feedback →'}</button>
                {error && <p role="alert">{error}</p>}{sent && <p className={styles.status} role="status">Thank you. Feedback #{sent} has been saved. <Link to="/dashboard/support">Check its status in Support</Link>. We do not currently promise a response time.</p>}
            </form> : <div className={styles.form}><h2>Share feedback with your account</h2><p>Sign in so we can keep your report private and let you check its status. This form currently requires an account.</p><Link to="/login?next=%2Ffeedback">Sign in to send feedback →</Link><Link to="/register">Create an account</Link></div>}</div>
        </div>
    </TrustLayout>;
}
