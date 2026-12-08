import unittest
from xml.etree import ElementTree

from flask import Flask, Response
from app.public_site import allow_app_media, install_public_site


class PublicSiteTest(unittest.TestCase):
    def setUp(self):
        self.app = Flask(__name__)
        install_public_site(self.app)
        self.app.add_url_rule('/', 'home', view_func=lambda: 'Compose')
        self.app.add_url_rule('/api/health', 'health', view_func=lambda: {'status': 'ok'})
        self.app.add_url_rule('/api/example', 'example', view_func=lambda: {'ok': True})
        self.client = self.app.test_client()

    def test_only_public_pages_are_in_sitemap(self):
        response = self.client.get('/sitemap.xml')
        self.assertEqual(response.mimetype, 'application/xml')
        root = ElementTree.fromstring(response.data)
        self.assertEqual([node.text for node in root.iter('{http://www.sitemaps.org/schemas/sitemap/0.9}loc')],
                         ['https://createcompose.com' + path for path in ('/', '/privacy-policy', '/terms-of-service', '/cookies', '/accessibility', '/feedback')])

    def test_legacy_legal_urls_redirect_to_new_public_paths(self):
        for old, new in (('/privacy', '/privacy-policy'), ('/terms', '/terms-of-service')):
            for host in ('createcompose.com', 'www.createcompose.com'):
                response = self.client.get(old + '?source=footer', base_url='https://' + host)
                self.assertEqual(response.status_code, 301)
                self.assertEqual(response.location, 'https://createcompose.com' + new + '?source=footer')

    def test_offline_assets_are_not_indexed_and_worker_revalidates(self):
        for path in ('/offline.html', '/notifications-sw.js'):
            response = self.client.get(path)
            self.assertEqual(response.headers['X-Robots-Tag'], 'noindex')
            self.assertEqual(response.headers['Cache-Control'], 'no-cache')
        self.assertEqual(self.client.get('/offline.html').headers['Referrer-Policy'], 'no-referrer')

    def test_robots_advertises_sitemap_and_excludes_private_routes(self):
        response = self.client.get('/robots.txt')
        self.assertEqual(response.mimetype, 'text/plain')
        self.assertIn('Sitemap: https://createcompose.com/sitemap.xml', response.text)
        self.assertIn('Disallow: /dashboard', response.text)

    def test_alias_redirect_preserves_path_and_query_without_external_target(self):
        for host in ['www.createcompose.com', 'compose-lpcn.onrender.com',
                     'compose-production-a2fe0113.up.railway.app']:
            response = self.client.get('/dashboard/rooms?next=https://evil.example',
                                       base_url='https://' + host)
            self.assertEqual(response.status_code, 301)
            self.assertEqual(response.location,
                             'https://createcompose.com/dashboard/rooms?next=https://evil.example')
        self.assertEqual(self.client.get('/api/health', base_url='http://compose-production-a2fe0113.up.railway.app').status_code, 200)
        self.assertEqual(self.client.post('/api/example', base_url='https://compose-lpcn.onrender.com').status_code, 405)

    def test_https_canonical_host_and_unknown_hosts_do_not_loop(self):
        self.assertEqual(self.client.get('/', base_url='https://createcompose.com').status_code, 200)
        self.assertEqual(self.client.get('/', base_url='http://createcompose.com').location,
                         'https://createcompose.com/')
        self.assertEqual(self.client.get('/', base_url='http://localhost').status_code, 200)

    def test_headers_and_no_public_cross_origin_api_access(self):
        response = self.client.get('/api/example', base_url='https://createcompose.com',
                                   headers={'Origin': 'https://evil.example'})
        self.assertEqual(response.headers['X-Robots-Tag'], 'noindex')
        self.assertEqual(response.headers['X-Content-Type-Options'], 'nosniff')
        self.assertIn('max-age=', response.headers['Strict-Transport-Security'])
        self.assertEqual(response.headers['Permissions-Policy'], 'camera=(), microphone=(), geolocation=(), payment=()')
        self.assertEqual(response.headers['X-XSS-Protection'], '0')
        self.assertIsNone(response.headers.get('Access-Control-Allow-Origin'))
        self.assertIsNone(self.client.get('/').headers.get('X-Robots-Tag'))

    def test_app_document_allows_same_origin_device_prompts(self):
        self.app.add_url_rule('/dashboard/rooms/test', 'app_document',
                              view_func=lambda: allow_app_media(Response('<html></html>', mimetype='text/html')))
        response = self.client.get('/dashboard/rooms/test', base_url='https://createcompose.com')
        self.assertEqual(response.headers['Permissions-Policy'],
                         'camera=(self), microphone=(self), geolocation=(), payment=()')
        self.assertEqual(response.headers['X-Frame-Options'], 'SAMEORIGIN')
        self.assertEqual(self.client.get('/offline.html').headers['Permissions-Policy'],
                         'camera=(), microphone=(), geolocation=(), payment=()')

    def test_unexpected_api_exception_never_returns_private_diagnostics(self):
        from app.errors import register_error_handlers
        from app.extensions import db
        self.app.config.update(SQLALCHEMY_DATABASE_URI='sqlite://', PROPAGATE_EXCEPTIONS=False)
        db.init_app(self.app)
        register_error_handlers(self.app)

        @self.app.get('/api/broken')
        def broken():
            raise RuntimeError('private-diagnostic')

        with self.assertLogs(self.app.logger, level='ERROR'):
            response = self.client.get('/api/broken')
        self.assertEqual(response.status_code, 500)
        self.assertEqual(response.json['code'], 'server_error')
        self.assertNotIn(b'private-diagnostic', response.data)

    def test_password_recovery_is_private_and_allows_same_origin_referrer(self):
        for path in ('/forgot-password', '/reset-password'):
            response = self.client.get(path)
            self.assertEqual(response.headers['Cache-Control'], 'no-store')
            self.assertEqual(response.headers['Referrer-Policy'], 'same-origin')
            self.assertEqual(response.headers['X-Robots-Tag'], 'noindex')
