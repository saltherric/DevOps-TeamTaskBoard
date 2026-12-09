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

1. Register Dev and Dive in two browsers (or a normal and a private window). Log out and in again to check login.
2. Dev creates a team, then adds Dive using Dive's email. An unknown email prompts them to register; adding an existing member shows an error.
3. Dive refreshes My Teams: the team appears automatically.
4. Dev creates a task (due within 24 h) and picks Dive by name in the Assignee dropdown, then moves it across columns and opens its details.
5. Dive opens Notifications and clicks the notification: the team board opens with that task's details, and the
   notification is marked read. Dive moves the task to Done.
6. Dev refreshes the board: the task is in Done and the card shows Dive's name.
7. Click "Run reminders now": the toast shows `checked / sent / skipped`.
8. On My Teams each card lists its task counts and up to three open tasks; clicking one opens it on the board.
9. Dev edits a task (pencil on the card) and renames the team from its card. Dive, a plain member, sees no
   rename/delete buttons on the team card. Dev deletes a test team: its tasks go with it.
10. Open the board first, then `docker compose stop user-service` and press Assign: the action shows an error. My Teams and the board also show errors while user-service is down.

## Notes

- Teams and members are loaded from `GET /user/teams` and `GET /user/teams/:teamId/members`; the frontend does not keep a local copy.
- The JWT and user are stored in `localStorage` (`tt_token`, `tt_user`); a 401 logs you out.
