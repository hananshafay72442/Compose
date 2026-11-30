import importlib
import os
import unittest
from unittest.mock import patch


class SecureCookieDefaults(unittest.TestCase):
    def test_https_hosts_default_to_secure_and_local_http_does_not(self):
        base = {'SECRET_KEY': 'test', 'DB_USER': 'test', 'DB_PASSWORD': 'test',
                'DB_HOST': 'localhost', 'DB_NAME': 'test'}
        for deployment, expected in (({}, False), ({'RAILWAY_ENVIRONMENT_ID': 'test'}, True),
                                      ({'RENDER': 'true'}, True), ({'PUBLIC_APP_URL': 'https://example.com'}, True)):
            with self.subTest(deployment=deployment), patch.dict(os.environ, {**base, **deployment}, clear=True):
                import app.config
                config = importlib.reload(app.config).Config
                self.assertEqual(config.SESSION_COOKIE_SECURE, expected)
                self.assertTrue(config.SESSION_COOKIE_HTTPONLY)
                self.assertEqual(config.SESSION_COOKIE_SAMESITE, 'Lax')
