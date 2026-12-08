import * as api from "./api.js";
import { getUser } from "./auth.js";
import { $, $$, esc, icon, emptyState, spinner, toast, timeAgo, formatDate, setBusy } from "./ui.js";

const TYPE = {
  assigned: { label: "Assigned", icon: "userPlus" },
  reminder: { label: "Reminder", icon: "clock" },
  status: { label: "Status", icon: "refresh" },
};
let current = null; // active page controller

export function setBadge(count) {
  const b = $("#nav-badge");
  b.textContent = count > 99 ? "99+" : count;
  b.hidden = !count;
}

export async function refreshBadge() {
  const u = getUser();
  if (!u) return;
  try {
    const unread = await api.get("notification", `/users/${u.id}/notifications?unread=true`);
    setBadge(unread.length);
  } catch { /* the status bar already shows the failure */ }
}

export function renderNotifications(view, navigate) {
  const user = getUser();
  let filter = "all";
  let items = [];
  view.innerHTML = `
    <div class="page-head">
      <div><h1>Notifications</h1><p class="muted">Assignments, reminders and status updates for user ${user.id}.</p></div>
      <div class="page-actions"><button class="btn btn-secondary" id="n-refresh">${icon("refresh", 16)}Refresh</button></div>
    </div>
    <div class="tabs tabs-inline"><button class="tab active" data-f="all">All</button><button class="tab" data-f="unread">Unread <span class="badge" id="tab-unread" hidden></span></button></div>
    <div id="n-list" class="n-list"></div>`;

  const list = $("#n-list", view);

  async function load() {
    list.innerHTML = spinner("Loading notifications");
    try {
      items = await api.get("notification", `/users/${user.id}/notifications${filter === "unread" ? "?unread=true" : ""}`);
      draw();
      if (filter === "all") setBadge(items.filter((n) => !n.isRead).length);
      else setBadge(items.length);
    } catch (e) {
      list.innerHTML = emptyState({ iconName: "alert", title: "Could not load notifications", text: e.message,
        action: `<button class="btn btn-secondary" id="n-retry">${icon("refresh", 16)}Try again</button>` });
      $("#n-retry", list).onclick = load;
    }
  }

  function draw() {
    if (!items.length) {
      list.innerHTML = emptyState({ iconName: "inbox", title: filter === "unread" ? "You are all caught up" : "No notifications yet",
        text: filter === "unread" ? "No unread notifications." : "You will see a note here when a task is assigned to you or is due soon." });
      return;
    }
    list.innerHTML = items.map((n) => {
      const t = TYPE[n.type] || { label: n.type, icon: "bell" };
      return `<article class="notif ${n.isRead ? "read" : "unread"}">
        <div class="notif-icon type-${esc(n.type)}">${icon(t.icon, 18)}</div>
        <div class="notif-main">
          <p class="notif-msg">${esc(n.message)}</p>
          <div class="notif-meta"><span class="pill pill-${esc(n.type)}">${esc(t.label)}</span>
            <span title="${esc(formatDate(n.createdAt))}">${esc(timeAgo(n.createdAt))}</span>
            ${n.taskId ? `<button class="chip chip-btn mono" data-task="${n.taskId}" title="Open this task's board">Task #${n.taskId} ${icon("link", 12)}</button>` : ""}</div>
        </div>
        ${n.isRead ? `<span class="muted small">Read</span>` : `<button class="btn btn-secondary btn-sm" data-read="${n.id}">${icon("check", 14)}Mark read</button>`}
      </article>`;
    }).join("");
    $$("[data-task]", list).forEach((b) => b.addEventListener("click", async () => {
      setBusy(b, true);
      try {
        const t = await api.get("task", `/tasks/${b.dataset.task}`);
        navigate(`#/teams/${t.teamId}`);
      } catch (e) {
        toast(e.status === 404 ? "That task no longer exists." : e.message, "error");
        setBusy(b, false);
      }
    }));
    $$("[data-read]", list).forEach((b) => b.addEventListener("click", async () => {
      setBusy(b, true);
      try { await api.patch("notification", `/notifications/${b.dataset.read}/read`); await load(); }
      catch (e) { toast(e.message, "error"); setBusy(b, false); }
    }));
  }

  $$("[data-f]", view).forEach((t) => t.addEventListener("click", () => {
    filter = t.dataset.f;
    $$("[data-f]", view).forEach((x) => x.classList.toggle("active", x === t));
    load();
  }));
  $("#n-refresh", view).onclick = load;
  current = { reload: load };
  load();
}

export const leaveNotifications = () => { current = null; };

// Header button: POST /notification/jobs/reminders/run
export async function runReminders(btn) {
  const idle = btn.innerHTML;
  btn.innerHTML = `<span class="spinner spinner-sm"></span>Running reminders`;
  setBusy(btn, true);
  try {
    const r = await api.post("notification", "/jobs/reminders/run");
    toast(`Reminders done: checked ${r.checked}, sent ${r.sent}, skipped ${r.skipped}.`);
    refreshBadge();
    current?.reload();
  } catch (e) {
    toast(`Reminder job failed: ${e.message}`, "error");
  } finally {
    btn.innerHTML = idle;
    setBusy(btn, false);
  }
}
