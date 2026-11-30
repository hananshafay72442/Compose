"""Check reporting, stop decisions, and deletion scope without live traffic."""
import asyncio
import importlib.util
from pathlib import Path
import tempfile
from types import SimpleNamespace
import unittest

spec = importlib.util.spec_from_file_location('capacity', Path(__file__).with_name('capacity.py'))
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


def rows(count, status=200, ms=100):
    return [{'status': status, 'ms': ms, 'ok': status==200} for _ in range(count)]


class Decisions(unittest.TestCase):
    def test_rate_limited_responses_count_as_failures(self):
        self.assertIn('failed', module.stop_reason(rows(98)+rows(2,429)))

    def test_network_failures_cannot_disappear_from_latency(self):
        report = module.summary(rows(19)+rows(1, 'network_error', 8000))
        self.assertEqual(report['max_ms'], 8000)
        self.assertEqual(report['failure_fraction'], .05)

    def test_sustained_latency_stops_ramp(self):
        self.assertIn('percentile', module.stop_reason(rows(30, ms=2500)))

    def test_small_samples_not_used_for_rolling_stop(self):
        self.assertIsNone(module.stop_reason(rows(1, 503)))

    def test_valid_load_passes(self):
        self.assertIsNone(module.stop_reason(rows(100)))


class Cleanup(unittest.IsolatedAsyncioTestCase):
    async def test_unrelated_room_and_account_are_never_deleted(self):
        with tempfile.TemporaryDirectory() as directory:
            test = module.Capacity(SimpleNamespace(output=str(Path(directory)/'result.json')))
            class Session:
                async def close(self):
                    pass
            test.room = '123456'
            test.users = [{'email': 'someone@example.com', 'password': 'test', 'session': Session()}]
            calls = []
            async def call(u, method, path, *args, **kwargs):
                calls.append((method,path))
                if path.endswith('/me'):
                    return {'user': {'email': 'someone@example.com'}}, {}
                return {'roomName': 'Unrelated room', 'isOwner': True}, {}
            test.call = call
            await test.cleanup()
            self.assertFalse(any(method == 'DELETE' for method,path in calls))
            self.assertEqual(test.report['cleanup'][0]['room'], 'failed')


if __name__ == '__main__':
    unittest.main()
