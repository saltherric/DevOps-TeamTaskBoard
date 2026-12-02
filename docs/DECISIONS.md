# Decisions

- 2026-12-02 · repo · Keep kit `.gitignore` as-is (repo had none to merge) · why: covers node, env, keys, coverage · alternative: GitHub Node template
- 2026-12-02 · docker · Per-service `.dockerignore` also excludes `Dockerfile`/`.git` besides node_modules, .env, coverage, tests · why: smaller build context, no secrets in image · alternative: one root .dockerignore
- 2026-12-02 · tooling · Keep Node v26 on the laptop, pin Node 20 in Docker + CI · why: what ships is Node 20; avoids reinstall · alternative: install Node 20 locally
- 2026-12-02 · tooling · Narrow Claude deny rule `Read(./.env.*)` to named files · why: it also blocked `.env.example` · alternative: write .env.example by hand

## Problems & fixes

- 2026-12-02 · Local git identity was a placeholder (`Your Name`) · fix: Haysan sets it himself; no commits until then.
