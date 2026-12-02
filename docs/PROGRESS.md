# Progress
## Phase 0 — Repo skeleton      [ ]
- [x] Environment check (see below)
- [x] Branch `chore/repo-setup`, folder tree, README, .env.example, per-service .dockerignore
- [x] `.gitignore` / `.gitattributes` / `.githooks/commit-msg` from kit; `core.hooksPath=.githooks`
- [x] `docker run --rm hello-world` ✅ · `gh auth status` ✅ (Haysansan)
- [x] Git identity set by Haysan (Haysansan <haysan.eang@gmail.com>)
- [x] PR opened: #1 (merge blocked by ruleset, see Blockers)
## Phase 1 — Services alone     [x] user [x] task [x] notification
- [x] user-service: Prisma schema + init migration, all endpoints, JWT, metrics, logs; `npm test` 19/19; curl flow OK (PR #2 merged)
- [x] task-service: all endpoints incl. due-soon, membership check, assign→notify with rollback, 503 + error log; `npm test` 19/19; curl OK with user-service up/down (PR #3 merged)
- [x] notification-service: endpoints, reminder job (cron + `POST /jobs/reminders/run`), dedupe, `reminders_sent_total`; `npm test` 13/13; curl OK
## Phase 2 — Connected          [x]
- [x] Check (2026-12-02, all 3 services local): assign task 1 → Bob has an `assigned` notification; reminders run → 1 sent, rerun → 1 skipped; one X-Request-Id traced across user/task/notification logs; user-service down → 503 + error log
## Phase 3 — Containerized      [x]
- [x] Dockerfile + entrypoint per service, `docker-compose.yml` (6 containers, named volumes, pg_isready healthchecks), Postman collection
- [x] Check (2026-12-02): fresh clone, no .env → `docker compose up --build -d` → 6/6 healthy → newman 36 requests, 55/55 assertions ✅; 503 demo in Docker: one clean error log ✅
## Phase 4 — CI/CD              [ ]
- [x] Workflow `ci-cd.yml` (test ×3 → e2e → build-push ×3 → deploy); PR #6 checks green (test ×3, e2e)
- [ ] Merge + check: build-push green, new tags on Docker Hub — **waiting for Docker Hub secrets**
## Phase 5 — Cloud deploy       [ ]
## Phase 6 — Observability      [ ]
## Phase 7 — Demo + docs        [ ]
## Environment check (2026-12-02)
- ⚠️ node v26.14.0 locally — Haysan approved keeping it; Docker images and CI pin Node 20 · ✅ npm 11.21.3
- ✅ git 2.56.1 · ✅ gh 2.106.0, logged in as Haysansan (repo, workflow scopes)
- ✅ docker 29.9.2 · ✅ compose v5.6.1 · ✅ docker info
- ✅ git identity Haysansan / haysan.eang@gmail.com (fixed by Haysan; was a placeholder)
- ✅ remote → saltherric/DevOps-Project- · ✅ viewerPermission WRITE
## Existing repo state
- `origin/main` has one commit (`initial commit` by teammate Visal KONG) containing an empty `text.txt`.
- Empty `text.txt` removed (Haysan approved).
- `CLAUDE (1).md` was byte-identical to `CLAUDE.md` (same SHA-256) → removed (Haysan approved).
- Kit files committed in Phase 0: `CLAUDE.md`, `SETUP.md`,
  `.claude/settings.json`, `.gitignore`, `.gitattributes`, `.githooks/commit-msg`.
- No application code yet; no existing `.gitignore` to merge.
## Blockers / needs Haysan
- GitHub secrets `DOCKERHUB_USERNAME`, `DOCKERHUB_TOKEN` (+ `JWT_SECRET`) must be set before PR #6 merges. Repo secrets need admin access, so saltherric may have to set them or grant Haysan admin.
- (resolved) `main` ruleset required checks `build`/`test`/`lint`; saltherric removed them. Re-add real ones after PR #6: `test (user-service)`, `test (task-service)`, `test (notification-service)`, `e2e (compose + newman)`.
## Links
- Repo: https://github.com/saltherric/DevOps-Project- | Docker Hub: iamsansan/* | VM: | Grafana:
