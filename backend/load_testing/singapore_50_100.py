"""Only the requested 50 and 100 API-user stages; normal auth stays enabled."""
import asyncio
import sys
import time
from types import SimpleNamespace

sys.path.insert(0, 'backend/load_testing')
from capacity import Capacity


class PacedTest(Capacity):
    def __init__(self, args):
        super().__init__(args)
        self.auth_times = {}

    async def call(self, user, method, path, body=None, **kwargs):
        gap = 5.3 if method == 'POST' and path == '/api/auth/registration' else 2.7 if method == 'POST' and path == '/api/auth/login' else 0
        for attempt in range(4):
            if gap:
                await asyncio.sleep(max(0, gap - (time.monotonic() - self.auth_times.get(path, 0))))
                self.auth_times[path] = time.monotonic()
            try:
                return await super().call(user, method, path, body, **kwargs)
            except RuntimeError as error:
                if not kwargs.get('setup') or attempt == 3:
                    raise
                if 'HTTP 429' in str(error):
                    await asyncio.sleep(60)
                elif 'HTTP 503' in str(error):
                    await asyncio.sleep(3)
                else:
                    raise


async def main():
    args = SimpleNamespace(output='singapore-50-100.json', modes='http', stages='50,100',
        max_users=100, seconds=20, warmup=10, pace=2, p95_ms=5000,
        max_requests=15000, max_minutes=20)
    test = PacedTest(args)
    await test.run_all()
    if test.report.get('error') or any(item.get('status') == 'failed' or item.get('room') == 'failed' for item in test.report['cleanup']):
        raise SystemExit(1)


if __name__ == '__main__':
    asyncio.run(main())
