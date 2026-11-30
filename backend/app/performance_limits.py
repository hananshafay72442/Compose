"""Bound expensive authenticated HTTP work on the single web worker."""
from collections import OrderedDict
from os import environ
from threading import BoundedSemaphore, Lock
from time import monotonic
from flask import Response, g, request, session
from werkzeug.wsgi import ClosingIterator

class TokenBudget:
    def __init__(self,capacity=10000):
        self.capacity=capacity
        self.items=OrderedDict()
        self.lock=Lock()

    def take(self,key,burst,per_minute,now=None):
        now=monotonic() if now is None else now
        with self.lock:
            tokens,last=self.items.get(key,(float(burst),now))
            tokens=min(float(burst),tokens+max(0,now-last)*per_minute/60)
            accepted=tokens>=1
            self.items[key]=(tokens-1 if accepted else tokens,now)
            self.items.move_to_end(key)
            while len(self.items)>self.capacity: self.items.popitem(last=False)
            return accepted

def install_socket_limits(app):
    upstream = app.wsgi_app
    # Reserve threads for up to 24 admitted logins and ordinary room requests.
    web_threads = int(environ.get("COMPOSE_WEB_THREADS", "112"))
    reserved_threads = min(32, max(1, web_threads // 2))
    socket_slots = BoundedSemaphore(web_threads - reserved_threads)
    busy = Response("Real-time connections are busy. Please try again shortly.",
                    status=503, headers={"Retry-After": "3", "Cache-Control": "no-store"})

    def dispatch(environ, start_response):
        path = environ.get("PATH_INFO", "")
        if path != "/socket.io" and not path.startswith("/socket.io/"):
            return upstream(environ, start_response)
        if not socket_slots.acquire(blocking=False):
            return busy(environ, start_response)
        try:
            return ClosingIterator(upstream(environ, start_response), socket_slots.release)
        except BaseException:
            socket_slots.release()
            raise

    app.wsgi_app = dispatch


def install(app):
    budget=TokenBudget()
    transfers=BoundedSemaphore(3)

    @app.before_request
    def limit_expensive_work():
        uid=session.get('user_id')
        if not uid or app.config.get('PERFORMANCE_LIMITS_ENABLED',True) is False:
            return
        path=request.path
        rule=None
        # Use per-account budgets shared across rooms; authentication remains mandatory.
        if request.method=='GET' and path.startswith('/api/room/'):
            if path.endswith('/search'): rule=('search',10,30)
            elif path.endswith('/pulse'): rule=('pulse',8,30)
            elif path.endswith('/activity'): rule=('activity',8,30)
            elif path.endswith('/resources'): rule=('library',15,60)
        upload=request.method=='POST' and request.mimetype=='multipart/form-data' and (path.startswith('/api/room/') or path.startswith('/api/rooms/'))
        download=request.method=='GET' and path.startswith('/api/room/') and '/resources/' in path and path.endswith('/file')
        if upload: rule=('upload',6,15)
        if download: rule=('download',8,30)
        if rule and not budget.take((uid,rule[0]),rule[1],rule[2]):
            return {'error':'Too many requests. Please try again shortly.'},429,{'Retry-After':'5','Cache-Control':'no-store'}
        if upload or download:
            if not transfers.acquire(blocking=False):
                return {'error':'File transfers are busy. Please retry shortly.'},503,{'Retry-After':'3','Cache-Control':'no-store'}
            g.compose_transfer=True

    @app.teardown_request
    def release_transfer(_error):
        if g.pop('compose_transfer',False): transfers.release()
