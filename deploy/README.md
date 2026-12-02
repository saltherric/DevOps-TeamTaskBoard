# Deploy (AWS EC2)

| Item | Value |
|---|---|
| Provider / region | AWS EC2, **ap-southeast-2 (Sydney)**. The Free plan account is locked to one region. |
| Instance | `t3.small` (2 vCPU, 2 GB RAM) + 2 GB swap, 30 GB gp3, Ubuntu 24.04 LTS (x86_64) |
| Public IP | Elastic IP `54.206.138.159` |
| App URLs | `http://54.206.138.159:3001/health` · `:3002/health` · `:3003/health` |
| Login | `ssh -i ~/.ssh/ttb_deploy ubuntu@54.206.138.159` |

## Firewall (AWS security group `ttb-sg`)

| Port | Open to | Why |
|---|---|---|
| 22 | anywhere | SSH; key-only auth. GitHub Actions deploys from changing IPs |
| 3001–3003 | anywhere | the 3 services |
| 3000 | anywhere | Grafana (Phase 6) |
| 5432 | **closed** | databases are only reachable on the Docker network; compose publishes no DB ports |

## One-time server setup (already done)

1. Docker Engine + compose plugin from Docker's apt repository; `ubuntu` user in the `docker` group.
2. Docker log rotation (`/etc/docker/daemon.json`: json-file, 10 MB × 3).
3. 2 GB swap file, `vm.swappiness=10`.
4. `~/team-task-board/docker-compose.yml` = `deploy/docker-compose.prod.yml` (images only, no `build:`).
5. `~/team-task-board/.env`, mode 600, generated **on the VM** with `openssl rand`:
   `POSTGRES_USER`, `POSTGRES_PASSWORD`, `JWT_SECRET`, `LOG_LEVEL`. These values never leave the server.

## How a commit reaches production

1. A PR merges to `main`, then `test` ×3 → `e2e` → `build-push` ×3 pushes `iamsansan/<service>:latest` and `:<sha>`.
2. `deploy` connects over SSH (secrets `VM_HOST`, `VM_USER`, `SSH_KEY`), downloads `deploy/docker-compose.prod.yml`
   from that exact commit, then runs `IMAGE_TAG=<sha> docker compose pull && docker compose up -d`.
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
