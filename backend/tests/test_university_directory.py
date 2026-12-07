"""Directory-wide route contracts; these fixtures do not claim live student authorization."""
import json
import unittest
from pathlib import Path
from urllib.parse import urlsplit
from app.moellim.directory import universities
from app.moellim.calendar import feed_url, parse_calendar


class UniversityDirectoryTest(unittest.TestCase):
    def test_every_advertised_calendar_route_passes_its_own_url_contract(self):
        for entry in universities():
            if 'calendar' not in entry['methods']:
                continue
            with self.subTest(university=entry['id']):
                if entry['platform'] == 'canvas':
                    url = entry['siteUrl'] + '/feeds/calendars/user_fixture12345678.ics'
                elif entry['platform'] == 'sakai':
                    url = entry['siteUrl'] + '/access/calendar/private_fixture/schedule.ics'
                else:
                    url = entry['siteUrl'] + '/calendar/export_execute.php?userid=1&authtoken=fixture'
                self.assertEqual(feed_url(url, entry), url)
                self.assertEqual(parse_calendar(b'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nEND:VCALENDAR', entry), [])
                for host in entry.get('feedHosts', []):
                    alias = url.replace(urlsplit(url).hostname, host, 1)
                    self.assertEqual(feed_url(alias, entry), alias)

    def test_sign_in_requires_current_public_evidence_for_direct_app_authentication(self):
        audit = {row['id']: row for row in json.loads((Path(__file__).parents[2] /
            'docs/university/public-route-audit.json').read_text())}
        for entry in universities():
            if 'credentials' in entry['methods'] and entry['platform'] == 'moodle':
                with self.subTest(university=entry['id']):
                    config = audit[entry['id']]['publicMobileConfig']
                    self.assertEqual(config['enablemobilewebservice'], 1)
                    self.assertEqual(config['typeoflogin'], 1)
        self.assertEqual(next(entry for entry in universities() if entry['id'] == 'nust')['methods'], [])

    def test_each_directory_entry_has_a_local_logo_with_recorded_provenance(self):
        root = Path(__file__).parents[2]
        sources = {entry['id']: entry for entry in json.loads((root / 'docs/university/logo-sources.json').read_text())}
        for entry in universities():
            with self.subTest(university=entry['id']):
                self.assertTrue(entry['logo'].startswith('/university/'))
                self.assertNotIn('..', entry['logo'])
                path = root / 'frontend/public' / entry['logo'].lstrip('/')
                self.assertTrue(path.is_file())
                self.assertEqual(entry['logo'], sources[entry['id']]['file'])
                self.assertTrue(sources[entry['id']]['sourceUrl'].startswith('https://'))
