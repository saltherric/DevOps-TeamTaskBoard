# Team Task Board

A small task board for teams, built as three Node.js microservices to show a complete
DevOps workflow: Docker, CI/CD with GitHub Actions, cloud deploy, and observability.

| Service | Port | Database | Owns |
|---|---|---|---|
| user-service | 3001 | user_db | users, teams, membership, JWT auth |
| task-service | 3002 | task_db | tasks and status |
| notification-service | 3003 | notification_db | notifications and hourly reminders |

Monitoring: Prometheus `9090` · Grafana `3000` · Loki `3100`.

## Repo layout

```
services/                 user-service, task-service, notification-service
observability/            Prometheus, Promtail, Grafana provisioning + dashboards
.github/workflows/        CI/CD pipeline
postman/                  API collection for the demo flow
docs/                     architecture, progress, decisions, report
```

## Run locally

Needs Docker Desktop (Engine running). No `.env` is required for local use: Compose has dev defaults.

```bash
git clone https://github.com/saltherric/DevOps-Project-.git && cd DevOps-Project-
docker compose up --build -d        # 3 services + 3 Postgres, migrations run on start
docker compose ps                   # wait until all 6 are "healthy"
npx newman run postman/team-task-board.postman_collection.json   # full demo flow, 55 assertions
```

To override settings (JWT secret, DB password, reminder schedule), copy `.env.example` to `.env`
and edit it. Stop with `docker compose down` (add `-v` to also delete the databases).

Run one service's unit tests: `cd services/task-service && npm ci && npm test`.

### Environment variables

| Variable | Used by | Default (Compose) |
|---|---|---|
| `JWT_SECRET` | all | `dev-secret-change-me` (set a real one in production) |
| `DATABASE_URL` | each service, its own DB | `postgresql://postgres:postgres@<svc>-db:5432/<svc>_db` |
| `USER_SERVICE_URL` / `TASK_SERVICE_URL` / `NOTIFICATION_SERVICE_URL` | callers | `http://<service>:<port>` |
| `POSTGRES_USER` / `POSTGRES_PASSWORD` | Postgres + services | `postgres` / `postgres` |
| `REMINDER_CRON` / `REMINDER_WINDOW_HOURS` | notification | `0 * * * *` / `24` |
| `LOG_LEVEL` | all | `info` |
| `HTTP_TIMEOUT_MS` | task, notification | `3000` |
| `DOCKERHUB_USERNAME` / `IMAGE_TAG` | compose image names | `iamsansan` / `latest` |

### Demo: dependency failure

```bash
docker compose stop user-service
# PATCH /tasks/:id/assign now returns 503 {"error":"user-service unavailable"}
docker compose logs task-service | grep '"level":"error"'   # one line: dependency failed, target user-service, requestId
docker compose start user-service
```

## Links

- Repo: https://github.com/saltherric/DevOps-Project-
- Docker Hub: `iamsansan/user-service`, `iamsansan/task-service`, `iamsansan/notification-service`
- Deployed VM (AWS EC2, Sydney): http://54.206.138.159:3001/health · `:3002` · `:3003` (see `deploy/README.md`)
- Grafana: _TBD_
