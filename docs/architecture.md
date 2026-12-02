# Architecture

`docs/architecture.png` is exported from the diagram below (source also in `docs/architecture.mmd`):

```bash
npx -y @mermaid-js/mermaid-cli -i docs/architecture.mmd -o docs/architecture.png -s 2 -b white
```

```mermaid
flowchart TB
  client["Client — Postman · curl · scripts/demo.sh"]

  subgraph cicd["GitHub Actions (push to main)"]
    direction LR
    t["test ×3"] --> e["e2e: compose + newman"] --> b["build-push ×3"] --> d["deploy over SSH"]
  end
  hub[("Docker Hub<br/>iamsansan/*<br/>:latest + :sha")]

  subgraph vm["AWS EC2 t3.small · Sydney · Docker Compose"]
    direction TB
    gw["Caddy HTTPS gateway :80/:443<br/>teamtaskboard.duckdns.org<br/>/user · /task · /notification · /grafana"]
    subgraph app["Application — one database per service"]
      direction LR
      user["user-service :3001<br/>users · teams · JWT"]
      task["task-service :3002<br/>tasks · status · due-soon"]
      notif["notification-service :3003<br/>notifications · hourly cron"]
      udb[("user_db")]
      tdb[("task_db")]
      ndb[("notification_db")]
      user --- udb
      task --- tdb
      notif --- ndb
      task -->|"① membership check"| user
      task -->|"② POST /notifications"| notif
      notif -->|"③ GET /tasks/due-soon"| task
      notif -->|"③ GET /users/:id"| user
    end
    subgraph obs["Observability"]
      direction LR
      cadv["cAdvisor<br/>CPU · memory"]
      prom["Prometheus :9090"]
      promtail["Promtail"]
      loki["Loki :3100"]
      graf["Grafana :3000<br/>dashboard + logs"]
      cadv --> prom --> graf
      promtail --> loki --> graf
    end
    app -.->|"/metrics · JSON logs"| obs
  end

  client -->|"HTTPS + JWT"| gw
  gw -->|"by path prefix"| app
  gw -.->|"/grafana"| obs
  b --> hub
  hub -.->|"pull :sha"| vm
  d -->|"compose pull + up"| vm
```

## Request flows

**Assign a task** (`PATCH /tasks/:id/assign`)
1. task-service checks the caller and the assignee are team members: `GET user-service/teams/:id/members/:userId` ①.
2. It saves `assignee_id` in `task_db`.
3. It calls `POST notification-service/notifications` ② with `type=assigned`. If that fails, the assignee is rolled back and the client gets **503**.
4. Every call forwards `X-Request-Id` and the caller's `Authorization` header, so one id appears in all three services' logs.

**Hourly reminder** (node-cron `0 * * * *`, or `POST /jobs/reminders/run`)
1. notification-service signs a short-lived service JWT.
2. `GET task-service/tasks/due-soon?hours=24` ③ returns unfinished, assigned tasks due in the next 24 h.
3. For each task without an existing reminder, `GET user-service/users/:id` ③ fetches the assignee's name.
4. It saves one `reminder` notification and increments `reminders_sent_total`.

**Dependency down:** any failed internal call (connection refused or 3 s timeout) returns **503** and writes one
`error` log line `{"message":"dependency failed","target":"user-service","requestId":...}`.
