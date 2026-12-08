# Deploy (AWS EC2)

| Item | Value |
|---|---|
| Provider / region | AWS EC2, **ap-southeast-2 (Sydney)**. The Free plan account is locked to one region. |
| Instance | `t3.small` (2 vCPU, 2 GB RAM) + 2 GB swap, 30 GB gp3, Ubuntu 24.04 LTS (x86_64) |
| Public IP | Elastic IP `54.206.138.159` |
| Hostname | `teamtaskboard.duckdns.org` (free DuckDNS name pointing at the Elastic IP) |
| App URLs | `https://teamtaskboard.duckdns.org/` (frontend) · `/user/health` · `/task/health` · `/notification/health` |
| Grafana | `https://teamtaskboard.duckdns.org/grafana/` (anonymous read-only; admin password is `GRAFANA_ADMIN_PASSWORD` in the VM's `.env`) |
| Login | `ssh -i ~/.ssh/ttb_deploy ubuntu@54.206.138.159` |

## Firewall (AWS security group `ttb-sg`)

| Port | Open to | Why |
|---|---|---|
| 22 | anywhere | SSH; key-only auth. GitHub Actions deploys from changing IPs |
| 80, 443 | anywhere | Caddy HTTPS gateway (80 is needed for Let's Encrypt and redirects to 443) |
| 3000–3003, 9090, 3100 | **closed** | services, Grafana, Prometheus and Loki are bound to `127.0.0.1` on the VM; the public way in is the gateway |
| 5432 | **closed** | databases are only reachable on the Docker network; compose publishes no DB ports |

## One-time server setup (already done)

1. Docker Engine + compose plugin from Docker's apt repository; `ubuntu` user in the `docker` group.
2. Docker log rotation (`/etc/docker/daemon.json`: json-file, 10 MB × 3).
3. 2 GB swap file, `vm.swappiness=10`.
4. `~/team-task-board/docker-compose.yml` = `deploy/docker-compose.prod.yml` (images only, no `build:`), plus
   `docker-compose.monitoring.yml` and `observability/` (refreshed by every deploy).
5. `~/team-task-board/.env`, mode 600, generated **on the VM** with `openssl rand`:
   `POSTGRES_USER`, `POSTGRES_PASSWORD`, `JWT_SECRET`, `LOG_LEVEL`, `GRAFANA_ADMIN_PASSWORD`. These values never leave the server.
   It also sets `COMPOSE_FILE=docker-compose.yml:docker-compose.monitoring.yml:deploy/docker-compose.gateway.yml` (every
   `docker compose` command includes monitoring and the gateway), `DOMAIN=teamtaskboard.duckdns.org`,
   `GRAFANA_ROOT_URL=https://teamtaskboard.duckdns.org/grafana/`, `GRAFANA_SUB_PATH=true` and `MONITORING_BIND=127.0.0.1`.

## HTTPS gateway (Caddy)

`deploy/Caddyfile` + `deploy/docker-compose.gateway.yml`. Caddy gets and renews the Let's Encrypt certificate for
`$DOMAIN` automatically (stored in the `caddy-data` volume), redirects HTTP to HTTPS, and routes:

| Path | Goes to |
|---|---|
| `/user/…` | user-service:3001 (prefix removed, e.g. `/user/auth/login` → `/auth/login`) |
| `/task/…` | task-service:3002 |
| `/notification/…` | notification-service:3003 |
| `/grafana/…` | grafana:3000 (served under `/grafana`) |
| any `…/metrics` | 404 (internal only) |
| `/` | TeamTask frontend |

Postman against production: `npx newman run postman/team-task-board.postman_collection.json --env-var userUrl=https://teamtaskboard.duckdns.org/user --env-var taskUrl=https://teamtaskboard.duckdns.org/task --env-var notifUrl=https://teamtaskboard.duckdns.org/notification --env-var metricsPublic=false`

## How a commit reaches production

1. A PR merges to `main`, then `test` ×3 → `e2e` → `build-push` ×4 pushes the three API images and `iamsansan/frontend` with `:latest` and `:<sha>` tags.
2. `deploy` connects over SSH (secrets `VM_HOST`, `VM_USER`, `SSH_KEY`), downloads that exact commit's
   `deploy/docker-compose.prod.yml`, `docker-compose.monitoring.yml` and `observability/`, then runs
   `IMAGE_TAG=<sha> docker compose pull && docker compose up -d` and restarts the monitoring containers.
3. Each service runs `prisma migrate deploy` on start, so schema changes ship with the image.

Rollback: `ssh` in, then `cd ~/team-task-board && IMAGE_TAG=<older sha> docker compose up -d`.

## Manual operations

```bash
cd ~/team-task-board
docker compose ps                       # status
docker compose logs -f task-service     # logs
docker compose stop user-service        # 503 demo
docker compose start user-service
```
