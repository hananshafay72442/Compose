import json
import mimetypes
import os
import re
from pathlib import Path

from flask import abort, request, send_from_directory
from werkzeug.exceptions import NotFound
from werkzeug.middleware.proxy_fix import ProxyFix

from app import create_app
from app.extensions import socketio

app = create_app()

if os.environ.get("RENDER") == "true" or os.environ.get("RAILWAY_ENVIRONMENT_ID"):
    app.wsgi_app = ProxyFix(app.wsgi_app, x_proto=1)

from app.public_site import install_public_site
install_public_site(app)


@app.get("/api/health")
def health():
    from sqlalchemy import text
    from app.extensions import db
    try:
        db.session.execute(text('SELECT 1'))
    except Exception:
        db.session.rollback()
        app.logger.exception('Database readiness check failed')
        return {'status': 'unavailable'}, 503
    return {"status": "ok"}


frontend_dist = Path(__file__).resolve().parent / "frontend_dist"
FINGERPRINT = re.compile(r'-[A-Za-z0-9_-]{8,}\.[A-Za-z0-9]+$')
route_manifest = frontend_dist / "route-paths.json"


def compile_route(path):
    return re.compile(
        "/".join("[^/]+" if part.startswith(":") else re.escape(part) for part in path.split("/")),
        re.IGNORECASE,
    )


frontend_routes = (
    tuple(map(compile_route, json.loads(route_manifest.read_text(encoding="utf-8"))))
    if route_manifest.is_file() else ()
)

if (frontend_dist / "index.html").is_file():
    @app.get("/")
    @app.get("/<path:path>")
    def frontend(path=""):
        prefix = path.split("/", 1)[0]
        if prefix in {"api", "socket.io", "static", "internal"} or any(part.startswith(".") for part in path.split("/")):
            abort(404)
        if path:
            try:
                hashed = prefix == 'assets' and bool(FINGERPRINT.search(path))
                response = None
                if hashed and 'Range' not in request.headers:
                    # Precompressed files are created at build time, never from user data.
                    for encoding, suffix in sorted((('br','.br'),('gzip','.gz')), key=lambda item: request.accept_encodings[item[0]], reverse=True):
                        if request.accept_encodings[encoding] <= 0: continue
                        try:
                            response = send_from_directory(frontend_dist,path+suffix,max_age=31536000,mimetype=mimetypes.guess_type(path)[0] or 'application/octet-stream')
                        except NotFound:
                            continue
                        response.headers['Content-Encoding']=encoding
                        break
                if response is None:
                    response = send_from_directory(frontend_dist, path, max_age=31536000 if hashed else None)
                if hashed:
                    response.headers['Cache-Control']='private, max-age=31536000, immutable'
                    response.vary.add('Accept-Encoding')
                return response
            except NotFound:
                document_request = any(mime == "text/html" and quality > 0 for mime, quality in request.accept_mimetypes)
                if prefix == "assets" or (Path(path).suffix and not document_request):
                    raise
        route = "/" + path.rstrip("/")
        missing = bool(frontend_routes) and not any(pattern.fullmatch(route) for pattern in frontend_routes)
        response = send_from_directory(frontend_dist, "index.html", conditional=not missing and not path)
        if path:
            # Account/error pages must not inherit the homepage's canonical/schema.
            response.direct_passthrough = False
            html = response.get_data(as_text=True)
            html = re.sub(r'\s*<link rel="canonical"[^>]*>', '', html)
            html = re.sub(r'\s*<script type="application/ld\+json">.*?</script>', '', html, flags=re.S)
            response.set_data(html)
        if missing:
            response.status_code = 404
        if prefix.lower() == "errors":
            response.headers["X-Robots-Tag"] = "noindex"
        response.headers['Cache-Control']='no-cache'
        return response


if __name__ == "__main__":
    socketio.run(app)
