# Progress
## Phase 0 — Repo skeleton      [x]
- [x] Environment check (see below)
- [x] Branch `chore/repo-setup`, folder tree, README, .env.example, per-service .dockerignore
- [x] `.gitignore` / `.gitattributes` (LF line endings)
- [x] `docker run --rm hello-world` ✅ · `gh auth status` ✅ (Haysansan)
- [x] Git identity set by Haysan (Haysansan <haysan.eang@gmail.com>)
- [x] PR #1 opened and merged (after saltherric removed the placeholder required checks)
## Phase 1 — Services alone     [x] user [x] task [x] notification
- [x] user-service: Prisma schema + init migration, all endpoints, JWT, metrics, logs; `npm test` 19/19; curl flow OK (PR #2 merged)
- [x] task-service: all endpoints incl. due-soon, membership check, assign→notify with rollback, 503 + error log; `npm test` 19/19; curl OK with user-service up/down (PR #3 merged)
- [x] notification-service: endpoints, reminder job (cron + `POST /jobs/reminders/run`), dedupe, `reminders_sent_total`; `npm test` 13/13; curl OK
## Phase 2 — Connected          [x]
- [x] Check (2026-12-02, all 3 services local): assign task 1 → Bob has an `assigned` notification; reminders run → 1 sent, rerun → 1 skipped; one X-Request-Id traced across user/task/notification logs; user-service down → 503 + error log
## Phase 3 — Containerized      [x]
- [x] Dockerfile + entrypoint per service, `docker-compose.yml` (6 containers, named volumes, pg_isready healthchecks), Postman collection
- [x] Check (2026-12-02): fresh clone, no .env → `docker compose up --build -d` → 6/6 healthy → newman 36 requests, 55/55 assertions ✅; 503 demo in Docker: one clean error log ✅
## Phase 4 — CI/CD              [x]
- [x] Workflow `ci-cd.yml` (test ×3 → e2e → build-push ×3 → deploy); PR #6 checks green (test ×3, e2e)
- [x] Check: PR #6 merged → run 46852939347: 8/8 jobs green; Docker Hub tags `latest` + `a04cb8945788` on all 3 images
## Phase 5 — Cloud deploy       [x]
- [x] AWS EC2 t3.small, Sydney, Ubuntu 24.04, Elastic IP 54.206.138.159, SG ports 22/3001-3003/3000
- [x] Docker + compose, swap, log rotation, prod compose + VM-generated .env
- [x] Check: `curl http://54.206.138.159:3001/health` from laptop ✅; newman vs VM 55/55 ✅; 5432 closed ✅
- [x] Deploy secrets set; PR #7 merge → run 46859897420: 8/8 green, VM runs images tagged a91d6a6 ✅
## Phase 6 — Observability      [x]
- [x] `docker-compose.monitoring.yml` (Prometheus, Loki, Promtail, Grafana, cAdvisor) + `observability/` configs + provisioned dashboard (16 panels)
- [x] Local check: 3× newman load → req/s, p95, reminders, CPU, memory all have data; `user-service` stop → up=0, Loki `| json | requestId="grafana-demo-503"` shows task-service `dependency failed target=user-service` + 503
- [x] PR #8 merged → run 46864849035 8/8 green; VM runs 11 containers (1.0 GiB RAM used + swap); Grafana public (anonymous), 9090/3100 blocked; `HOST=54.206.138.159 scripts/demo.sh` passes; Loki on VM has logs from all 3 services and the demo-503 `dependency failed` trace
## Phase 7 — Demo + docs        [x]
- [x] `scripts/demo.sh` (curl, local or `HOST=<vm>`), rehearsed on both
- [x] Demo rehearsed by Haysan on the VM with `PAUSE=1` (all 10 steps OK, 503 + recovery); screenshots taken
- [x] README final pass, `docs/architecture.md` + `architecture.mmd` + `architecture.png`, `docs/REPORT.md` (~2,500 words + cheat sheet)
- [x] Screenshots: 15 images in `docs/screenshots/` (Grafana, Loki trace, demo terminal, VM `compose ps`, Actions run, Docker Hub) inserted into REPORT.md; no placeholders left
## Definition of Done
- [x] 3 services, each with its own Postgres
- [x] All spec endpoints work and are tested (59 unit tests, 62 Postman assertions)
- [x] All 3 inter-service calls work (assign → notification, reminders → task + user)
- [x] `docker compose up` works from a fresh clone (no .env)
- [x] CI tests PRs and pushes 3 images on merge (`latest` + SHA)
- [x] Deployed on VM with public URL (http://54.206.138.159:3001/health)
- [x] Grafana shows availability, rate, latency, CPU, memory
- [x] Loki has logs from all services; 503 error trace rehearsed (locally and on the VM)
- [x] Postman collection in repo
- [x] Report links ready, screenshots in place
## Extra — HTTPS gateway         [x]
- [x] Caddy gateway (`deploy/Caddyfile`, `deploy/docker-compose.gateway.yml`), Grafana under `/grafana`, VM ports bound to 127.0.0.1
- [x] Local check: routes, /metrics 404, HTTP→HTTPS 308, Grafana assets, newman direct 55/55 and via gateway 54/54, demo.sh via gateway
- [x] Deployed (PR #13): Let's Encrypt certificate valid, newman 54/54 and demo.sh pass via HTTPS; security group now only 22/80/443
## Extra — Web frontend        [x]
- [x] user-service team lookup endpoints for the frontend: `GET /teams`, `GET /teams/:id/members`, add member by email (PR #15)
- [x] TeamTask frontend by Hong Layeang (`services/frontend/`, nginx image `iamsansan/frontend`); gateway serves it at `/`, CI builds and pushes it as the 4th image (PR #16)
- [x] Pre-merge check (2026-12-08): isolated local stack 8/8 healthy, newman direct 62/62 and via gateway 61/61, 503 demo + recovery OK, frontend survives a restart while user-service is down
- [x] Merge run 48109979436: 9/9 jobs green; https://teamtaskboard.duckdns.org/ serves TeamTask, API + Grafana unchanged, `/metrics` still 404
- [ ] Frontend follow-up: task summary on each team card, rename/delete team (leads), edit task, notification opens its task; new routes `PATCH`/`DELETE /teams/:id`, `PATCH /tasks/:id` (PR #18)
- [x] Docs: REPORT.md, architecture diagram (frontend + build-push ×4)
## Environment check (2026-12-02)
- ⚠️ node v26.14.0 locally — Haysan approved keeping it; Docker images and CI pin Node 20 · ✅ npm 11.21.3
- ✅ git 2.56.1 · ✅ gh 2.106.0, logged in as Haysansan (repo, workflow scopes)
- ✅ docker 29.9.2 · ✅ compose v5.6.1 · ✅ docker info
- ✅ git identity Haysansan / haysan.eang@gmail.com (fixed by Haysan; was a placeholder)
- ✅ remote → saltherric/DevOps-TeamTaskBoard · ✅ viewerPermission WRITE
## Existing repo state
- `origin/main` has one commit (`initial commit` by teammate Visal KONG) containing an empty `text.txt`.
- Empty `text.txt` removed (Haysan approved).
- `.gitignore` and `.gitattributes` added in Phase 0; local editor/tooling config is gitignored.
- No application code yet; no existing `.gitignore` to merge.
## Blockers / needs Haysan
- (resolved) `main` ruleset required placeholder checks `build`/`test`/`lint`; saltherric removed them, then (2026-12-02) added the real ones: `test (user-service)`, `test (task-service)`, `test (notification-service)`, `e2e (compose + newman)`.
## Links
- Repo: https://github.com/saltherric/DevOps-TeamTaskBoard | Docker Hub: https://hub.docker.com/u/iamsansan | App (TeamTask frontend): https://teamtaskboard.duckdns.org/ | Grafana: https://teamtaskboard.duckdns.org/grafana/
