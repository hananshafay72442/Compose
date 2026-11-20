import os
from pathlib import Path

from flask import abort, send_from_directory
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
if (frontend_dist / "index.html").is_file():
    @app.get("/")
    @app.get("/<path:path>")
    def frontend(path=""):
        prefix = path.split("/", 1)[0]
        if prefix in {"api", "socket.io", "static"} or any(part.startswith(".") for part in path.split("/")):
            abort(404)
        if path:
            try:
                return send_from_directory(frontend_dist, path)
            except NotFound:
                if prefix == "assets" or Path(path).suffix:
                    raise
        # React Router handles direct visits to routes like /dashboard/rooms.
        return send_from_directory(frontend_dist, "index.html")


if __name__ == "__main__":
    socketio.run(app)
