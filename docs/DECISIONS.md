# Decisions

- 2026-12-02 · repo · Keep kit `.gitignore` as-is (repo had none to merge) · why: covers node, env, keys, coverage · alternative: GitHub Node template
- 2026-12-02 · docker · Per-service `.dockerignore` also excludes `Dockerfile`/`.git` besides node_modules, .env, coverage, tests · why: smaller build context, no secrets in image · alternative: one root .dockerignore
- 2026-12-02 · tooling · Keep Node v26 on the laptop, pin Node 20 in Docker + CI · why: what ships is Node 20; avoids reinstall · alternative: install Node 20 locally
- 2026-12-02 · tooling · Narrow Claude deny rule `Read(./.env.*)` to named files · why: it also blocked `.env.example` · alternative: write .env.example by hand
- 2026-12-02 · user · Pin Prisma 6.19.3 · why: npm `latest` is an 8.0 release candidate; v6 is stable, CommonJS-friendly, keeps `url = env("DATABASE_URL")` in the schema · alternative: Prisma 7/8 (driver adapters + prisma.config.ts)
- 2026-12-02 · user · Integer autoincrement IDs · why: readable demo (user 1, team 1), simple URLs · alternative: UUIDs
- 2026-12-02 · testing · Unit tests mock the Prisma client with jest.mock · why: tests run with no DB, so CI is fast and simple; real DB is covered by curl and the Postman/newman run · alternative: Postgres service container in CI
- 2026-12-02 · user · Only a team lead can add members; duplicate email / member returns 409 · why: basic authorization, clear errors · alternative: anyone in the team can add
- 2026-12-02 · tooling · npm 11 blocks dependency install scripts by default; approved only prisma, @prisma/client, @prisma/engines, bcrypt (`allowScripts` in package.json) · why: Prisma needs its engine download · alternative: `--ignore-scripts=false` globally
- 2026-12-02 · user · Prisma `binaryTargets` adds `linux-musl-openssl-3.0.x` · why: the Docker image is node:20-alpine · alternative: debian-slim base image
- 2026-12-02 · task · Assign = save assignee, then POST notification; if the notification call fails, roll the assignee back and return 503 · why: no silent "assigned but never notified" state · alternative: keep the assignment and retry notifications later (needs a queue)
- 2026-12-02 · task · Every task read/write checks the caller's membership via user-service · why: team data stays private; also makes the 503 demo work from any endpoint · alternative: trust teamId from the client
- 2026-12-02 · task · `/tasks/due-soon` only returns tasks with an assignee, due between now and now+N hours, not `done` · why: a reminder needs someone to remind · alternative: include overdue tasks
- 2026-12-02 · task · Internal HTTP calls time out after 3 s (`HTTP_TIMEOUT_MS`) · why: a hung dependency becomes a fast 503 instead of a hung request · alternative: axios default (no timeout)
- 2026-12-02 · notification · Reminder job calls task/user services with a 5-minute service JWT (`{service:"notification-service"}`) signed with `JWT_SECRET` · why: cron runs have no user token · alternative: a static API key
- 2026-12-02 · notification · Cron scheduled in `src/index.js`, job logic in `src/jobs/reminders.js`, shared with `POST /jobs/reminders/run` · why: tests import the app without starting timers; demo and cron use the same code · alternative: schedule inside app.js
- 2026-12-02 · notification · Dedupe = skip a task if any `reminder` row exists for it, plus an in-process "already running" guard · why: matches spec, simple · alternative: partial unique index on (task_id) where type='reminder'
- 2026-12-02 · notification · Users can read/mark only their own notifications (403 otherwise); service tokens can act for anyone · why: privacy · alternative: open to any logged-in user
- 2026-12-02 · process · Phase 2 wiring (env URLs, membership call, notify-after-assign, cron, 503 + error log, X-Request-Id forwarding) was built into the services during Phase 1, so Phase 2 is just its check · why: writing the clients once avoided throwaway stubs; the axios mocks cover them in unit tests · alternative: stub calls in Phase 1 and rewrite in Phase 2
- 2026-12-02 · docker · Single-stage `node:20-alpine` + `openssl`, `npm ci --omit=dev`, `prisma generate` at build, non-root `node` user, HEALTHCHECK via busybox `wget` · why: simple, cached dependency layer, small attack surface · alternative: multi-stage build / debian-slim
- 2026-12-02 · docker · `docker-entrypoint.sh` runs `prisma migrate deploy` then `exec "$@"`, CMD stays `["node","src/index.js"]` · why: migrations on every start; exec makes node PID 1 so SIGTERM triggers graceful shutdown · alternative: a separate migrate container
- 2026-12-02 · docker · Prisma CLI moved from devDependencies to dependencies · why: the container needs it at startup for `migrate deploy` · alternative: migrations from CI or a one-off job
- 2026-12-02 · compose · Dev defaults for every variable (`${VAR:-default}`) and no DB ports published · why: `docker compose up` works from a fresh clone with no .env; databases are reachable only by their own service · alternative: required .env
- 2026-12-02 · compose · Services don't `depends_on` each other, only on their own healthy DB · why: each service starts independently; a missing dependency is a 503, not a boot failure · alternative: chain depends_on
- 2026-12-02 · testing · Postman collection generated from a small script, unique emails per run (timestamp + random) · why: newman can be rerun against the same DB without 409s · alternative: reset DBs before each run
- 2026-12-02 · tooling · Haysan asked for fewer permission prompts: `rm -rf` moved to allow; moving `gh pr merge` to allow was blocked by the Claude Code auto-mode classifier, so merges still prompt until Haysan edits settings himself · why: speed up the PR loop · alternative: keep all prompts
- 2026-12-02 · ci · Jobs: `test` (matrix of 3 services, unit tests + `prisma validate`) → `e2e` (compose up --wait + newman) → `build-push` (matrix, main only) → `deploy` (main only) · why: every PR proves the whole stack works, not just units · alternative: only unit tests before pushing images
- 2026-12-02 · ci · No Postgres service container in `test` · why: unit tests mock Prisma; the real DB path is covered by the e2e job · alternative: Postgres service container + integration tests
- 2026-12-02 · ci · Image tags `latest` + full commit SHA; deploy pins `IMAGE_TAG=<sha>` · why: `latest` for convenience, SHA for exact rollback and traceability · alternative: semver tags
- 2026-12-02 · ci · Buildx with GitHub Actions cache (`type=gha`, per-service scope) · why: dependency layers reused between runs · alternative: no cache
- 2026-12-02 · ci · `deploy` skips with a notice while the `VM_HOST` secret is empty · why: pipeline stays green before the VM exists (Phase 5) · alternative: add deploy only in Phase 5
- 2026-12-02 · ci · Actions pinned to current majors (checkout v7, setup-node v7, buildx v4, login v4, build-push v7, ssh-action v1) · why: older majors run on deprecated Node runtimes · alternative: v4-era tags from tutorials

## Problems & fixes

- 2026-12-02 · Local git identity was a placeholder (`Your Name`) · fix: Haysan sets it himself; no commits until then.
- 2026-12-02 · PR #1 blocked: `main` ruleset requires checks `build`/`test`/`lint` before any CI exists · fix: owner removes required checks until Phase 4, then re-adds real job names. Meanwhile Phase 1 is stacked on `chore/repo-setup`.
- 2026-12-02 · Metrics route label for `POST /teams` came out as `/teams/` · fix: strip the trailing slash so dashboards group routes cleanly.
- 2026-12-02 · 503 demo logged two error lines (clean `dependency failed` + a stack trace from the error handler) · fix: mark the 503 as already logged so the trace is one clean line; unit test asserts exactly one error log.
- 2026-12-02 · In Docker, a stopped service's hostname stops resolving, so the call fails by timeout (ECONNABORTED, ~3 s) instead of ECONNREFUSED · fix: none needed; 3 s `HTTP_TIMEOUT_MS` keeps the 503 fast enough for the demo.
- 2026-12-02 · Images are ~640 MB, mostly the Prisma CLI + engines needed for `migrate deploy` · fix: accepted for now; could slim later with a multi-stage build.
