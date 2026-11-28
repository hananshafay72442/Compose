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

if os.environ.get("RENDER") == "true":
    app.wsgi_app = ProxyFix(app.wsgi_app, x_proto=1)


@app.get("/api/health")
def health():
    return {"status": "ok"}


frontend_dist = Path(__file__).resolve().parent / "frontend_dist"
FINGERPRINT = re.compile(r'-[A-Za-z0-9_-]{8,}\.[A-Za-z0-9]+$')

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
                if prefix == "assets" or Path(path).suffix:
                    raise
        response=send_from_directory(frontend_dist, "index.html")
        response.headers['Cache-Control']='no-cache'
        return response


if __name__ == "__main__":
    socketio.run(app)
