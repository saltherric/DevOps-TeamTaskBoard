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

> Filled in during Phase 3 (Docker Compose).

```bash
cp .env.example .env      # then edit values
docker compose up --build -d
```

## Links

- Repo: https://github.com/saltherric/DevOps-Project-
- Docker Hub: `iamsansan/user-service`, `iamsansan/task-service`, `iamsansan/notification-service`
- Deployed VM: _TBD_
- Grafana: _TBD_
