import unittest
from unittest.mock import patch

from flask import Flask
from app.performance_limits import TokenBudget, install_socket_limits

class PerformanceBudgetTest(unittest.TestCase):
    def test_burst_refill_and_isolation(self):
        b=TokenBudget()
        self.assertTrue(b.take((1,'search'),2,60,now=0))
        self.assertTrue(b.take((1,'search'),2,60,now=0))
        self.assertFalse(b.take((1,'search'),2,60,now=0))
        self.assertTrue(b.take((2,'search'),2,60,now=0))
        self.assertTrue(b.take((1,'search'),2,60,now=1))
        self.assertFalse(b.take((1,'search'),2,60,now=1))
    def test_bounded_storage(self):
        b=TokenBudget(capacity=2)
        for key in range(3): b.take(key,1,1,now=0)
        self.assertEqual(len(b.items),2)

    def test_socket_limit_reserves_http_capacity_and_releases_on_close(self):
        app = Flask(__name__)
        app.add_url_rule('/socket.io/', 'socket', lambda: 'socket response')
        app.add_url_rule('/api/health', 'health', lambda: 'healthy')
        with patch.dict('os.environ', {'COMPOSE_WEB_THREADS': '2'}):
            install_socket_limits(app)

        client = app.test_client()
        held = client.get('/socket.io/', buffered=False)
        try:
            self.assertEqual(held.status_code, 200)
            with client.get('/socket.io/') as busy:
                self.assertEqual(busy.status_code, 503)
                self.assertEqual(busy.headers['Retry-After'], '3')
            with client.get('/api/health') as health:
                self.assertEqual(health.status_code, 200)
        finally:
            held.close()
        with client.get('/socket.io/') as recovered:
            self.assertEqual(recovered.status_code, 200)
