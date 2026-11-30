# Local setup

Prerequisites: Python 3.12, Node.js 24, npm, and a MySQL-compatible database (Compose uses TiDB in production).

1. Create and activate a Python virtual environment.
2. Install `backend/requirements.txt`.
3. Copy `backend/.env.example` to `backend/.env` and set a stable `SECRET_KEY` plus `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, and `DB_NAME`. Never commit credentials. TiDB commonly uses port 4000; use the values for your database.
4. Configure a CA file through `DB_CA_PATH` when required. Remote connections verify certificates and hostnames.
5. From `backend`, apply migrations with `flask --app wsgi db upgrade`.
6. Install frontend dependencies with `npm ci` from `frontend`. Install collaboration dependencies with `npm install` from `collaboration`.
7. Build the collaboration client with `npm run build:client` from `collaboration`, then run the frontend's development script.

The root Dockerfile builds the frontend and collaboration client and starts the combined service. Use Docker for the production-style gateway and live-document server; a standalone Flask process does not provide the entire deployment.

Keep `PUBLIC_APP_URL` aligned with your origin. HTTP local development should not enable secure-only cookies; HTTPS deployments should. See [deployment](operations/deployment.md) for production configuration.
