#!/usr/bin/env bash
# Team Task Board: end-to-end demo with curl.
#
#   scripts/demo.sh                                          # local compose stack (direct ports)
#   BASE=https://teamtaskboard.duckdns.org scripts/demo.sh   # production, through the HTTPS gateway
#   HOST=<ip> scripts/demo.sh                                # a host with ports 3001-3003 open
#   PAUSE=1 ...                                              # wait for Enter between steps (live presentation)
#   INSECURE=1 BASE=https://localhost ...                    # local gateway with its self-signed certificate
#
# Needs: bash, curl, node (for JSON parsing). Failure demo needs docker (local) or ssh + ~/.ssh/ttb_deploy (VM).
set -euo pipefail

if [ -n "${BASE:-}" ]; then
  # Gateway mode: one HTTPS address, the path prefix picks the service.
  BASE="${BASE%/}"
  USER_URL="$BASE/user"; TASK_URL="$BASE/task"; NOTIF_URL="$BASE/notification"
  HOST="${BASE#*://}"; HOST="${HOST%%/*}"
else
  HOST="${HOST:-localhost}"
  USER_URL="http://$HOST:3001"; TASK_URL="http://$HOST:3002"; NOTIF_URL="http://$HOST:3003"
fi
K=""; [ "${INSECURE:-0}" = "1" ] && K="-k"
SSH_KEY="${SSH_KEY:-$HOME/.ssh/ttb_deploy}"
PAUSE="${PAUSE:-0}"
RUN="$(date +%s)"
JSON='Content-Type: application/json'

bold() { printf '\n\033[1m== %s\033[0m\n' "$*"; }
pause() { if [ "$PAUSE" = "1" ]; then read -r -p "   [Enter] " _; fi; }
field() { node -e 'let d="";process.stdin.on("data",c=>d+=c).on("end",()=>{const v=process.argv[1].split(".").reduce((o,k)=>o&&o[k],JSON.parse(d));console.log(typeof v==="object"?JSON.stringify(v):v)})' "$1"; }
api() { # api METHOD URL [TOKEN] [BODY] [REQUEST_ID] -> prints body, sets $STATUS
  local method=$1 url=$2 token=${3:-} body=${4:-} rid=${5:-}
  local args=($K -s -o /tmp/ttb_body -w '%{http_code}' -X "$method" "$url")
  [ -n "$token" ] && args+=(-H "Authorization: Bearer $token")
  [ -n "$body" ] && args+=(-H "$JSON" -d "$body")
  [ -n "$rid" ] && args+=(-H "X-Request-Id: $rid")
  STATUS=$(curl "${args[@]}")
  cat /tmp/ttb_body
}
compose() { # run a docker compose command where the stack lives
  if [ "$HOST" = "localhost" ]; then docker compose "$@"
  else ssh -i "$SSH_KEY" -o StrictHostKeyChecking=accept-new "ubuntu@$HOST" "cd ~/team-task-board && docker compose $*"; fi
}

bold "0. Health (${BASE:-$HOST})"
for u in "$USER_URL" "$TASK_URL" "$NOTIF_URL"; do echo "   $(curl $K -s "$u/health")"; done
pause

bold "1. Register Alice and Bob"
ALICE_EMAIL="alice.$RUN@example.com"; BOB_EMAIL="bob.$RUN@example.com"
ALICE_ID=$(api POST "$USER_URL/auth/register" "" "{\"name\":\"Alice\",\"email\":\"$ALICE_EMAIL\",\"password\":\"secret123\"}" | field user.id)
BOB_ID=$(api POST "$USER_URL/auth/register" "" "{\"name\":\"Bob\",\"email\":\"$BOB_EMAIL\",\"password\":\"secret123\"}" | field user.id)
echo "   Alice id=$ALICE_ID  Bob id=$BOB_ID"
pause

bold "2. Login (JWT)"
ALICE=$(api POST "$USER_URL/auth/login" "" "{\"email\":\"$ALICE_EMAIL\",\"password\":\"secret123\"}" | field token)
BOB=$(api POST "$USER_URL/auth/login" "" "{\"email\":\"$BOB_EMAIL\",\"password\":\"secret123\"}" | field token)
echo "   Alice token: ${ALICE:0:24}…"
pause

bold "3. Alice creates a team, adds Bob"
TEAM_ID=$(api POST "$USER_URL/teams" "$ALICE" '{"name":"Demo Team"}' | field id)
echo "   team id=$TEAM_ID"
echo "   add Bob: $(api POST "$USER_URL/teams/$TEAM_ID/members" "$ALICE" "{\"userId\":$BOB_ID}")"
pause

bold "4. Create a task due in 1 hour, assign it to Bob"
DUE=$(node -e 'console.log(new Date(Date.now()+3600e3).toISOString())')
TASK_ID=$(api POST "$TASK_URL/tasks" "$ALICE" "{\"teamId\":$TEAM_ID,\"title\":\"Prepare demo\",\"dueDate\":\"$DUE\"}" | field id)
echo "   task id=$TASK_ID due $DUE"
RID="demo-assign-$RUN"
api PATCH "$TASK_URL/tasks/$TASK_ID/assign" "$ALICE" "{\"assigneeId\":$BOB_ID}" "$RID" >/dev/null
echo "   assign -> HTTP $STATUS  (X-Request-Id: $RID)"
pause

bold "5. Bob sees the 'assigned' notification"
api GET "$NOTIF_URL/users/$BOB_ID/notifications" "$BOB" | node -e 'let d="";process.stdin.on("data",c=>d+=c).on("end",()=>JSON.parse(d).forEach(n=>console.log("   #"+n.id,n.type,"-",n.message)))'
pause

bold "6. Run the reminder job now (normally hourly)"
echo "   $(api POST "$NOTIF_URL/jobs/reminders/run" "$ALICE")"
echo "   again (dedupe): $(api POST "$NOTIF_URL/jobs/reminders/run" "$ALICE")"
api GET "$NOTIF_URL/users/$BOB_ID/notifications" "$BOB" | node -e 'let d="";process.stdin.on("data",c=>d+=c).on("end",()=>JSON.parse(d).forEach(n=>console.log("   #"+n.id,n.type,"-",n.message)))'
pause

bold "7. Bob moves the task to done"
echo "   status: $(api PATCH "$TASK_URL/tasks/$TASK_ID/status" "$BOB" '{"status":"done"}' | field status)"
pause

bold "8. Generate traffic for Grafana (~20 s) — watch 'Request rate by service'"
end=$((SECONDS + 20))
while [ $SECONDS -lt $end ]; do
  curl $K -s -o /dev/null "$TASK_URL/tasks?teamId=$TEAM_ID" -H "Authorization: Bearer $ALICE" &
  curl $K -s -o /dev/null "$USER_URL/users/$BOB_ID" -H "Authorization: Bearer $ALICE" &
  curl $K -s -o /dev/null "$NOTIF_URL/users/$BOB_ID/notifications" -H "Authorization: Bearer $BOB" &
  wait; sleep 0.2
done
echo "   done"
pause

bold "9. Failure: stop user-service, then assign again"
compose stop user-service
RID503="demo-503-$RUN"
api PATCH "$TASK_URL/tasks/$TASK_ID/assign" "$ALICE" "{\"assigneeId\":$BOB_ID}" "$RID503"; echo
echo "   -> HTTP $STATUS (expected 503)"
echo "   Grafana: 'Service status' shows user-service DOWN (within ~15 s)."
echo "   Loki (Grafana > Explore, or the dashboard's requestId box = $RID503):"
echo "     {service=~\"user-service|task-service|notification-service\"} | json | requestId=\"$RID503\""
pause

bold "10. Restart user-service and recover"
compose start user-service
for _ in $(seq 1 30); do [ "$(curl $K -s -o /dev/null -w '%{http_code}' "$USER_URL/health")" = "200" ] && break; sleep 1; done
api GET "$TASK_URL/tasks/$TASK_ID" "$ALICE" >/dev/null
echo "   task-service -> user-service again: HTTP $STATUS (expected 200)"

bold "Done. Next: push a small change -> pipeline green -> new tag on Docker Hub."
