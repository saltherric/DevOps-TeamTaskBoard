# TeamTask frontend

Vanilla HTML/CSS/JS single-page app (ES modules, Fetch API, no build step) for the Team Task Board microservices.
It calls the API with relative paths: `/user/...`, `/task/...`, `/notification/...`.

## Local development

1. Start the backend: `docker compose up --build -d` from the repo root.
   Services are published on 3001 (user), 3002 (task), 3003 (notification).
2. Start the dev server (needs Node 18+, no npm install):

   ```bash
   cd services/frontend
   node dev-server.cjs            # http://localhost:5173
   ```

   It proxies `/user`, `/task`, `/notification` to localhost:3001/3002/3003 and strips the prefix like Caddy does.
   Or point it at a running gateway: `GATEWAY=https://teamtaskboard.duckdns.org node dev-server.cjs`.
   Override ports with `PORT`, `USER_SERVICE_URL`, `TASK_SERVICE_URL`, `NOTIFICATION_SERVICE_URL`.

## Docker

```bash
docker compose up --build frontend
```

The frontend is available at http://localhost:8080. Its nginx proxy forwards `/user`, `/task` and
`/notification` to the backend services. In production, Caddy routes `/` to this container and keeps
the API and Grafana paths routed to their existing services (see `deploy/Caddyfile`).

## Manual test checklist

1. Register, then log out and log in. The header shows name and `ID n`.
2. Create a team: toast shows the Team ID; the card appears in My Teams.
3. Register a second user (private window), note its ID; as the lead, add it via Add member.
4. Create a task with a due date within 24 h, assign it, move it across columns, open details, delete one.
5. As user 2, open the team with "Open by ID", then check Notifications for the `assigned` item and mark it read.
6. Click "Run reminders now": the toast shows `checked / sent / skipped`.
7. Check the status bar: HTTP status and X-Request-Id of the last call. Copy the ID and search it in Grafana Loki.
8. `docker compose stop user-service`, then assign a task: the bar shows HTTP 503 in red.

## Notes

- Teams and members cannot be listed by the API, so references are kept in `localStorage` per user.
- The JWT and user are stored in `localStorage` (`tt_token`, `tt_user`); a 401 logs you out.
