import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import { api } from '../../api';
import styles from './UniversityConnect.module.css';

const countryNames = {
    PK: 'Pakistan', US: 'United States', GB: 'United Kingdom', CA: 'Canada', AU: 'Australia',
    NZ: 'New Zealand', SG: 'Singapore', HK: 'Hong Kong', SE: 'Sweden', NO: 'Norway',
    NL: 'Netherlands', FI: 'Finland', CH: 'Switzerland', ZZ: 'Other countries',
};
const platformNames = { moellim: 'Moellim · Moodle', moodle: 'Moodle', canvas: 'Canvas', sakai: 'Sakai', other: 'Campus portal' };
const methodNames = { credentials: 'University sign-in', calendar: 'Calendar link', token: 'Existing API token' };
const normalize = value => value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export default function UniversityConnect({ configured, busy, onConnect }) {
    const [directory, setDirectory] = useState(null);
    const [error, setError] = useState('');
    const [attempt, setAttempt] = useState(0);
    const [query, setQuery] = useState('');
    const [country, setCountry] = useState('');
    const [platform, setPlatform] = useState('');
    const [methodFilter, setMethodFilter] = useState('');
    const [limit, setLimit] = useState(20);
    const [selectedId, setSelectedId] = useState('riphah');
    const [method, setMethod] = useState('credentials');
    const formPanel = useRef(null);
    const [timezone] = useState(() => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC');

    useEffect(() => {
        const controller = new AbortController();
        api('/moellim/directory', { signal: controller.signal, cache: 'default' }).then(data => {
            setDirectory(data.universities);
            setError('');
        }).catch(err => { if (!controller.signal.aborted) setError(err.message || 'Could not load the university directory.'); });
        return () => controller.abort();
    }, [attempt]);

    const index = useMemo(() => (directory || []).map(item => ({ ...item,
        search: normalize([item.name, item.id, item.siteUrl, countryNames[item.country], platformNames[item.platform]].join(' ')),
    })).sort((a, b) => Number(b.id === 'riphah') - Number(a.id === 'riphah')
        || Number(b.country === 'PK') - Number(a.country === 'PK')
        || Number(Boolean(b.methods.length)) - Number(Boolean(a.methods.length)) || a.name.localeCompare(b.name)), [directory]);
    const countries = useMemo(() => [...new Set(index.map(item => item.country))]
        .sort((a, b) => countryNames[a].localeCompare(countryNames[b])), [index]);
    const results = useMemo(() => {
        const words = normalize(query.trim()).split(/\s+/).filter(Boolean);
        return index.filter(item => (!country || item.country === country) && (!platform || item.platform === platform)
            && (!methodFilter || (methodFilter === 'unverified' ? !item.methods.length : item.methods.includes(methodFilter)))
            && words.every(word => item.search.includes(word)));
    }, [index, query, country, platform, methodFilter]);
    const selected = index.find(item => item.id === selectedId);

    function choose(item) {
        setSelectedId(item.id);
        setMethod(item.methods.includes('credentials') ? 'credentials' : item.methods[0] || '');
        if (window.matchMedia('(max-width: 760px)').matches) {
            window.requestAnimationFrame(() => {
                formPanel.current?.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
                formPanel.current?.querySelector('h2')?.focus({ preventScroll: true });
            });
        }
    }

    async function submit(event) {
        event.preventDefault();
        if (busy || !selected) return;
        const form = event.currentTarget;
        const values = Object.fromEntries(new FormData(form));
        const body = { institutionId: selected.id, method };
        if (method === 'calendar') Object.assign(body, { calendarUrl: values.calendarUrl, timezone: values.timezone });
        if (method === 'credentials') Object.assign(body, { username: String(values.username || '').trim(), password: values.password });
        if (method === 'token') body.token = values.token;
        try {
            if (await onConnect(body)) form.reset();
        } finally {
            const password = form.elements.namedItem('password');
            if (password) password.value = '';
        }
    }

    return <div className={styles.layout}>
        <section className={styles.directory} aria-labelledby="university-directory-title">
            <header className={styles.directoryHeading}>
                <h2 id="university-directory-title">Find your university</h2>
                <p>Choose your campus to see the connection options it permits.</p>
            </header>
            <label className={styles.searchLabel}>Search universities
                <input type="search" placeholder="Name, abbreviation or country…" value={query}
                    onChange={event => { setQuery(event.target.value); setLimit(20); }} aria-controls="university-results" />
            </label>
            <div className={styles.filters}>
                <label>Country<select aria-label="Country" value={country} onChange={event => { setCountry(event.target.value); setLimit(20); }}>
                    <option value="">All countries</option>{countries.map(code => <option key={code} value={code}>{countryNames[code]}</option>)}
                </select></label>
                <label>Platform<select aria-label="Platform" value={platform} onChange={event => { setPlatform(event.target.value); setLimit(20); }}>
                    <option value="">All platforms</option>{Object.entries(platformNames).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
                </select></label>
                <label>Connection<select aria-label="Connection type" value={methodFilter} onChange={event => { setMethodFilter(event.target.value); setLimit(20); }}>
                    <option value="">All options</option><option value="credentials">University sign-in</option><option value="calendar">Calendar link</option><option value="unverified">Not yet verified</option>
                </select></label>
            </div>
            {error ? <div role="alert" className={styles.notice}><p>{error}</p><button type="button" onClick={() => setAttempt(value => value + 1)}>Try again</button></div>
                : !directory ? <p className={styles.resultCount} role="status">Loading university directory…</p> : <>
                    <p className={styles.resultCount} role="status">{results.length} {results.length === 1 ? 'university' : 'universities'} found</p>
                    <ul id="university-results" className={styles.results} aria-label="Universities">
                        {results.slice(0, limit).map(item => <li key={item.id}>
                            <button type="button" disabled={busy} className={styles.result} aria-pressed={item.id === selectedId} onClick={() => choose(item)}>
                                <span className={styles.monogram} aria-hidden="true">{item.id === 'other-canvas' ? '+' : item.name.split(' ').filter(word => !['of', 'the'].includes(word)).slice(0, 2).map(word => word[0]).join('')}</span>
                                <span className={styles.resultCopy}><strong>{item.name}</strong><small>{countryNames[item.country]} · {platformNames[item.platform]}</small>
                                    <span>{item.methods.length ? item.methods.includes('credentials') ? 'Sign-in or calendar link' : 'Calendar link' : 'Connection not verified'}</span></span>
                                <span className={styles.chevron} aria-hidden="true">→</span>
                            </button>
                        </li>)}
                    </ul>
                    {!results.length && <p className={styles.noResults}>No universities match these filters. Try an abbreviation or another country. For hosted Canvas, search “Other Canvas university”.</p>}
                    {results.length > limit && <button className={styles.more} type="button" onClick={() => setLimit(value => value + 20)}>Show more universities</button>}
                </>}
        </section>
        <section className={styles.connection} ref={formPanel} aria-labelledby="university-connect-title">
            {selected && <>
                <header className={styles.connectionHeading}>
                    <p>{countryNames[selected.country]} · {platformNames[selected.platform]}</p>
                    <h2 id="university-connect-title" tabIndex={-1}>{selected.name}</h2>
                    <a href={selected.siteUrl} target="_blank" rel="noopener noreferrer">Open university portal <span aria-hidden="true">↗</span></a>
                </header>
                <p className={styles.compatibility}>{selected.note}</p>
                {!selected.methods.length ? <div className={styles.notice}>
                    <h3>Use Compose while access is verified</h3><p>You can add university deadlines yourself and share them with your room.</p>
                    <Link to="/dashboard/deadlines">Open Deadlines →</Link>
                </div> : <>
                    {selected.methods.length > 1 && <div className={styles.methods} role="group" aria-label="Connection method">
                        {selected.methods.map(value => <button disabled={busy} key={value} type="button" aria-pressed={method === value} onClick={() => setMethod(value)}>{methodNames[value]}</button>)}
                    </div>}
                    <form className={styles.form} key={`${selected.id}-${method}`} onSubmit={submit}>
                        {method === 'calendar' ? <>
                            <h3>Connect your private calendar</h3>
                            <ol className={styles.instructions}>
                                <li>Sign in on your university’s own portal.</li>
                                {selected.platform === 'canvas' ? <li>Open Calendar, then Calendar Feed. Copy the subscription URL.</li>
                                    : selected.platform === 'sakai' ? <li>Open Home, then Calendar. Choose Publish (private), then Generate and copy the URL.</li>
                                        : <li>Open Calendar, then Export calendar. Choose your course events and date range, then Get calendar URL.</li>}
                                <li>Paste that URL below. Compose will check the feed before saving it.</li>
                            </ol>
                            <label>Private calendar URL<input name="calendarUrl" type="text" inputMode="url" required maxLength={2000} autoComplete="off" autoCapitalize="none" spellCheck={false}
                                placeholder={selected.platform === 'canvas' ? 'https://…/feeds/calendars/user_….ics' : 'Paste your calendar subscription link'} disabled={busy} /></label>
                            <label>Calendar timezone<input name="timezone" required maxLength={80} defaultValue={timezone} disabled={busy} autoComplete="off" />
                                <small>Used for all-day dates and times without a timezone.</small></label>
                            <p className={styles.safeNote}>Calendar links sync dates. Mark completed work in Compose yourself. Keep this private URL secret. Compose encrypts it and reads the events it permits.</p>
                        </> : method === 'credentials' ? <>
                            <h3>Use your university sign-in</h3>
                            <label>{selected.id === 'riphah' ? 'SAP ID / Moodle username' : 'Moodle username'}<input name="username" required maxLength={254} autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} disabled={busy} /></label>
                            <label>Moodle password<input name="password" type="password" required maxLength={1024} autoComplete="current-password" disabled={busy} /></label>
                            <p className={styles.safeNote}>Your password is used once to request university access and is never saved. Connection tokens and sessions are encrypted. Confirmed Moodle assignment submissions can be marked done automatically when your campus exposes their status.</p>
                            <p className={styles.safeNote}>If your campus requires browser SSO, MFA or CAPTCHA, choose Calendar link.</p>
                        </> : <>
                            <h3>Use an existing access token</h3>
                            <label>Moodle access token<input name="token" type="password" required maxLength={256} autoComplete="off" disabled={busy} /></label>
                            <p className={styles.safeNote}>Use an authorized token you already have. University sign-in and calendar links are available above.</p>
                        </>}
                        <button className={styles.connectButton} type="submit" disabled={busy || !configured}>{busy ? 'Checking connection…' : method === 'calendar' ? 'Connect calendar' : 'Connect university'}</button>
                        {!configured && <p className={styles.notice}>University connections need server encryption configuration before you can connect.</p>}
                    </form>
                </>}
                <details className={styles.evidence}><summary>Access and compatibility</summary>
                    <p>{selected.verification === 'administrator-configured' ? 'Added by your Compose administrator.' : `Reviewed ${selected.checkedAt}. Campus guidance confirms the platform or export route.`} Your personal access is checked when you connect and can vary by campus or account.</p>
                    <p>Only use data you are permitted to export under your university’s policies.</p>
                    {selected.sources.map((url, position) => <a key={url} href={url} target="_blank" rel="noopener noreferrer">{position === 0 ? 'University guidance' : 'Additional guidance'} ↗</a>)}
                </details>
            </>}
        </section>
    </div>;
}
