#!/bin/bash
set -e
cd /app/backend
export COLLAB_INTERNAL_SECRET="${COLLAB_INTERNAL_SECRET:-$(python -c 'import secrets; print(secrets.token_hex(32))')}"
flask --app wsgi db upgrade
export COMPOSE_REMINDER_WORKER_ACTIVE=false
if [[ "${RUN_BACKGROUND_WORKERS:-true}" != "false" ]]; then
    export COMPOSE_REMINDER_WORKER_ACTIVE=true
fi
pids=()
cleanup(){ trap - TERM INT EXIT; for pid in "${pids[@]}"; do kill -TERM "$pid" 2>/dev/null || true; done; wait || true; }
trap cleanup TERM INT EXIT
gunicorn --bind 127.0.0.1:5000 --workers 1 --threads "${COMPOSE_WEB_THREADS:-48}" --access-logfile - wsgi:app & pids+=($!)
node /app/collaboration/server.mjs & pids+=($!)
if [[ "${RUN_BACKGROUND_WORKERS:-true}" != "false" ]]; then
    if [[ "${COMPOSE_COMBINED_WORKERS:-true}" == "true" ]]; then
        flask --app wsgi background-workers & pids+=($!)
    else
        flask --app wsgi reminders-worker & pids+=($!)
        flask --app wsgi moellim-worker & pids+=($!)
        flask --app wsgi email-worker & pids+=($!)
    fi
fi
node /app/collaboration/gateway.mjs & pids+=($!)
wait -n "${pids[@]}"
