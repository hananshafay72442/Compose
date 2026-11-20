FROM node:24-bookworm-slim AS frontend
WORKDIR /app/frontend

COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --include=dev
COPY frontend/ ./
RUN npm run build

FROM python:3.12-slim-bookworm
ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    DB_CA_PATH=/etc/ssl/certs/ca-certificates.crt
WORKDIR /app/backend

COPY backend/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

RUN useradd --create-home compose && install -d -o compose -g compose /app/backend/instance
COPY backend/app/ ./app/
COPY backend/migrations/ ./migrations/
COPY backend/certs/ ./certs/
COPY backend/wsgi.py ./
COPY --from=frontend /app/frontend/dist/ ./frontend_dist/

USER compose
EXPOSE 10000
CMD ["sh", "-c", "flask --app wsgi db upgrade && exec gunicorn --bind 0.0.0.0:${PORT:-10000} --workers 1 --threads 8 --access-logfile - wsgi:app"]
