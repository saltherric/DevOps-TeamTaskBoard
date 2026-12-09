import * as api from "./api.js";
import { renderAuth, getUser, isLoggedIn, clearSession } from "./auth.js";
import { renderTeams, renderTeamPage } from "./teams.js";
import { renderNotifications, refreshBadge, runReminders, leaveNotifications, setBadge } from "./notifications.js";
import { $, $$, icon, fillIcons, initials, initStatusBar, updateStatusBar, toast } from "./ui.js";

const view = $("#view");
let pollTimer = null;

api.onResponse(updateStatusBar);
api.onUnauthorized(() => {
  clearSession();
  toast("Your session expired. Please log in again.", "error");
  route();
});

const navigate = (hash) => { if (location.hash === hash) route(); else location.hash = hash; };

function showAuth() {
  clearInterval(pollTimer); pollTimer = null;
  clearInterval(pollTimer);
  $("#app-shell").hidden = true;
  const a = $("#auth-screen");
  a.hidden = false;
  renderAuth(a, () => { location.hash = "#/teams"; route(); });
}

function showShell() {
  $("#auth-screen").hidden = true;
  $("#app-shell").hidden = false;
  const u = getUser();
  $("#user-name").textContent = u.name;
  $("#user-id").textContent = `ID ${u.id}`;
  $("#user-avatar").textContent = initials(u.name);
}

function route() {
  leaveNotifications();
  if (!isLoggedIn()) return showAuth();
  showShell();
  // #/teams/:id/tasks/:taskId opens the team board with that task's details on top.
  const [page, id, sub, taskId] = location.hash.replace(/^#\/?/, "").split("/");
  $$("[data-nav]").forEach((n) => n.classList.toggle("active", n.dataset.nav === (page === "notifications" ? "notifications" : "teams")));
  view.scrollTop = 0;
  if (page === "notifications") renderNotifications(view, navigate);
  else if (page === "teams" && /^\d+$/.test(id || "")) {
    renderTeamPage(view, id, navigate, sub === "tasks" && /^\d+$/.test(taskId || "") ? taskId : null);
  }
  else if (page === "teams") renderTeams(view, navigate);
  else navigate("#/teams");
  if (!pollTimer) pollTimer = setInterval(() => isLoggedIn() && refreshBadge(), 60000);
  if (page !== "notifications") refreshBadge();
}

function init() {
  fillIcons();
  initStatusBar();
  $("#btn-logout").innerHTML = icon("logout", 18);
  $("#btn-reminders").innerHTML = `${icon("play", 16)}Run reminders now`;
  $("#btn-reminders").addEventListener("click", (e) => runReminders(e.currentTarget));
  $("#btn-logout").addEventListener("click", () => {
    clearSession(); setBadge(0); clearInterval(pollTimer); pollTimer = null;
    location.hash = ""; route();
  });
  window.addEventListener("hashchange", route);
  document.body.dataset.state = "ready";
  route();
}
init();
