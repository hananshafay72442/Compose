FROM node:24-bookworm-slim AS collaboration
WORKDIR /app/collaboration
COPY collaboration/package.json ./
RUN npm install --no-audit --no-fund
COPY collaboration/ ./
RUN mkdir -p /app/frontend/public && npm run build:client

FROM node:24-bookworm-slim AS frontend
WORKDIR /app/frontend

COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --include=dev
COPY frontend/ ./
COPY --from=collaboration /app/frontend/public/compose-collaboration.js ./public/compose-collaboration.js
RUN npm run build && node scripts/compress-assets.mjs

FROM python:3.12-slim-bookworm
ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    DB_CA_PATH=/etc/ssl/certs/ca-certificates.crt
WORKDIR /app/backend

COPY backend/requirements.txt ./
RUN apt-get update && apt-get install -y --no-install-recommends libstdc++6 libatomic1 && rm -rf /var/lib/apt/lists/*
RUN pip install --no-cache-dir -r requirements.txt

RUN useradd --create-home compose && install -d -o compose -g compose /app/backend/instance
COPY backend/app/ ./app/
COPY backend/migrations/ ./migrations/
COPY backend/certs/ ./certs/
COPY backend/wsgi.py ./
COPY --from=frontend /app/frontend/dist/ ./frontend_dist/

COPY --from=collaboration /usr/local/bin/node /usr/local/bin/node
COPY --from=collaboration /app/collaboration /app/collaboration
USER compose
EXPOSE 10000
CMD ["/bin/bash", "/app/collaboration/start.sh"]
