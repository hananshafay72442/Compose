export const countryNames = {
    PK: 'Pakistan', US: 'United States', GB: 'United Kingdom', CA: 'Canada', AU: 'Australia',
    NZ: 'New Zealand', SG: 'Singapore', HK: 'Hong Kong', SE: 'Sweden', NO: 'Norway',
    NL: 'Netherlands', FI: 'Finland', CH: 'Switzerland', ZZ: 'Other countries',
};
export const platformNames = { moellim: 'Moellim (Moodle)', moodle: 'Moodle', canvas: 'Canvas', sakai: 'Sakai', other: 'Campus portal' };
export const normalize = value => String(value || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function indexUniversities(directory) {
    return directory.map(item => ({ ...item, search: normalize([
        item.name, item.id.replaceAll('-', ' '), ...(item.aliases || []), countryNames[item.country], platformNames[item.platform],
    ].join(' ')) })).sort((a, b) => Number(Boolean(b.methods.length)) - Number(Boolean(a.methods.length))
        || Number(b.country === 'PK') - Number(a.country === 'PK')
        || Number(b.id === 'riphah') - Number(a.id === 'riphah') || a.name.localeCompare(b.name));
}
export function searchUniversities(index, query, country = '') {
    const term = normalize(query.trim());
    const words = term.split(/\s+/).filter(Boolean);
    return index.filter(item => (!country || item.country === country) && words.every(word => item.search.includes(word)))
        .sort((a, b) => Number(normalize(b.name).startsWith(term)) - Number(normalize(a.name).startsWith(term)));
}
