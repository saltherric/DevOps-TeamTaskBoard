# Team Task Board

A small task board for teams, built with a web frontend and three Node.js microservices to show a complete
DevOps workflow: Docker, CI/CD with GitHub Actions, cloud deploy, and observability.

| Service | Port | Database | Owns |
|---|---|---|---|
| user-service | 3001 | user_db | users, teams, membership, JWT auth |
| task-service | 3002 | task_db | tasks and status |
| notification-service | 3003 | notification_db | notifications and hourly reminders |

Monitoring: Prometheus `9090` · Grafana `3000` · Loki `3100`.

**Live:** https://teamtaskboard.duckdns.org/ · API e.g. https://teamtaskboard.duckdns.org/user/health · Grafana https://teamtaskboard.duckdns.org/grafana/ (AWS EC2, Sydney)

![Architecture](docs/architecture.png)

Each service writes only to its own Postgres database and calls the others over REST:
task → user (membership check), task → notification (after an assign), notification → task + user (hourly reminders).
See [docs/architecture.md](docs/architecture.md) for the request flows.

## Repo layout

```
services/                 user-service, task-service, notification-service (src/, tests/, prisma/, Dockerfile)
services/frontend/        TeamTask web app (HTML, CSS, JS, nginx container)
observability/            Prometheus, Loki, Promtail config + Grafana provisioning and dashboard
deploy/                   production compose file and VM notes
.github/workflows/        CI/CD pipeline (test → e2e → build-push → deploy)
postman/                  API collection for the full demo flow
scripts/demo.sh           curl demo, local or against the VM
docs/                     architecture, report, decisions log, progress
```

## Run locally

Needs Docker Desktop (Engine running). No `.env` is required for local use: Compose has dev defaults.

```bash
git clone https://github.com/saltherric/DevOps-TeamTaskBoard.git && cd DevOps-TeamTaskBoard
docker compose up --build -d        # frontend + 3 API services + 3 Postgres, migrations run on start
docker compose ps                   # wait until all 7 are "healthy"
npx newman run postman/team-task-board.postman_collection.json   # full demo flow, 55 assertions
```

Open the frontend at http://localhost:8080. It uses the local API services through the frontend's nginx proxy.
For a no-Docker frontend dev server (with the backend stack running), run `node services/frontend/dev-server.cjs`
and open http://localhost:5173.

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

### Monitoring (Prometheus, Grafana, Loki, Promtail, cAdvisor)

```bash
docker compose -f docker-compose.yml -f docker-compose.monitoring.yml up -d --build
```

| Tool | URL | Notes |
|---|---|---|
| Grafana | http://localhost:3000 | opens the **Team Task Board** dashboard; anonymous read-only, admin `admin`/`admin` locally |
| Prometheus | http://localhost:9090 | scrapes the 3 services' `/metrics` and cAdvisor |
| Loki | http://localhost:3100 | logs from every container, labels `service` and `level` |

Dashboard panels: service UP/DOWN, requests/s, 5xx error ratio, reminders sent, request rate and p95 latency per
service, 5xx rate, requests by route/status, CPU and memory per container, error logs per minute, and a log panel
filtered by the `requestId`, `service` and `level` variables.

Find one request across services in Grafana → Explore → Loki:
`{service=~"user-service|task-service|notification-service"} | json | requestId="<id>"`

### Demo script

```bash
bash scripts/demo.sh                                # local stack
PAUSE=1 BASE=https://teamtaskboard.duckdns.org bash scripts/demo.sh   # production via HTTPS, pausing between steps
```

Registers 2 users → team → task due in 1 h → assign → `assigned` notification → reminder job (and its dedupe) →
done → ~20 s of traffic for Grafana → stops user-service (503 + one error log) → restarts it and checks recovery.
Run it from Git Bash on Windows.

### Demo: dependency failure

```bash
docker compose stop user-service
# PATCH /tasks/:id/assign now returns 503 {"error":"user-service unavailable"}
docker compose logs task-service | grep '"level":"error"'   # one line: dependency failed, target user-service, requestId
docker compose start user-service
```

## CI/CD

`.github/workflows/ci-cd.yml`, on every PR and push to `main`:

1. **test**: matrix over the 3 API services, `npm ci`, `prisma validate`, Jest + Supertest (Prisma and other services mocked)
2. **e2e**: `docker compose up --build --wait`, frontend gateway checks, then the Postman collection with newman
3. **build-push** (main only): the 3 API images and frontend image with `:latest` and `:<commit sha>` tags to Docker Hub
4. **deploy** (main only): SSH to the VM, fetch that commit's compose + observability files, `IMAGE_TAG=<sha> docker compose pull && up -d`

`main` is protected: PRs only, and the 3 `test` jobs plus `e2e` must pass before merging.

Secrets: `DOCKERHUB_USERNAME`, `DOCKERHUB_TOKEN`, `VM_HOST`, `VM_USER`, `SSH_KEY`. Deploy details: [deploy/README.md](deploy/README.md).

## Docs

- [docs/REPORT.md](docs/REPORT.md): project report
- [docs/architecture.md](docs/architecture.md): diagram and request flows
- [docs/DECISIONS.md](docs/DECISIONS.md): every technical decision and problem, with reasons
- [docs/PROGRESS.md](docs/PROGRESS.md): phase checklist and check results

## Links

- Repo: https://github.com/saltherric/DevOps-TeamTaskBoard
- Docker Hub: [iamsansan/user-service](https://hub.docker.com/r/iamsansan/user-service) · [iamsansan/task-service](https://hub.docker.com/r/iamsansan/task-service) · [iamsansan/notification-service](https://hub.docker.com/r/iamsansan/notification-service)
- CI runs: https://github.com/saltherric/DevOps-TeamTaskBoard/actions
- Production (AWS EC2, Sydney, HTTPS gateway): https://teamtaskboard.duckdns.org/ with `/user/…`, `/task/…`, `/notification/…` (see `deploy/README.md`)
- Grafana: https://teamtaskboard.duckdns.org/grafana/ (anonymous read-only)
