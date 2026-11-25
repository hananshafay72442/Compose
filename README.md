# Compose
A Collaborative Workspace for Project groups, Students, Teachers and many more.

## Deploy to Render

1. Create a **Web Service** linked to Compose's `main` branch and select **Docker** as the runtime. Leave the root directory and Docker Command blank. The Dockerfile is at `./Dockerfile`.
2. Add `SECRET_KEY` and the TiDB values `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, and `DB_NAME` under **Environment**. Use a random, stable secret for the service. Set `DB_CA_PATH` if your database requires a specific CA file. The image includes `certs/isrgrootx1.pem`.
3. Set the health check path to `/api/health` and deploy. The container applies database migrations before starting the web server, so the database and migration permissions must be ready on first start.

The image serves React, the API, and Socket.IO on the same hostname. It also starts the reminder worker. To enable device notifications, set the [VAPID environment variables](docs/EVENTS_AND_NOTIFICATIONS.md#background-reminders-and-browser-alerts) and enable notifications from Settings on each device. For reminders while every tab is closed, run the worker on an always-on service. Render Free suspends the web container and its worker when the service is idle.
