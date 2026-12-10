# Local setup

Use Python 3.12, Node.js 24, npm and a development MySQL-compatible database. The commands below use a Unix shell and start at the repository root.

## API and database

```sh
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install -r backend/requirements.txt
cp backend/.env.example backend/.env
```

Set a stable local `SECRET_KEY` and configure `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD` and `DB_NAME` in `backend/.env`. Set `DB_CA_PATH` if your database requires a CA. Keep `PUBLIC_APP_URL` aligned with the URL used in the browser. For local HTTP, set `FLASK_SESSION_COOKIE_SECURE=false`. Keep credentials out of Git.

```sh
cd backend
flask --app wsgi start-dev
```

That command applies migrations, checks database readiness and starts the local Socket.IO server. The API and Socket.IO proxy target in Vite is port 5000.

## Frontend

In another terminal, from the repository root:

```sh
(cd collaboration && npm install && npm run build:client)
cd frontend
npm ci
npm run dev
```

Open the URL printed by Vite. Use the [Docker deployment guide](operations/deployment.md) for the full stack, including the collaboration server and background workers. A local registration or password recovery flow requires [account email configuration](operations/security-and-recovery.md#account-email-via-resend). Use [the testing guide](testing/README.md) for disposable fixtures.

[Architecture](architecture.md) · [Features](features/README.md)
