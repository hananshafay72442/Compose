import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import { api } from '../../api';
import UniversityLogo from './UniversityLogo';
import { UniversityResultsLoading } from './UniversityLoading';
import UniversityLink from './UniversityLink';
import UniversitySecretField from './UniversitySecretField';
import UniversityConnectArt from './UniversityConnectArt';
import { countryNames, indexUniversities, searchUniversities } from './universitySearch';
import styles from './UniversityConnect.module.css';

const methodNames = { credentials: 'University sign-in', calendar: 'Calendar link', token: 'Existing API token' };

export default function UniversityConnect({ configured, busy, onConnect }) {
    const [directory, setDirectory] = useState(null);
    const [error, setError] = useState('');
    const [attempt, setAttempt] = useState(0);
    const [query, setQuery] = useState('');
    const [country, setCountry] = useState('');
    const [open, setOpen] = useState(false);
    const [limit, setLimit] = useState(8);
    const [active, setActive] = useState(-1);
    const [selectedId, setSelectedId] = useState('');
    const [method, setMethod] = useState('');
    const [visibleSecret, setVisibleSecret] = useState(false);
    const picker = useRef(null);
    const search = useRef(null);
    const formPanel = useRef(null);
    const [timezone, setTimezone] = useState(() => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC');

    // The directory is fetched on first use; typing and filtering stay in memory.
    useEffect(() => {
        if (!open || directory) return;
        const controller = new AbortController();
        api('/moellim/directory', { signal: controller.signal, cache: 'default' }).then(data => {
            setDirectory(data.universities); setError('');
        }).catch(err => { if (!controller.signal.aborted) setError(err.message || 'Could not load universities.'); });
        return () => controller.abort();
    }, [open, directory, attempt]);
    useEffect(() => {
        if (!open) return;
        const dismiss = event => { if (!picker.current?.contains(event.target)) setOpen(false); };
        document.addEventListener('pointerdown', dismiss);
        return () => document.removeEventListener('pointerdown', dismiss);
    }, [open]);

    const index = useMemo(() => indexUniversities(directory || []), [directory]);
    const countries = useMemo(() => [...new Set(index.map(item => item.country))]
        .sort((a, b) => countryNames[a].localeCompare(countryNames[b])), [index]);
    const results = useMemo(() => searchUniversities(index, query, country), [index, query, country]);
    const visible = results.slice(0, limit);
    const selected = index.find(item => item.id === selectedId);

    function choose(item) {
        setSelectedId(item.id); setQuery(item.name);
        setMethod(item.methods.includes('credentials') ? 'credentials' : item.methods[0] || '');
        setOpen(false); setActive(-1);
        setVisibleSecret(false);
        window.requestAnimationFrame(() => formPanel.current?.querySelector('h2')?.focus({ preventScroll: true }));
    }
    function editSearch(value) {
        setQuery(value); setSelectedId(''); setMethod(''); setOpen(true); setLimit(8); setActive(-1);
        setVisibleSecret(false);
    }
    function searchKey(event) {
        if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); setOpen(false); setActive(-1); return; }
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault(); setOpen(true);
            const next = !open ? 0 : Math.max(0, Math.min(visible.length - 1, active + (event.key === 'ArrowDown' ? 1 : -1)));
            setActive(next);
            window.requestAnimationFrame(() => document.getElementById('university-option-' + next)?.scrollIntoView({ block: 'nearest' }));
        }
        if (event.key === 'Enter' && open && visible[active]) { event.preventDefault(); choose(visible[active]); }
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
        try { if (await onConnect(body)) form.reset(); }
        finally {
            setVisibleSecret(false);
            for (const name of ['password', 'token']) {
                const field = form.elements.namedItem(name);
                if (field) field.value = '';
            }
        }
    }

    return <div className={styles.layout} data-connection-selected={Boolean(selected && !open)}>
        <section className={styles.picker} ref={picker} aria-label="Find your university" onBlur={event => {
            if (!event.currentTarget.contains(event.relatedTarget)) { setOpen(false); setActive(-1); }
        }}>
            <label className={styles.searchLabel} htmlFor="university-search">Find your university</label>
            <div className={styles.searchField} data-search-field>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 4 4" strokeLinecap="round" /></svg>
                <input id="university-search" ref={search} type="search" role="combobox" autoComplete="off"
                    placeholder="Name or abbreviation" value={query} disabled={busy}
                    aria-expanded={open} aria-controls={open && directory ? 'university-results' : undefined}
                    aria-autocomplete="list" aria-activedescendant={open && visible[active] ? 'university-option-' + active : undefined}
                    onFocus={() => { setOpen(true); setVisibleSecret(false); }} onChange={event => editSearch(event.target.value)} onKeyDown={searchKey} />
                {open && <button type="button" className={styles.closeSearch} aria-label="Close university suggestions" onMouseDown={event => event.preventDefault()} onClick={() => setOpen(false)}>Esc</button>}
            </div>
            {open && <div className={styles.suggestions}>
                <div className={styles.resultHeader}><span>{query.trim() || country ? 'Search results' : 'Suggested universities'}</span>
                    <label><span className={styles.srOnly}>Filter by country</span><select value={country} disabled={busy} onChange={event => { setCountry(event.target.value); setLimit(8); setActive(-1); }}>
                        <option value="">All countries</option>{countries.map(code => <option key={code} value={code}>{countryNames[code]}</option>)}
                    </select></label>
                </div>
                {error ? <div role="alert" className={styles.empty}><p>{error}</p><button type="button" className={styles.textButton} onClick={() => { setError(''); setAttempt(value => value + 1); }}>Try again</button></div>
                    : !directory ? <UniversityResultsLoading /> : <>
                        <p className={styles.srOnly} role="status">{results.length} universities found. Use the arrow keys to browse and Enter to choose.</p>
                        <ul id="university-results" className={styles.results} role="listbox" aria-label="Universities" aria-busy={busy}>
                            {visible.map((item, position) => <li key={item.id} role="presentation">
                                <button id={'university-option-' + position} type="button" role="option" tabIndex={-1}
                                    disabled={busy} aria-selected={position === active} className={styles.result}
                                    onMouseDown={event => event.preventDefault()} onClick={() => choose(item)}>
                                    <UniversityLogo institution={item} />
                                    <span className={styles.resultCopy}><strong>{item.name}</strong><small>{countryNames[item.country]}{!item.methods.length && ' (connection unavailable)'}</small></span>
                                    <span className={styles.chevron} aria-hidden="true">↗</span>
                                </button>
                            </li>)}
                        </ul>
                        {!results.length && <div className={styles.empty}><p>No matching universities.</p><p>Try a shorter name or another country. For another Canvas campus, search “Other Canvas”.</p></div>}
                        {results.length > limit && <button className={styles.more} type="button" onClick={() => setLimit(value => value + 8)}>Show more universities</button>}
                    </>}
            </div>}
        <button type="button" className={styles.browseInstitutions} disabled={busy} onClick={()=>{setOpen(true);setVisibleSecret(false);search.current?.focus();}}>Browse institutions</button>
        </section>
        {!selected && !open && <UniversityConnectArt />}
        <aside className={styles.connectionBenefits} aria-label="What gets connected"><h2>What gets connected</h2><dl>
            <div><dt>Courses and assignments</dt><dd>Import the academic work your university makes available.</dd></div>
            <div><dt>Deadline reminders</dt><dd>Choose notifications in Settings.</dd></div>
            <div><dt>Private connection</dt><dd>Personal university work stays in your account unless you choose to share deadlines.</dd></div>
        </dl><div className={styles.connectionControl}><strong>You stay in control</strong><p>Pause or disconnect synchronization when needed.</p></div></aside>
        {selected && !open && <section className={styles.connection} ref={formPanel} aria-labelledby="university-connect-title">
            <header className={styles.connectionHeading}>
                <UniversityLogo institution={selected} large />
                <div><h2 id="university-connect-title" tabIndex={-1}>{selected.name}</h2><p>{countryNames[selected.country]}</p></div>
                <button className={styles.textButton} type="button" disabled={busy} onClick={() => { setCountry(''); editSearch(''); search.current?.focus(); }}>Change</button>
            </header>
            {!selected.methods.length ? <div className={styles.unavailable}>
                <h3>Connection isn’t available yet</h3><p>We haven’t verified a supported way to import from this university. You can still keep track of your deadlines in Compose.</p>
                <Link to="/dashboard/deadlines">Add a deadline <span aria-hidden="true">↗</span></Link>
            </div> : <>
                <div className={styles.setupHeading}><h3>Connect your account</h3><UniversityLink href={selected.siteUrl}>Open portal</UniversityLink></div>
                {selected.methods.length > 1 && <div className={styles.methods} role="group" aria-label="Connection method">
                    {selected.methods.map(value => <button disabled={busy} key={value} type="button" aria-pressed={method === value} onClick={() => { setMethod(value); setVisibleSecret(false); }}>{methodNames[value]}</button>)}
                </div>}
                <form className={styles.form} key={selected.id + '-' + method} onSubmit={submit}>
                    {method === 'calendar' ? <>
                        <p className={styles.intro}>{selected.verification === 'calendar-conditional' ? 'If your campus offers a private calendar link, paste it below to sync your due dates.' : 'Bring your university’s due dates into Compose with a private calendar link.'}</p>
                        <label>Private calendar URL<input name="calendarUrl" type="text" inputMode="url" required maxLength={2000} autoComplete="off" autoCapitalize="none" spellCheck={false}
                            placeholder="Paste your calendar subscription link" disabled={busy} /></label>
                        <details className={styles.help}><summary>Where do I find my calendar link?</summary>
                            <ol className={styles.instructions}>
                                <li><UniversityLink href={selected.siteUrl} inline>Sign in to your university portal</UniversityLink></li>
                                {selected.platform === 'canvas' ? <li>Open Calendar, then Calendar Feed. Copy the subscription URL.</li>
                                    : selected.platform === 'sakai' ? <li>Open Home, then Calendar. Choose Publish (private), then Generate and copy the URL.</li>
                                        : <li>Open Calendar, then Export calendar. Choose your course events and date range, then Get calendar URL.</li>}
                                <li>Paste the link above. We’ll check it before connecting.</li>
                            </ol>
                        </details>
                        <details className={styles.help}><summary>Calendar timezone: {timezone}</summary>
                            <label>Timezone<input name="timezone" required maxLength={80} value={timezone} onChange={event => setTimezone(event.target.value)} disabled={busy} autoComplete="off" /></label>
                            <p>Used for all-day dates and times without a timezone. Enter an IANA timezone such as Asia/Karachi.</p>
                        </details>
                        <p className={styles.safeNote}>Dates update automatically. Mark completed work in Compose.</p>
                    </> : method === 'credentials' ? <>
                        <p className={styles.intro}>Use the same sign-in as your university’s Moodle portal.</p>
                        <label>{selected.id === 'riphah' ? 'SAP ID or Moodle username' : 'Moodle username'}<input name="username" required maxLength={254} autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} disabled={busy} /></label>
                        <UniversitySecretField label="Moodle password" name="password" maxLength={1024} autoComplete="current-password"
                            visible={visibleSecret} onToggle={() => setVisibleSecret(value => !value)} disabled={busy} />
                        <p className={styles.safeNote}>Your password is used to connect and is never saved.</p>
                    </> : <>
                        <p className={styles.intro}>Connect with a Moodle access token you already have permission to use.</p>
                        <UniversitySecretField label="Moodle access token" name="token" maxLength={256} autoComplete="off"
                            visible={visibleSecret} onToggle={() => setVisibleSecret(value => !value)} disabled={busy} />
                    </>}
                    <button className={styles.connectButton} type="submit" disabled={busy || !configured}>{busy ? 'Checking connection…' : method === 'calendar' ? 'Connect calendar' : 'Connect university'}<span aria-hidden="true">→</span></button>
                    {!configured && <p className={styles.notice}>Connections aren’t available right now. Please contact your Compose administrator.</p>}
                </form>
            </>}
            <details className={styles.evidence}><summary>About this connection</summary>
                <p>{selected.note}</p>
                <p>{selected.verification === 'administrator-configured' ? 'Added by your Compose administrator.' : 'Public guidance reviewed ' + selected.checkedAt + '.'} Your account’s access is checked when you connect.</p>
                {selected.methods.length > 0 && <p>{method === 'calendar' ? 'Your private calendar URL is encrypted. Only dates available in the feed can be imported.' : 'Connection tokens and sessions are encrypted. Confirmed Moodle submissions can be marked done automatically when your university exposes their status. If your university requires browser SSO, MFA or CAPTCHA, use its calendar link.'}</p>}
                <p>Only connect data your university permits you to export.</p>
                <div className={styles.sourceLinks}>{selected.sources.map((url, position) => <UniversityLink key={url} href={url} inline>{position === 0 ? 'University guidance' : 'Additional guidance'}</UniversityLink>)}</div>
            </details>
        </section>}
    </div>;
}

