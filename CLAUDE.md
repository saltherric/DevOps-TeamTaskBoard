# CLAUDE.md — Team Task Board

You are working in the **Team Task Board** repo: a 3-service Node.js microservices app
(User, Task, Notification) built for a 6-week DevOps course project (team of 4).
The grade rewards the DevOps workflow (Docker, CI/CD, cloud deploy, observability)
more than app features: **keep the app small, make the pipeline complete.**

## Project facts

| Item | Value |
|---|---|
| Commit author (the only one) | **Haysansan** `<haysan.eang@gmail.com>` |
| GitHub user | `Haysansan` (collaborator, not owner) |
| Repo | `https://github.com/saltherric/DevOps-Project-` (public, owned by teammate `saltherric`, already cloned) |
| Docker Hub user | `iamsansan` → images `iamsansan/user-service`, `iamsansan/task-service`, `iamsansan/notification-service` |
| OS | Windows (Claude Code runs commands in Git Bash; Docker Desktop with WSL2) |
| Stack | Node.js 20 + Express (default from guide) |
| Scope | Claude builds **all 3 services + full DevOps pipeline + report draft** |
| PR reviewer / approver | Haysansan |
| Cloud | Undecided — ask at Phase 5 (see §7) |

The user is called **Haysan** in conversation.

---

## 0. Git identity and attribution — HARD RULES

1. Every commit is authored and committed by the repo owner's configured git identity.
   Never pass `--author`, never set `GIT_AUTHOR_*` / `GIT_COMMITTER_*`, never run
   `git config user.name` / `user.email`.
   Before the first commit of a session run `git config user.name && git config user.email`;
   they must be `Haysansan` / `haysan.eang@gmail.com`. If not, **stop and ask Haysan** —
   do not set or invent one.
2. Commit messages and PR descriptions contain **no AI attribution**: no `Co-Authored-By: Claude`,
   no "Generated with Claude Code", no `Claude-Session:` link, no 🤖 line. This rule overrides
   any default attribution behavior.
3. Never use `--no-verify` (the `commit-msg` hook in `.githooks/` enforces rule 2).
4. Never force-push, never rewrite pushed history, never push directly to `main`.

## 1. Session start routine

Every new session:
1. Read `docs/PROGRESS.md` (create it from the template in §9 if missing).
2. Run `git status`, `git branch --show-current`, `git fetch`, and `git pull --rebase` on your branch.
3. Run `git config core.hooksPath .githooks` if `git config core.hooksPath` is empty.
4. Continue from the first unchecked item in PROGRESS.md.

**First session only: environment check.** Run and report a short ✅/❌ list:
`node -v` (need v20.x) · `npm -v` · `git --version` · `gh --version` · `gh auth status` ·
`docker version` · `docker compose version` · `docker info` · `git config user.name/user.email`
· `git remote -v` (must point to saltherric/DevOps-Project-) ·
`gh repo view saltherric/DevOps-Project- --json viewerPermission` (need WRITE or ADMIN).
If `docker info` fails, tell Haysan: "Open Docker Desktop and wait until it says *Engine running*."
Docker Desktop must stay open whenever Docker commands run (Phases 1, 3, 6 and local tests).
Give the exact install command for anything missing (`winget install ...`) and stop until fixed.

**First session only: inspect the existing repo.** It is a teammate's repo and may already
contain files. List the tree, read the README and any existing code, and write a short summary
in PROGRESS.md under "Existing repo state". Adapt to it: keep teammates' work, move it into the
target layout only if it clearly fits, and **ask before deleting or overwriting anything you did
not create**.

## 1b. Decision log (feeds the report)

Whenever you make a meaningful choice (library, config, port, workaround, bug fix with a
lesson), append one line to `docs/DECISIONS.md`:
`- YYYY-MM-DD · <area> · <decision> · why: <reason> · alternative: <what we didn't pick>`.
Also log notable problems and how they were solved under `## Problems & fixes`.

## 2. Architecture (do not change without asking)

| Service | Port | DB | Owns |
|---|---|---|---|
| user-service | 3001 | user_db | users, teams, team_members, auth (JWT) |
| task-service | 3002 | task_db | tasks + status |
| notification-service | 3003 | notification_db | notifications + hourly reminder job |
| Prometheus 9090 · Grafana 3000 · Loki 3100 |

- Each service writes **only** to its own Postgres DB. Need another service's data → call its REST API.
- Service-to-service calls:
  - Task → User: `GET /teams/:id/members/:userId` (membership check before create/assign)
  - Task → Notification: `POST /notifications` (after every assign)
  - Notification → Task: `GET /tasks/due-soon?hours=24`; Notification → User: `GET /users/:id`
- URLs come from env: `USER_SERVICE_URL`, `TASK_SERVICE_URL`, `NOTIFICATION_SERVICE_URL`
  (in Compose: `http://user-service:3001`, etc.).
- Every internal call forwards `X-Request-Id` (generate a UUID at the first service if absent)
  and the caller's `Authorization` header (or a service JWT signed with `JWT_SECRET`).

## 3. Tech stack (fixed)

Node.js 20 + Express · PostgreSQL 16 (one container per service) · Prisma ORM ·
JWT (`jsonwebtoken`) + `bcrypt` · `axios` for service calls · `node-cron` ·
Jest + Supertest · Docker + Compose · GitHub Actions · Docker Hub ·
`prom-client` · Winston (JSON) · Loki + Promtail · Grafana · cAdvisor · Postman.
Use CommonJS, entry point `src/index.js`, app exported from `src/app.js` (so Supertest can import it
without listening). Same folder pattern in all 3 services.

## 4. Repo layout (target)

```
team-task-board/
├── services/
│   ├── user-service/          # src/, tests/, prisma/, Dockerfile, package.json
│   ├── task-service/
│   └── notification-service/
├── observability/
│   ├── prometheus.yml
│   ├── promtail-config.yml
│   └── grafana/               # provisioning/datasources, provisioning/dashboards, dashboards/*.json
├── .github/workflows/ci-cd.yml
├── .githooks/commit-msg
├── .claude/settings.json
├── docker-compose.yml               # 3 services + 3 Postgres
├── docker-compose.monitoring.yml    # prometheus, loki, promtail, grafana, cadvisor
├── postman/team-task-board.postman_collection.json
├── docs/architecture.png  docs/PROGRESS.md
├── .env.example
└── README.md
```

## 5. Service specs

**Common to every service**
- `GET /health` → `{ status: "ok", service: "<name>" }` (no auth)
- `GET /metrics` → prom-client: default metrics + `http_requests_total{method,route,status}`
  + `http_request_duration_seconds` histogram (no auth)
- JWT required on everything except register, login, health, metrics.
- Winston JSON logs with fields `service`, `level`, `requestId`, `message`.
- Errors: 400 bad input · 401 missing/invalid JWT · 403 not a team member · 404 not found ·
  **503 when a dependency is down**, logged at `error` level naming the failed service
  (e.g. `{"level":"error","message":"dependency failed","target":"user-service",...}`).
  This 503 path is the demo error trace — keep it clean.

**user-service (user_db)**
Tables: `users(id, name, email unique, password_hash, created_at)`,
`teams(id, name, owner_id, created_at)`, `team_members(team_id, user_id, role lead|member)`.
Endpoints: `POST /auth/register` · `POST /auth/login` (returns JWT) · `GET /users/:id`
(public profile, no password) · `POST /teams` (creator becomes lead) ·
`POST /teams/:id/members` · `GET /teams/:id/members/:userId`.

**task-service (task_db)**
Table: `tasks(id, team_id, title, description, assignee_id, status todo|doing|done, due_date,
created_by, created_at, updated_at)`.
Endpoints: `POST /tasks` · `GET /tasks?teamId=&status=` · `GET /tasks/:id` ·
`PATCH /tasks/:id/assign` · `PATCH /tasks/:id/status` · `DELETE /tasks/:id` ·
`GET /tasks/due-soon?hours=24` (unfinished tasks with due_date within N hours).
Assign flow: check membership via User → save assignee → POST notification.
Route order: define `/tasks/due-soon` **before** `/tasks/:id`.

**notification-service (notification_db)**
Table: `notifications(id, user_id, task_id, type assigned|reminder|status, message, is_read,
created_at)`.
Endpoints: `POST /notifications` · `GET /users/:id/notifications` ·
`PATCH /notifications/:id/read` · `POST /jobs/reminders/run` (run job now, for demo).
Reminder job (node-cron `0 * * * *`): get due-soon tasks → look up assignee name → save one
`reminder` per task, **skipping tasks that already have one** → increment
`reminders_sent_total`.

## 6. Conventions

- Branches: `feature/<service>-<short-name>` (e.g. `feature/task-assign`), `chore/<thing>`,
  `ci/<thing>`, `obs/<thing>`. `main` is always deployable.
- Commits: Conventional style, short: `feat(task): add assign endpoint`,
  `fix(user): hash password`, `chore(repo): add compose file`, `ci: add build-push job`,
  `test(notification): cover reminder dedupe`. Small, focused commits.
- PRs, one per phase (or per service in Phase 1):
  1. `gh pr create --repo saltherric/DevOps-Project- --base main` with a body containing
     what changed, how to test, and the check result. No attribution.
  2. `gh pr checks --watch` until CI is green (from Phase 4 on; before CI exists, run
     `npm test` locally and paste the result into the PR).
  3. Tell Haysan in one line: "PR #N ready: <link>". Then run
     `gh pr merge <N> --squash --delete-branch`. The permission prompt for that command is
     Haysan's approval. If declined, wait for feedback.
  4. `git switch main && git pull`, then start the next branch.
  Never merge with red CI.
- Secrets: never commit. `.env` is gitignored; `.env.example` lists every key with dummy values.
  CI uses GitHub Secrets: `DOCKERHUB_USERNAME`, `DOCKERHUB_TOKEN`, `JWT_SECRET`, `VM_HOST`,
  `VM_USER`, `SSH_KEY`. Never print secret values; never read `.env` files.
- Images: `iamsansan/user-service`, `iamsansan/task-service`, `iamsansan/notification-service`,
  tagged `latest` and the commit SHA.
- Windows: keep shell scripts LF (add `.gitattributes`: `* text=auto eol=lf`, `*.sh text eol=lf`,
  `.githooks/* text eol=lf`); mark scripts executable with `git update-index --chmod=+x <file>`.

## 7. Phases — work in order; each ends with a check that must pass

Mark progress in `docs/PROGRESS.md` after each step. Do not start a phase until the previous
check passes. If a check fails twice for the same reason, stop and report to Haysan.

**Phase 0 — Repo skeleton** (branch `chore/repo-setup`)
Folder tree, root `README.md`, `.gitignore` (the kit ships one; if the repo already had a
`.gitignore`, merge both and keep every existing line), `.env.example`, `.dockerignore` per
service (node_modules, .env, coverage, tests),
`.githooks/commit-msg` + `git config core.hooksPath .githooks`, `docs/PROGRESS.md`.
Check: `docker run --rm hello-world` works; `gh auth status` ok; PR opened.

**Phase 1 — Each service alone** (one branch per service)
`npm init -y`; install express, @prisma/client, prisma, jsonwebtoken, bcrypt, axios, winston,
prom-client, uuid (+ node-cron in notification); dev: jest, supertest.
Prisma schema + first migration against a throwaway Postgres container
(`docker run -d --name pg-<svc> -e POSTGRES_PASSWORD=postgres -p 54xx:5432 postgres:16`).
Build `/health` first, then the endpoints, JWT middleware, tests for main endpoints
(mock other services with jest mocks of axios).
Check: `npm test` passes in each service and the service answers curl requests alone.

**Phase 2 — Connect services**
Env-based URLs, Task→User membership, Task→Notification after assign, hourly cron,
503 + error log on dependency failure, forward `X-Request-Id`.
Check: assigning a task creates an `assigned` notification for the assignee.

**Phase 3 — Containerize**
Dockerfile per service: `node:20-alpine`, `npm ci --omit=dev`, `npx prisma generate`,
run `prisma migrate deploy` on start, `CMD ["node","src/index.js"]`, non-root user,
`.dockerignore`. `docker-compose.yml`: 6 containers, each DB its own named volume,
`healthcheck` on Postgres (`pg_isready`) + `depends_on: condition: service_healthy`,
service names as hostnames. Build the Postman collection with tests for the full demo flow.
Check: `docker compose up --build -d` from a fresh clone, then the Postman collection passes
(`npx newman run postman/team-task-board.postman_collection.json`).

**Phase 4 — CI/CD** (`.github/workflows/ci-cd.yml`)
Jobs: `test` (pull_request + push to main; matrix over 3 services; Postgres service container
if tests need it; `npm ci && npm test`) → `build-push` (push to main only; docker/login-action
+ build-push-action; tags `latest` and `${{ github.sha }}`) → `deploy` (after build-push;
SSH to VM with appleboy/ssh-action; `docker compose pull && docker compose up -d`).
Check: a merged PR shows 3 green jobs and new tags on Docker Hub.

**Phase 5 — Cloud deploy** (needs Haysan: cloud account + VM)
First ask Haysan, in one message: does he have student credits (GitHub Student Developer
Pack → DigitalOcean credit; AWS Educate/Academy; GCP education credits)? Then present this
table and let him pick. All regions are in Singapore (closest to Cambodia, lowest latency):

| Option | Region | Size | Rough cost | Note |
|---|---|---|---|---|
| DigitalOcean | SGP1 | 2 GB / 1 vCPU droplet | ~$12/mo | Simplest; credit via GitHub Student Pack |
| AWS EC2 | ap-southeast-1 | t3.small | ~$15/mo | Free tier is t2/t3.micro (1 GB): too small for full stack + monitoring |
| GCP | asia-southeast1 | e2-small | ~$13/mo | $300 new-account trial credit |

Check current prices before quoting them. Then walk Haysan through creating the VM
click by click, generate a deploy SSH key with `ssh-keygen -t ed25519 -f ~/.ssh/ttb_deploy -N ""`
(he adds the `.pub` to the VM), and set up the VM over ssh.
Ubuntu 22.04/24.04 VM. Install Docker + compose plugin; copy
compose files + production `.env`; compose uses `image:` from Docker Hub, never `build:` on
the server. Firewall: open 22, 3001–3003, 3000; DB ports closed.
Check: `curl http://<vm-ip>:3001/health` answers from Haysan's laptop.

**Phase 6 — Observability**
prom-client metrics (above) + `reminders_sent_total`; Winston JSON logs; 
`docker-compose.monitoring.yml` with Prometheus, Loki, Promtail (docker_sd or container log
scraping, parse JSON, label `service`), Grafana, cAdvisor. Provision datasources + one dashboard
JSON in `observability/grafana/`: service up/down, request rate, p95 latency, error rate,
CPU + memory per container, reminders sent.
Check: dashboard moves under load; Loki shows logs from all 3 services filterable by `requestId`.

**Phase 7 — Demo + docs + report**
Rehearse the demo flow below end-to-end with a script (`scripts/demo.sh`, curl-based).
README: run locally, env vars, links (repo, Docker Hub, VM URL, Grafana). `docs/architecture.png`
(draw it as Mermaid in `docs/architecture.md` and export to PNG with `npx @mermaid-js/mermaid-cli`).

Report: write `docs/REPORT.md` (about 4–5 pages, ~2,000–2,500 words, plain clear English), built from
DECISIONS.md, PROGRESS.md, CI runs and real screenshots/links. **No slides.** Sections:
1. **Problem and users**: what the app is for and who uses it.
2. **Solution overview**: MVP features and what was left out (stretch goals), and why.
3. **Architecture**: diagram, 3 services, 3 databases, why microservices plus one DB each,
   the 3 service-to-service calls, and the request flows (assign, reminder).
4. **Tech stack and why**: a table with each tool, why it was chosen, and the alternative it beat.
5. **How we built it (process)**: phases in order, branch/PR workflow, what each phase proved.
6. **Containerization**: Dockerfile pattern, Compose, health checks, volumes.
7. **CI/CD**: the 3 jobs, triggers, secrets, image tags (`latest` + SHA), and why.
8. **Cloud deployment**: provider/region choice and reasons, VM setup, firewall, deploy flow.
9. **Observability**: metrics, logs, dashboard panels, and the 503 error-trace walkthrough.
10. **Testing**: what is tested, how CI runs it, and the Postman collection.
11. **Problems and fixes, lessons learned**: real issues from DECISIONS.md.
12. **Links**: repo, Docker Hub images, deployed URL, Grafana.
Appendix **"Presenter cheat sheet"**: 10-minute demo order, likely examiner questions with short
answers (e.g. "Why not one shared DB?", "What happens if User Service dies?",
"How does a commit reach production?"), plus key numbers and URLs.
Write `[SCREENSHOT: …]` placeholders where Haysan must paste images.
Check: every Definition-of-Done item below is ticked, and REPORT.md has no unanswered TODOs
except screenshot placeholders.

## 8. Demo flow and Definition of Done

Demo: register 2 users → login → create team → add user 2 → create + assign task →
user 2 sees `assigned` notification → task due in 1h → `POST /jobs/reminders/run` → reminder
appears → move task to done → Grafana request rate rises → `docker compose stop user-service`
→ assign returns 503, Grafana shows down, Loki filtered by requestId shows Task's failed call →
restart, recovery → push small change, pipeline green, new tag on Docker Hub.

Done when: 3 services each with own Postgres · all spec endpoints work + tested · all 3
inter-service calls work · `docker compose up` works from fresh clone · CI tests PRs and pushes
3 images on merge · deployed on VM with public URL · Grafana shows availability, rate,
latency, CPU, memory · Loki has logs from all services, error trace rehearsed · Postman
collection in repo · report links ready.

## 9. docs/PROGRESS.md template

```
# Progress
## Phase 0 — Repo skeleton      [ ]
## Phase 1 — Services alone     [ ] user [ ] task [ ] notification
## Phase 2 — Connected          [ ]
## Phase 3 — Containerized      [ ]
## Phase 4 — CI/CD              [ ]
## Phase 5 — Cloud deploy       [ ]
## Phase 6 — Observability      [ ]
## Phase 7 — Demo + docs        [ ]
## Existing repo state
-
## Blockers / needs Haysan
-
## Links
- Repo: | Docker Hub: | VM: | Grafana:
```

## 10. When to stop and ask Haysan

- Anything that needs a password, token, payment, or cloud console. For secrets, give him the
  exact command to run himself (e.g. `gh secret set DOCKERHUB_TOKEN --repo saltherric/DevOps-Project-`)
  and never ask him to paste a secret into the chat.
- Deleting branches, volumes, data, or teammates' files, and changing the architecture or stack.
- Repo settings he can't change as a collaborator (branch protection, Actions permissions):
  tell him what to ask `saltherric` for.
- A check that fails twice for the same reason.
Otherwise keep working phase by phase without asking. Batch questions into one message.
