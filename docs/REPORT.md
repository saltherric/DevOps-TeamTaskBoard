# Team Task Board — DevOps Project Report

**Repository:** https://github.com/saltherric/DevOps-TeamTaskBoard · **Web app:** https://teamtaskboard.duckdns.org/ · **Live API:** https://teamtaskboard.duckdns.org/user/health ·
**Grafana:** https://teamtaskboard.duckdns.org/grafana/ · **Images:** https://hub.docker.com/u/iamsansan

## 1. Problem and users

Small teams, such as student project groups or a few people in a club, often track work in a group chat. Tasks get
lost, nobody knows who owns what, and deadlines are remembered too late. Team Task Board is a small web API that
fixes the basics: a team lead creates a team, adds members, creates tasks with a due date and assigns them. The
assignee gets a notification when a task is assigned and a reminder when the deadline is less than 24 hours away.
People use it through a small web app, TeamTask, or directly through the REST API.

The users are team leads, who create teams and assign work, and team members, who see their notifications and move
tasks from `todo` to `doing` to `done`. The course grades the DevOps workflow more than features, so we kept the
application small and spent most of the effort on making the delivery pipeline complete.

## 2. Solution overview

**MVP features (all built and tested):**
- Register and log in with a JWT; view a user's public profile.
- Create a team (the creator becomes its lead), add members by user id or email, list your teams and a team's
  members, and check membership.
- Create, list, filter, assign, update and delete tasks; list tasks due soon.
- Notifications: an `assigned` notification on every assignment, an hourly `reminder` job that never sends the same
  task twice, and "mark as read".
- Health and Prometheus metrics endpoints on every service; JSON logs with a request id.
- A web frontend, TeamTask: register and log in, create teams and add members by email, a three-column task
  board (`todo`, `doing`, `done`), notifications, and a button that runs the reminder job.

**Left out (stretch goals), and why:** email or push delivery (notifications are stored and read through the API), editing
or deleting teams, and Kubernetes. One VM with Docker Compose is enough for three small
services and is much easier to explain and debug in six weeks. The web frontend also started as a stretch goal; it
was added in the final iteration, once the pipeline was complete, through the same pull-request process.

## 3. Architecture

![Architecture](architecture.png)

The system has three Node.js services. Each has **its own PostgreSQL 16 database** and writes only to it:

| Service | Port | Database | Owns |
|---|---|---|---|
| user-service | 3001 | user_db | users, teams, team members, JWT login |
| task-service | 3002 | task_db | tasks and their status |
| notification-service | 3003 | notification_db | notifications and the hourly reminder job |
| frontend | 8080 (local only) | none | the TeamTask web app, served by nginx |

**Why microservices with one database each?** Each service can be built, tested, deployed and restarted on its own,
and a schema change in one database cannot break another service. It also makes the failure demo meaningful: when
user-service stops, the other two keep running and answer with a clear error instead of crashing. The cost is that
data owned by another service must be fetched over HTTP, which is why there are three service-to-service calls:

1. **Task → User:** `GET /teams/:id/members/:userId` checks membership before a task is created, read or assigned.
2. **Task → Notification:** `POST /notifications` after every assignment.
3. **Notification → Task and User:** `GET /tasks/due-soon?hours=24` and `GET /users/:id` for the reminder job.

Service URLs come from environment variables (`USER_SERVICE_URL` and so on). Every internal call forwards the
caller's `Authorization` header and an `X-Request-Id`. The first service creates the id if the client did not send
one, so a single request can be followed through all three services' logs.

**Assign flow.** task-service checks that both the caller and the assignee are team members, saves the assignee,
then calls notification-service. If the notification call fails, task-service rolls the assignee back and returns
`503`. This means a task is never "assigned but never notified".

**Web frontend.** TeamTask is a single-page app in plain HTML, CSS and JavaScript modules, with no build step. It
owns no data: it calls the three services through relative paths (`/user/…`, `/task/…`, `/notification/…`) and
keeps the JWT in the browser. Locally its nginx container forwards those paths to the services; in production the
Caddy gateway does the same, so the same files work in both places. To list a user's teams and a team's members it
needed two read endpoints in user-service, `GET /teams` and `GET /teams/:id/members`.

**Reminder flow.** Every hour (node-cron `0 * * * *`, or on demand through `POST /jobs/reminders/run`),
notification-service signs a short-lived service JWT. It asks task-service for unfinished, assigned tasks due in the
next 24 hours, skips tasks that already have a reminder, looks up each assignee's name in user-service, saves one
`reminder` per task and increments the `reminders_sent_total` metric.

## 4. Tech stack and why

| Tool | Why we chose it | Alternative it beat |
|---|---|---|
| Node.js 20 + Express | Small, well known, fast to write REST APIs; Node 20 in every image and CI job | Spring Boot (heavier for 3 tiny services) |
| PostgreSQL 16 (one per service) | Reliable, free, official Docker image with `pg_isready` for health checks | One shared database (couples the services) |
| Prisma 6.19 | Schema file + migrations in Git, `migrate deploy` on start | Raw SQL; Prisma 8 (still a release candidate) |
| JWT + bcrypt | Stateless auth that every service can verify with one shared secret | Server-side sessions (need shared storage) |
| axios | Simple HTTP client with timeouts | node-fetch |
| node-cron | In-process hourly job, no extra container | A separate scheduler service |
| Jest + Supertest | Test the Express app without opening a port; easy mocks | Mocha + Chai |
| Docker + Compose | Same stack on laptop, CI and VM | Kubernetes (too much for one VM) |
| Caddy (HTTPS gateway) | One public address, automatic Let's Encrypt certificates, a short config | nginx + certbot (more moving parts) |
| DuckDNS | Free hostname pointing at the VM, needed for a real certificate | A paid domain |
| GitHub Actions | Built into the repo, free for public repos, matrix builds | Jenkins (needs its own server) |
| Docker Hub | Free public registry, simple login action | GitHub Container Registry |
| AWS EC2 | Free plan with $100 credit was available to us | DigitalOcean, GCP (no working credits) |
| prom-client + Prometheus | Standard metrics format, pull model | Pushing metrics to a SaaS |
| Winston (JSON) + Loki + Promtail | Structured logs searchable by `requestId`, light on memory | ELK (too heavy for 2 GB RAM) |
| Grafana + cAdvisor | One place for metrics and logs; per-container CPU and memory | Separate tools per signal |
| Postman + newman | The same collection runs by hand and in CI | Hand-written curl tests only |
| Plain HTML/CSS/JS + nginx (frontend) | No build step or framework to learn; nginx serves the files and forwards API paths | React + Vite (a build toolchain for a few screens) |

## 5. How we built it (process)

We worked in phases, and a phase only started after the previous phase's check passed. Every change went through a
branch and a pull request (`feature/…`, `chore/…`, `ci/…`, `obs/…`), with short Conventional Commit messages and a
squash merge. `main` was always deployable.

| Phase | What it proved | Check result |
|---|---|---|
| 0 Repo skeleton | Folder layout, `.gitignore`, `.env.example`, commit hook | PR #1 merged |
| 1 Services alone | Each service works on its own database | Unit tests 19 + 19 + 13 pass; curl flows OK |
| 2 Connected | The three calls, 503 handling, request ids | Assign creates an `assigned` notification |
| 3 Containerized | Fresh clone runs with one command | 6/6 containers healthy; newman 55/55 assertions |
| 4 CI/CD | A merge builds and publishes images | 8/8 jobs green; `latest` + SHA tags on Docker Hub |
| 5 Cloud deploy | The app runs on a public VM | `curl :3001/health` from a laptop; newman 55/55 on the VM |
| 6 Observability | Metrics and logs explain a failure | Dashboard moves under load; Loki finds the 503 by `requestId` |
| 7 Demo + docs | Repeatable demo, this report | `scripts/demo.sh` passes locally and on the VM |
| Extra: web frontend | A browser client through the same pipeline | PR #16 merged; 9/9 jobs green; live at `/` |

Every meaningful decision and every problem was written down in `docs/DECISIONS.md` as we went; this report is built
from that log.

## 6. Containerization

All three API services share one Dockerfile pattern:

- `node:20-alpine` plus `openssl` (needed by Prisma's engine on Alpine).
- `package.json` and the lockfile are copied first and `npm ci --omit=dev` runs before the source is copied, so the
  dependency layer is cached when only code changes.
- `npx prisma generate` runs at build time; `prisma migrate deploy` runs at container start through
  `docker-entrypoint.sh`, which then uses `exec` so Node becomes PID 1 and shuts down cleanly on `docker stop`.
- The container runs as the unprivileged `node` user, has a `HEALTHCHECK` on `/health`, and `.dockerignore` keeps
  `node_modules`, `.env`, tests and coverage out of the image.

The frontend image is simpler: `nginx:1.27-alpine` with the static files and an nginx config copied in, and a
`HEALTHCHECK` on `/healthz`.

`docker-compose.yml` starts seven containers: the three services, their three databases and the frontend. Each database has its own named volume and a `pg_isready` health check,
and each service waits for its own database with `depends_on: condition: service_healthy`. Services use each
other's Compose names as hostnames. Services do **not** wait for each other: a missing dependency is a 503, not a
start-up failure. No database port is published, and every variable has a development default, so
`docker compose up --build -d` works from a fresh clone with no `.env` file. We tested exactly that before merging.

![docker compose ps on the VM](screenshots/10-vm-docker-compose-ps.png)
*Figure 1. `docker compose ps` on the VM (before the HTTPS gateway was added): 11 containers; the three app services run the image tagged with commit
`a76cca4…` and report `(healthy)`.*

![Image layers on Docker Hub](screenshots/11-docker-hub-image-layers.png)
*Figure 2. task-service image layers on Docker Hub: the dependency layer (`npm ci`, 83 MB) and `prisma generate`
come before `COPY src` (5 KB), then `USER node`, `HEALTHCHECK`, the entrypoint and CMD.*

## 7. CI/CD

The pipeline (`.github/workflows/ci-cd.yml`) has four jobs:

1. **test** runs on every pull request and every push to `main`. A matrix runs the three services in parallel on
   Node 20: `npm ci`, `prisma validate`, then Jest. Prisma and the other services are mocked, so no database is needed.
2. **e2e** builds the whole stack with `docker compose up --build --wait` and runs the Postman collection with newman.
   This proves that the services, databases and inter-service calls work together, on every PR. It also checks that
   the gateway serves the frontend's home page.
3. **build-push** runs only on `main`, as a matrix of four images: the three services and `iamsansan/frontend`. It
   logs in to Docker Hub and pushes each image twice: `latest` for
   convenience and the full commit SHA for traceability and rollback. Buildx uses the GitHub Actions cache.
4. **deploy** runs after build-push. It connects to the VM over SSH, downloads that commit's compose and monitoring
   files, and runs `IMAGE_TAG=<sha> docker compose pull && docker compose up -d`. The VM always runs exactly the
   commit that passed the pipeline.

Secrets live in GitHub Actions secrets (`DOCKERHUB_USERNAME`, `DOCKERHUB_TOKEN`, `VM_HOST`, `VM_USER`, `SSH_KEY`)
and are never printed or committed. Every job has a timeout, so a hung step fails quickly instead of blocking a PR.

A branch ruleset on `main` blocks direct pushes and force-pushes and **requires the four checks** `test (user-service)`,
`test (task-service)`, `test (notification-service)` and `e2e (compose + newman)` to pass before a pull request can
be merged. Broken code cannot reach `main`, so it can never reach the build-push and deploy jobs either.

![GitHub Actions run](screenshots/12-github-actions-run-green.png)
*Figure 3. The pipeline for the merge of PR #9: test ×3 → e2e → build-push ×3 → deploy, all green in 2 min 54 s.*

![Docker Hub tags](screenshots/13-docker-hub-tags.png)
*Figure 4. Docker Hub: the commit-SHA tag and `latest` point to the same image digest (156 MB compressed).*

## 8. Cloud deployment

We deployed to **AWS EC2** using the AWS Free plan's $100 credit, because our student credit accounts were no longer
available. We planned to use Singapore, the region closest to Cambodia, but a Free plan account is locked to one
region, which for us was **Sydney (ap-southeast-2)**. Switching would have meant upgrading to a paid plan with card
charges, so we stayed. The cost is about 120–150 ms of extra latency (average 241 ms per request from Cambodia in
our newman run), which does not matter for this API.

The VM is a `t3.small` (2 vCPU, 2 GB RAM) with Ubuntu 24.04 LTS, a 30 GB disk and an Elastic IP (54.206.138.159),
so the address survives a stop and start. About $25 a month is well inside the credit for a six-week project. Setup:
Docker Engine and the Compose plugin from Docker's apt repository, a 2 GB swap file (the full stack with monitoring
uses about 1 GB of RAM), and Docker log rotation so logs cannot fill the disk.

**One HTTPS entrance.** A Caddy container is the only public way in: `https://teamtaskboard.duckdns.org` (a free DuckDNS
hostname pointing at the Elastic IP). Caddy obtains and renews a Let's Encrypt certificate by itself, redirects
`http://` to `https://`, and routes by path prefix: `/user/…` to user-service, `/task/…` to task-service,
`/notification/…` to notification-service, `/grafana/` to Grafana, and everything else to the frontend. It answers 404 for any `/metrics` path, so
internal numbers stay internal (Prometheus still scrapes them inside Docker). The services, Grafana, Prometheus and
Loki are bound to `127.0.0.1` on the VM and are not reachable from the internet. We used path prefixes rather than one
merged API because `/users/:id` belongs to user-service while `/users/:id/notifications` belongs to
notification-service; with prefixes the routing stays one rule per service and the Postman collection runs unchanged.

The **firewall** is the AWS security group: only ports 22 (SSH, key-only), 80 and 443 (the gateway) are open. On the server, `docker-compose.yml` uses only images from
Docker Hub and never builds. The production `.env` (database password, JWT secret, Grafana password) was generated
on the VM with `openssl rand`, is readable only by its owner, and has never left the server.

## 9. Observability

**Metrics.** Every service exposes `/metrics` with prom-client: default Node.js metrics,
`http_requests_total{method,route,status}`, the `http_request_duration_seconds` histogram, and in
notification-service `reminders_sent_total`. Prometheus scrapes the services and cAdvisor every 15 seconds.

**Logs.** Winston writes one JSON object per line with `service`, `level`, `requestId` and `message`. Promtail reads
container logs through the Docker API, labels each stream with its Compose service and log level, and sends them to
Loki. We kept `requestId` inside the log line instead of making it a label, because one label value per request
would create too many streams; Grafana filters it at query time with `| json | requestId="…"`.

**Dashboard.** Grafana is provisioned from files, so the dashboard exists on every fresh start, and anonymous
read-only access lets anyone open the link. Panels: service UP/DOWN, requests per second, 5xx error ratio,
reminders sent, request rate and p95 latency per service, 5xx rate, requests by route and status, CPU and memory per
container, error logs per minute, and a log panel filtered by `requestId`, `service` and `level`.

![Grafana dashboard overview](screenshots/01-grafana-dashboard-overview.png)
*Figure 5. The provisioned Team Task Board dashboard: variables at the top, Availability and Traffic rows.*

![All services UP during the demo traffic](screenshots/03-grafana-all-up-during-traffic.png)
*Figure 6. Availability row during demo step 8: all three services UP, 2.68 requests/s, 2 reminders sent.*

![Request rate rising during demo step 8](screenshots/04-grafana-traffic-rising.png)
*Figure 7. Traffic row: request rate and p95 latency rise during the ~20 seconds of demo traffic (10:22).*

**Error-trace walkthrough (the 503 demo).**
1. `docker compose stop user-service`.
2. Assign a task with `X-Request-Id: demo-503-…`. task-service cannot reach user-service and answers
   `503 {"error":"user-service unavailable"}`.
3. Grafana's status panel turns user-service **DOWN** within about 15 seconds, and the 5xx panels show a spike.
4. Typing the request id into the dashboard's `requestId` box (or querying Loki) shows exactly one error line from
   task-service: `{"level":"error","message":"dependency failed","target":"user-service","reason":"ECONNABORTED",…}`,
   followed by the `503` "request completed" line.
5. `docker compose start user-service`; the panel returns to UP and the same request succeeds.

![Demo step 9: HTTP 503](screenshots/05-demo-terminal-503.png)
*Figure 8. Demo step 9 on the VM: user-service is stopped and the assign call returns 503 with the request id.*

![user-service DOWN](screenshots/06-grafana-user-service-down.png)
*Figure 9. Grafana marks user-service DOWN while task-service and notification-service stay UP.*

![5xx spike](screenshots/07-grafana-5xx-spike.png)
*Figure 10. "Error rate (5xx / s)" shows the task-service 503 spike; "Requests by route and status" lists `/:id/assign 503`.*

![Loki log line, parsed fields](screenshots/14-loki-log-parsed-fields.png)
![Loki log line, labels](screenshots/15-loki-log-labels.png)
*Figure 11. The dashboard's log panel filtered by `requestId = demo-503-1796224723`: one `error` line from
task-service, `dependency failed`, `target: user-service`, reason `ECONNABORTED` (the 3 s timeout), and the URL of the
failed membership call. The labels show Promtail's `service` and `level`.*

![Demo step 10: recovery](screenshots/08-demo-terminal-recovery.png)
*Figure 12. Demo step 10: user-service restarts and the same call succeeds again (HTTP 200).*

![All services UP after restart](screenshots/09-grafana-all-up-after-restart.png)
*Figure 13. After the restart all three services are UP again; the 5-minute 5xx ratio still shows the single 503 (0.415%).*

## 10. Testing

- **Unit and API tests:** 59 Jest + Supertest tests (user 27, task 19, notification 13). They cover every endpoint,
  validation (400), auth (401), permissions (403), not found (404), duplicates (409), header forwarding, the 503 path
  with exactly one error log, the assign rollback, the due-soon route order, and the reminder dedupe. Prisma and
  axios are mocked, so the tests run in about a second and need no database.
- **End-to-end:** the Postman collection runs the whole demo flow in 40 requests with 62 assertions (61 through
  the gateway, where `/metrics` must return 404): health, register, login, team, team and member lists, membership, task, assign, notifications, reminder job twice, status, read, delete and error
  cases. It uses unique emails per run, so it can be repeated against the same database.
- **In CI,** every pull request runs the unit tests for all three services and then the Postman collection against a
  freshly built Compose stack. A merge cannot publish images unless both pass.
- **Manually,** `scripts/demo.sh` repeats the demo with curl against the laptop or the VM, including the failure
  and recovery steps.
- **Frontend:** CI checks that the gateway serves the TeamTask page. Before merging, we ran the full stack with the
  frontend and checked its pages, its nginx API forwarding and the 503 demo while user-service was stopped.

![Demo script, steps 0–8, against the VM](screenshots/02-demo-terminal-steps-0-8.png)
*Figure 14. `PAUSE=1 HOST=54.206.138.159 bash scripts/demo.sh`: register, login, team, assign, `assigned`
notification, reminder sent once and skipped on the second run, task done.*

## 11. Problems and fixes, lessons learned

- **Branch rules before CI existed.** The repo's `main` ruleset required checks named `build`, `test` and `lint`
  before we had any workflow, so no PR could merge. The owner removed them; real job names can be required now.
  *Lesson:* add required checks only after the jobs that report them exist.
- **Two error lines for one failure.** The first 503 demo printed a clean "dependency failed" line plus a second
  line with a stack trace. We marked dependency errors as already logged and added a test for "exactly one error
  log". *Lesson:* the error path is part of the product, so test it like a feature.
- **Slow 503 in Docker.** When a container stops, its hostname disappears, so calls fail by our 3-second timeout
  rather than instantly. Without the timeout, a request would hang; with it, users get a 503 quickly.
- **Large images (156 MB compressed, ~640 MB unpacked),** mostly the Prisma CLI and engines needed for migrations at
  start-up. Accepted for now; a multi-stage build is the next step.
- **AWS region lock.** The Free plan only allowed Sydney. *Lesson:* check account limits before planning a region.
- **A secret typed into a chat.** A Docker Hub token was once written on a command line. We revoked it at once,
  created a new one and from then on set secrets only through `gh secret set` prompts or by reading from a file.
- **A hung CI job.** `npm ci` froze for over ten minutes on one runner. We cancelled the run and added
  `timeout-minutes` to every job and to `npm ci`. *Lesson:* every pipeline step needs a timeout.
- **Tool versions move fast.** npm 11 blocks install scripts by default, the npm `latest` tag for Prisma was a
  release candidate, and Promtail is now deprecated in favour of Grafana Alloy. We pinned every version (Prisma,
  Actions majors, monitoring images) so builds are reproducible.

## 12. Links

| What | Link |
|---|---|
| Repository | https://github.com/saltherric/DevOps-TeamTaskBoard |
| CI/CD runs | https://github.com/saltherric/DevOps-TeamTaskBoard/actions |
| Docker Hub | https://hub.docker.com/r/iamsansan/user-service · https://hub.docker.com/r/iamsansan/task-service · https://hub.docker.com/r/iamsansan/notification-service · https://hub.docker.com/r/iamsansan/frontend |
| Deployed services | https://teamtaskboard.duckdns.org/user/health · https://teamtaskboard.duckdns.org/task/health · https://teamtaskboard.duckdns.org/notification/health |
| Grafana (read-only) | https://teamtaskboard.duckdns.org/grafana/ |
| Web app (TeamTask) | https://teamtaskboard.duckdns.org/ |
| Postman collection | `postman/team-task-board.postman_collection.json` |

---

## Appendix: Presenter cheat sheet

**10-minute demo order** (run `PAUSE=1 BASE=https://teamtaskboard.duckdns.org bash scripts/demo.sh` in Git Bash, Grafana open beside it)

| Time | Step | Show |
|---|---|---|
| 0:00 | Architecture diagram | 3 services, 3 databases, 3 calls, frontend behind the gateway |
| 1:00 | Steps 0–3: health, register Alice and Bob, login, team | JWT returned, Bob added |
| 2:30 | Step 4: task due in 1 h, assign to Bob | HTTP 200 + request id |
| 3:00 | Step 5: Bob's notifications | `assigned` notification |
| 3:30 | Step 6: reminder job, then again | 1 sent, then 1 skipped (dedupe) |
| 4:00 | Step 7–8: done + traffic | Grafana request rate rises |
| 5:00 | Step 9: stop user-service, assign | 503, panel DOWN, Loki line by requestId |
| 7:00 | Step 10: restart | UP again, request succeeds |
| 7:30 | Push a small change | Actions: 9 jobs green; new SHA tag on Docker Hub; VM updated |
| 9:00 | Questions | |

**Likely questions**

- *Why not one shared database?* Each service owns its data, so schemas change independently and one service's
  outage or migration cannot corrupt another's tables. Cross-service data goes through APIs.
- *What happens if user-service dies?* Calls that need it return 503 within 3 seconds, with one error log naming
  `user-service`. The other services stay up, Grafana shows it DOWN, and Docker restarts it (`restart: unless-stopped`).
- *Can someone merge broken code?* No. The `main` ruleset requires the 4 test/e2e checks to pass before the Merge
  button works, and direct pushes to `main` are blocked.
- *How does a commit reach production?* PR → tests and e2e (required) → merge → images pushed as `latest` and `<sha>` → deploy
  job SSHes to the VM → `IMAGE_TAG=<sha> docker compose pull && up -d` → migrations run on start.
- *How do you roll back?* `IMAGE_TAG=<older sha> docker compose up -d` on the VM, or revert the commit and merge.
- *Is traffic encrypted?* Yes: everything goes through the Caddy gateway over HTTPS with a Let's Encrypt
  certificate; `http://` is redirected, and only ports 22, 80 and 443 are open.
- *Where are the secrets?* GitHub Actions secrets for the pipeline; a `.env` generated on the VM for production.
  Nothing secret is in Git.
- *How do you trace one request?* Every service logs and forwards `X-Request-Id`; filter Loki by `requestId`.
- *Why Sydney, not Singapore?* The AWS Free plan locks the account to one region; upgrading would cost money.
- *Why not Kubernetes?* One small VM and three services: Compose gives the same container workflow with far less to
  run and explain.

**Key numbers:** 3 services + web frontend · 3 databases · 13 containers on the VM · 59 unit tests · 62 Postman assertions ·
9 pipeline jobs · t3.small, 2 GB RAM + 2 GB swap · ~241 ms average latency from Cambodia · ~$25/month on $100 credit.

**URLs:** Web app https://teamtaskboard.duckdns.org/ · API https://teamtaskboard.duckdns.org/user/health · Grafana https://teamtaskboard.duckdns.org/grafana/ ·
Repo https://github.com/saltherric/DevOps-TeamTaskBoard · Docker Hub https://hub.docker.com/u/iamsansan
