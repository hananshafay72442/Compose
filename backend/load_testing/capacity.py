"""Bounded capacity test for the owner's createcompose.com deployment.

Run with --help. Uses normal authentication; never enables test-auth mode.
"""
import argparse
import asyncio
from collections import Counter, defaultdict
from datetime import datetime, timezone
import json
import math
import os
from pathlib import Path
import random
import re
import secrets
import signal
import sys
import time
from urllib.parse import urlsplit
import uuid

import aiohttp
import socketio

BASE = 'https://createcompose.com'
STAGES = (1, 5, 10, 20, 30, 50, 75, 100)


def summary(rows):
    times = sorted(r['ms'] for r in rows)
    percentile = lambda q: round(times[max(0, math.ceil(len(times)*q)-1)], 2) if times else None
    counts = Counter(str(r['status']) for r in rows)
    return {'samples': len(rows), 'status_counts': dict(counts),
            'p50_ms': percentile(.5), 'p95_ms': percentile(.95), 'p99_ms': percentile(.99),
            'max_ms': max(times, default=None),
            'failure_fraction': sum(not r['ok'] for r in rows)/len(rows) if rows else 1}


def stop_reason(rows, p95_limit=2000):
    # Rate limiting is a capacity outcome, not a successful response.
    if len(rows) < 20:
        return None
    s = summary(rows)
    if s['failure_fraction'] > .01:
        return 'More than 1% of requests failed (including 429/503).'
    if s['p95_ms'] > p95_limit:
        return f'95th percentile exceeds {p95_limit} ms.'
    return None


class Capacity:
    def __init__(self, args):
        self.args = args
        self.run = secrets.token_hex(5)
        self.name = f'Capacity test {self.run}'
        self.users = []
        self.room = None
        self.doc = None
        self.rows = []
        self.current = None
        self.abort = asyncio.Event()
        self.sockets = []
        self.requests = 0
        self.begin = time.monotonic()
        self.report = {'run': self.run, 'target': BASE, 'started_at': self.utc(),
                       'configuration': vars(args), 'stages': [], 'cleanup': [],
                       'limitations': ['Synthetic single-room workload; no real university credentials.',
                                       'No large uploads, real email delivery, or browser rendering measurement.',
                                       'Closed-loop traffic: achieved throughput is reported; no fixed-RPS claim.',
                                       'Account deletion uses the application API, which may retain anonymized records.']}
        self.state = Path(args.output).with_suffix('.private.json')

    @staticmethod
    def utc():
        return datetime.now(timezone.utc).isoformat()

    def save(self):
        out = Path(self.args.output)
        out.parent.mkdir(parents=True, exist_ok=True)
        temporary = out.with_suffix('.tmp')
        temporary.write_text(json.dumps(self.report, indent=2))
        temporary.replace(out)

    def journal(self):
        # Recovery credentials stay local, owner-readable, never in the public report.
        value = {'run': self.run, 'name': self.name, 'room': self.room,
                 'accounts': [{k: u[k] for k in ('email', 'password')} for u in self.users]}
        fd = os.open(self.state, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
        with os.fdopen(fd, 'w') as file:
            json.dump(value, file)

    async def call(self, u, method, path, body=None, *, label=None, expected=(200,), setup=False):
        if not setup and (self.requests >= self.args.max_requests or time.monotonic()-self.begin > self.args.max_minutes*60):
            self.abort.set()
            raise RuntimeError('Traffic/time budget exhausted')
        self.requests += 1
        start = time.perf_counter()
        status, data, size = 'network_error', {}, 0
        try:
            headers = {'Origin': BASE, 'Referer': BASE+'/', 'User-Agent': 'Compose-Capacity-Test/1.0'}
            if method != 'GET':
                headers['X-CSRFToken'] = u['csrf']
            async with u['session'].request(method, BASE+path, json=body, headers=headers,
                                           allow_redirects=False,
                                           timeout=aiohttp.ClientTimeout(total=30 if setup else 8)) as response:
                status = response.status
                raw = await response.read()
                size = len(raw)
                try:
                    data = json.loads(raw)
                except (ValueError, UnicodeError):
                    data = {}
        except (aiohttp.ClientError, asyncio.TimeoutError):
            pass
        row = {'label': label or path, 'status': status,
               'ms': round((time.perf_counter()-start)*1000, 2), 'bytes': size,
               'ok': status in expected, 'at': round(time.monotonic()-self.begin, 3)}
        if not setup:
            self.rows.append(row)
        if setup and status not in expected:
            # Do not print response bodies, cookies, or credentials.
            raise RuntimeError(f'{method} {path}: HTTP {status}')
        return data, row

    async def session(self, email, password):
        u = {'email': email, 'password': password,
             'session': aiohttp.ClientSession(trust_env=True, timeout=aiohttp.ClientTimeout(total=8),
                        connector=aiohttp.TCPConnector(limit=4))}
        # Track before registration, so an ambiguous timeout can be recovered safely.
        self.users.append(u)
        self.journal()
        data, _ = await self.call(u, 'GET', '/api/auth/csrf', setup=True)
        u['csrf'] = data['csrf_token']
        return u

    async def ensure_users(self, n):
        while len(self.users) < n:
            if self.abort.is_set() or time.monotonic()-self.begin > self.args.max_minutes*60:
                raise RuntimeError('Stopped fixture creation at health/time budget')
            i = len(self.users)
            u = await self.session(f'loadtest-{self.run}-{i}@example.com', secrets.token_urlsafe(24))
            await self.call(u, 'POST', '/api/auth/registration',
                            {'name': f'Capacity {self.run} {i}', 'email': u['email'],
                             'password': u['password'], 'confirm_password': u['password']},
                            expected=(201,), setup=True)
            await self.call(u, 'POST', '/api/auth/login',
                            {'email': u['email'], 'password': u['password']}, setup=True)
            data, _ = await self.call(u, 'GET', '/api/auth/csrf', setup=True)
            u['csrf'] = data['csrf_token']
            me, _ = await self.call(u, 'GET', '/api/auth/me', setup=True)
            if me['user']['email'] != u['email']:
                raise RuntimeError('Identity mismatch')
            u['id'] = me['user']['id']
            if self.room:
                await self.call(u, 'POST', '/api/room/join', {'token': self.invite}, setup=True)
            if i % 5 == 0:
                print(f'Prepared {i+1} test accounts', flush=True)
            await asyncio.sleep(.25)

    async def fixture(self):
        async with aiohttp.ClientSession(trust_env=True, timeout=aiohttp.ClientTimeout(total=8)) as session:
            async with session.get(BASE+'/api/auth/registration/verification', allow_redirects=False) as r:
                if r.status != 200 or (await r.json()).get('required') is not False:
                    raise RuntimeError('Email verification required or unavailable; no accounts created.')
        await self.ensure_users(1)
        owner = self.users[0]
        room, _ = await self.call(owner, 'POST', '/api/room',
                                 {'roomName': self.name, 'description': 'Temporary capacity test', 'preset': 'project'},
                                 expected=(201,), setup=True)
        self.room = room['token']
        self.journal()
        ws, _ = await self.call(owner, 'GET', self.root+'/workspace', setup=True)
        self.invite, self.room_id = ws['room']['inviteCode'], ws['room']['id']
        self.group = ws['groups'][0]['id']
        self.messages = f'/api/rooms/{self.room_id}/groups/{self.group}/messages'
        self.doc, _ = await self.call(owner, 'POST', self.root+'/documents',
                                    {'title': self.name, 'template': 'proposal'}, expected=(201,), setup=True)
        # Representative bounded contents and populated history, rather than empty endpoints only.
        for i in range(20):
            await self.call(owner, 'POST', self.messages, {'body': f'{self.name} sample message {i}',
                            'clientId': str(uuid.uuid4())}, expected=(201,), setup=True)

    @property
    def root(self):
        return '/api/room/'+self.room

    async def health(self):
        failures = 0
        async with aiohttp.ClientSession(trust_env=True, timeout=aiohttp.ClientTimeout(total=4)) as s:
            while not self.abort.is_set():
                start = time.monotonic()
                try:
                    async with s.get(BASE+'/api/health', allow_redirects=False) as r:
                        healthy = r.status == 200 and (await r.json()).get('status') == 'ok'
                except (aiohttp.ClientError, asyncio.TimeoutError, ValueError):
                    healthy = False
                failures = 0 if healthy else failures+1
                if failures >= 2:
                    self.report['emergency_stop'] = 'Two consecutive independent health checks failed.'
                    self.abort.set()
                self.report.setdefault('health', []).append({'at': round(time.monotonic()-self.begin, 2),
                    'ok': healthy, 'ms': round((time.monotonic()-start)*1000, 2)})
                try:
                    await asyncio.wait_for(self.abort.wait(), timeout=3)
                except asyncio.TimeoutError:
                    pass

    async def worker(self, index, until, warm_until, mode):
        u = self.users[index]
        rng = random.Random(index)
        await asyncio.sleep(rng.uniform(0, 1))
        cycle = 0
        choices = [(self.root+'/workspace', 'workspace'), (self.messages, 'history'),
                   (self.root+'/documents/'+str(self.doc['id']), 'document'),
                   (self.root+'/resources', 'resources'), (self.root+'/search?q=sample', 'search'),
                   (self.root+'/pulse', 'pulse')]
        while time.monotonic() < until and not self.abort.is_set():
            start = time.monotonic()
            path, label = choices[cycle % len(choices)]
            if mode == 'chat' and u.pop('history_dirty', False):
                path, label = self.messages, 'history_after_event'
            if mode == 'chat' and cycle % 12 == index % 12:
                await self.call(u, 'POST', self.messages, {'body': f'{self.name} {index}:{cycle}',
                                'clientId': str(uuid.uuid4())}, label='send_message', expected=(201,))
            else:
                await self.call(u, 'GET', path, label=label)
            cycle += 1
            if start > warm_until:
                recent = [r for r in self.rows if r['at'] >= time.monotonic()-self.begin-10]
                reason = stop_reason(recent, self.args.p95_ms)
                if reason:
                    self.current['stop_reason'] = reason
                    self.stage_stop.set()
            if self.stage_stop.is_set():
                return
            # Think time: roughly one request per user every 2–3 seconds, no unbounded tight loop.
            await asyncio.sleep(max(0, self.args.pace+rng.uniform(0, 1)-(time.monotonic()-start)))

    async def open_chat(self, n):
        for u in self.users[:n]:
            if self.abort.is_set():
                raise RuntimeError('Health check stopped connection ramp')
            client = socketio.AsyncClient(http_session=u['session'], reconnection=False,
                                          request_timeout=5, logger=False, engineio_logger=False)
            self.sockets.append(client)
            # Invalidation is measured; normal history reads are paced separately.
            async def changed(data, user=u):
                if data.get('roomId') == self.room_id:
                    self.current['socket_events'] = self.current.get('socket_events', 0)+1
                    user['history_dirty'] = True
            client.on('msg:changed', handler=changed)
            await client.connect(BASE, auth={'csrfToken': u['csrf']}, transports=['websocket'], wait_timeout=6)
            joined = await client.call('msg:join', {'roomId': self.room_id, 'groupId': self.group}, timeout=5)
            if not joined.get('ok'):
                raise RuntimeError('Socket group join rejected')

    async def disconnect(self):
        for client in self.sockets:
            try:
                await client.disconnect()
            except Exception:
                pass
        self.sockets.clear()

    async def documents(self, n):
        self.doc, _ = await self.call(self.users[0], 'POST', self.root+'/documents',
            {'title': self.name+' '+str(n), 'template': 'proposal'}, expected=(201,), setup=True)
        tickets = []
        for u in self.users[:n]:
            data, _ = await self.call(u, 'POST', self.root+f'/documents/{self.doc["id"]}/collaboration-ticket', {}, setup=True)
            tickets.append(data)
        proc = await asyncio.create_subprocess_exec('node', str(Path(__file__).parents[2]/'collaboration/capacity-documents.mjs'),
                    stdin=asyncio.subprocess.PIPE, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.DEVNULL)
        self.doc_process = proc
        try:
            stdout, _ = await asyncio.wait_for(proc.communicate(json.dumps({'tickets': tickets,
                             'seconds': self.args.seconds, 'run': self.run}).encode()), self.args.seconds+35)
            result = json.loads(stdout)
            # Verify that converged edits were persisted, not just shared in memory.
            markers = result.pop('markers', [])
            deadline = time.monotonic()+20
            result['persisted'] = False
            while time.monotonic() < deadline:
                await asyncio.sleep(2)
                data, _ = await self.call(self.users[0], 'GET', self.root+f'/documents/{self.doc["id"]}', setup=True)
                text = '\n'.join(b['text'] for b in data['blocks'])
                if markers and all(marker in text for marker in markers):
                    result['persisted'] = True
                    break
            # A single writer has no remote peer, so its local echo is not network convergence.
            remote_ok = n == 1 or (result.get('p95_ms') is not None and result['p95_ms'] <= 1000)
            result['passed'] = bool(result.get('passed') and result['persisted'] and remote_ok)
            return result
        finally:
            if proc.returncode is None:
                proc.kill()
                await proc.wait()
            self.doc_process = None

    async def stage(self, mode, n):
        self.rows = []
        self.stage_stop = asyncio.Event()
        self.current = {'mode': mode, 'users': n, 'started_at': self.utc(), 'passed': False}
        self.report['stages'].append(self.current)
        start = time.monotonic()
        if self.requests >= self.args.max_requests or start-self.begin > self.args.max_minutes*60:
            self.abort.set()
            self.current['stop_reason'] = 'Traffic/time budget exhausted'
            self.save()
            return False
        print(f'Starting {mode}: {n} users', flush=True)
        try:
            if mode == 'chat':
                await self.open_chat(n)
            if mode == 'documents':
                task = asyncio.create_task(self.documents(n))
                while not task.done() and not self.abort.is_set():
                    await asyncio.wait({task}, timeout=1)
                if self.abort.is_set():
                    task.cancel()
                    await asyncio.gather(task, return_exceptions=True)
                    raise RuntimeError('Health monitor stopped document stage')
                self.current.update(await task)
            else:
                steady_start = time.monotonic()+self.args.warmup
                end = steady_start+self.args.seconds
                tasks = [asyncio.create_task(self.worker(i, end, steady_start, mode)) for i in range(n)]
                try:
                    await asyncio.gather(*tasks)
                finally:
                    for task in tasks:
                        if not task.done():
                            task.cancel()
                    await asyncio.gather(*tasks, return_exceptions=True)
                measured = [r for r in self.rows if r['at'] >= steady_start-self.begin]
                self.current.update(summary(measured))
                self.current['endpoints'] = {key: summary([r for r in measured if r['label'] == key])
                                             for key in sorted({r['label'] for r in measured})}
                duration = max(.001, time.monotonic()-steady_start)
                self.current['requests_per_second'] = round(len(measured)/duration, 2)
                reason = stop_reason(measured, self.args.p95_ms)
                self.current['passed'] = bool(measured and not self.abort.is_set() and not reason
                    and not self.current.get('stop_reason') and self.current['failure_fraction'] <= .01
                    and self.current['p95_ms'] <= self.args.p95_ms)
                if mode == 'chat' and not self.current.get('socket_events'):
                    self.current['passed'] = False
                    reason = 'No chat invalidation events received'
                if reason:
                    self.current['stop_reason'] = reason
        except Exception as e:
            self.current['error'] = type(e).__name__+': '+str(e)[:160]
        finally:
            await self.disconnect()
            self.current['elapsed_seconds'] = round(time.monotonic()-start, 2)
            self.save()
            print(json.dumps(self.current), flush=True)
        return self.current['passed']

    async def cleanup(self):
        await self.disconnect()
        if self.room and self.users:
            try:
                value, _ = await self.call(self.users[0], 'GET', self.root, setup=True)
                if value.get('roomName') != self.name or value.get('isOwner') is not True:
                    raise RuntimeError('Cleanup room identity mismatch')
                await self.call(self.users[0], 'DELETE', self.root, {'confirmation': 'DELETE'}, setup=True)
                self.report['cleanup'].append({'room': 'deleted'})
                self.room = None
            except Exception as e:
                self.report['cleanup'].append({'room': 'failed', 'error': type(e).__name__})
        for u in reversed(self.users):
            try:
                # Re-login handles sessions whose login changed or whose cookies expired.
                data, _ = await self.call(u, 'GET', '/api/auth/csrf', setup=True)
                u['csrf'] = data['csrf_token']
                await self.call(u, 'POST', '/api/auth/login', {'email': u['email'], 'password': u['password']}, setup=True)
                data, _ = await self.call(u, 'GET', '/api/auth/csrf', setup=True)
                u['csrf'] = data['csrf_token']
                me, _ = await self.call(u, 'GET', '/api/auth/me', setup=True)
                if me['user']['email'] != u['email'] or not u['email'].startswith(f'loadtest-{self.run}-'):
                    raise RuntimeError('Cleanup account identity mismatch')
                await self.call(u, 'DELETE', '/api/account', {'confirmation': 'DELETE'}, setup=True)
                self.report['cleanup'].append({'account_index': self.users.index(u), 'status': 'deleted'})
            except Exception as e:
                self.report['cleanup'].append({'account_index': self.users.index(u), 'status': 'failed', 'error': str(e)[:160]})
            await u['session'].close()
        if all(c.get('status') != 'failed' and c.get('room') != 'failed' for c in self.report['cleanup']):
            self.state.unlink(missing_ok=True)

    async def run_all(self):
        monitor = None
        try:
            await self.fixture()
            monitor = asyncio.create_task(self.health())
            for mode in self.args.modes.split(','):
                for n in map(int, self.args.stages.split(',')):
                    if n > self.args.max_users or self.abort.is_set():
                        break
                    await self.ensure_users(n)
                    if not await self.stage(mode, n):
                        break
                    await asyncio.sleep(5)
                if self.abort.is_set():
                    break
        except Exception as e:
            self.report['error'] = type(e).__name__+': '+str(e)[:160]
        finally:
            self.abort.set()
            if monitor:
                await monitor
            # Let outstanding requests finish before cleanup.
            await asyncio.sleep(2)
            await self.cleanup()
            self.report['finished_at'] = self.utc()
            self.report['total_requests_including_setup'] = self.requests
            self.report['largest_passing_stage'] = {m: max((s['users'] for s in self.report['stages'] if s['mode']==m and s['passed']), default=0)
                                                    for m in self.args.modes.split(',')}
            self.save()
            print(json.dumps({'report': self.args.output, 'largest_passing_stage': self.report['largest_passing_stage'],
                              'error': self.report.get('error'), 'emergency_stop': self.report.get('emergency_stop')}), flush=True)

    async def recover(self, source):
        value = json.loads(Path(source).read_text())
        run = value.get('run', '')
        if not re.fullmatch('[0-9a-f]{10}', run) or value.get('name') != f'Capacity test {run}':
            raise ValueError('Not a capacity-test journal')
        accounts = value.get('accounts', [])
        if not accounts or any(not re.fullmatch(f'loadtest-{run}-[0-9]+@example.com', u.get('email', '')) for u in accounts):
            raise ValueError('Recovery account scope mismatch')
        self.run, self.name = run, value['name']
        self.report['run'] = run
        self.report['recovery_only'] = True
        for account in accounts:
            u = await self.session(account['email'], account['password'])
            data, row = await self.call(u, 'POST', '/api/auth/login',
                        {'email': u['email'], 'password': u['password']}, expected=(200, 401))
            if row['status'] == 401:
                # Explicitly distinguish inability to sign in from direct proof of deletion.
                self.report['cleanup'].append({'account_index': len(self.users)-1, 'status': 'credentials_no_longer_valid'})
                u['inactive'] = True
            elif row['status'] != 200:
                raise RuntimeError('Recovery login unavailable')
            else:
                data, _ = await self.call(u, 'GET', '/api/auth/csrf', setup=True)
                u['csrf'] = data['csrf_token']
        if not self.users[0].get('inactive'):
            self.room = value.get('room')
        active, inactive = [u for u in self.users if not u.get('inactive')], [u for u in self.users if u.get('inactive')]
        self.users = active
        try:
            await self.cleanup()
        finally:
            for u in inactive:
                await u['session'].close()
            self.save()


def arguments():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--run-live', action='store_true', help='Explicitly run against createcompose.com')
    parser.add_argument('--max-users', type=int, default=50)
    parser.add_argument('--stages', default=','.join(map(str, STAGES)), help='Increasing user counts; e.g. 1,2,3,4,5 near a boundary')
    parser.add_argument('--seconds', type=int, default=60, help='Steady-state duration per stage')
    parser.add_argument('--warmup', type=int, default=10)
    parser.add_argument('--pace', type=float, default=2)
    parser.add_argument('--p95-ms', type=int, default=2000)
    parser.add_argument('--max-requests', type=int, default=12000)
    parser.add_argument('--max-minutes', type=int, default=20)
    parser.add_argument('--modes', default='http,chat,documents')
    parser.add_argument('--output', default='capacity-results.json')
    parser.add_argument('--cleanup-file', help='Recover only the fixtures in a private journal; no load or registration')
    args = parser.parse_args()
    if not args.run_live:
        parser.error('Read docs/CAPACITY_TESTING.md, then pass --run-live.')
    if not 1 <= args.max_users <= 100 or not 10 <= args.seconds <= 300 or args.pace < 1 or args.warmup < 0:
        parser.error('Users: 1–100; stage: 10–300 s; pace >=1 s; warmup >=0.')
    if not set(args.modes.split(',')) <= {'http', 'chat', 'documents'}:
        parser.error('Unknown mode')
    try:
        stages = list(map(int, args.stages.split(',')))
        if stages != sorted(set(stages)) or not stages or min(stages)<1 or max(stages)>100:
            raise ValueError()
    except ValueError:
        parser.error('Stages must be unique increasing integers from 1 to 100.')
    if not 500 <= args.p95_ms <= 10000 or not 1 <= args.max_minutes <= 20 or not 100 <= args.max_requests <= 50000:
        parser.error('p95: 500–10000 ms; time: 1–20 minutes; requests: 100–50000.')
    return args


if __name__ == '__main__':
    args = arguments()
    async def main():
        test = Capacity(args)
        loop = asyncio.get_running_loop()
        for sig in (signal.SIGINT, signal.SIGTERM):
            try:
                loop.add_signal_handler(sig, test.abort.set)
            except NotImplementedError:
                signal.signal(sig, lambda *_: loop.call_soon_threadsafe(test.abort.set))
        if args.cleanup_file:
            await test.recover(args.cleanup_file)
        else:
            await test.run_all()
        # A measured workload limit is a valid result. Broken setup or incomplete cleanup is not.
        if test.report.get('error') or any(c.get('status') == 'failed' or c.get('room') == 'failed' for c in test.report['cleanup']):
            raise SystemExit(2)
    asyncio.run(main())
