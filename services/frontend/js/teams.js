import * as api from "./api.js";
import { getUser } from "./auth.js";
import { renderBoard } from "./tasks.js";
import { $, $$, esc, icon, openModal, emptyState, spinner, toast, copyText } from "./ui.js";

// Teams and members always come from the server (GET /user/teams, GET /user/teams/:id/members).
const fetchTeams = () => api.get("user", "/teams");
const fetchMembers = (teamId) => api.get("user", `/teams/${teamId}/members`);
const fetchTasks = (teamId) => api.get("task", `/tasks?teamId=${teamId}`);

const errorState = (e, retryId) => emptyState({
  iconName: "alert", title: "Could not load data", text: e.message,
  action: `<button class="btn btn-secondary" id="${retryId}">${icon("refresh", 16)}Try again</button>`,
});

// What the team is working on, shown under each card on My Teams.
function taskSummary(teamId, tasks) {
  if (!tasks.length) return `<p class="team-tasks-note">No tasks yet.</p>`;
  const count = (status) => tasks.filter((t) => t.status === status).length;
  const open = tasks.filter((t) => t.status !== "done");
  const shown = open.slice(0, 3);
  return `
    <div class="team-counts">
      <span class="pill pill-todo">${count("todo")} to do</span>
      <span class="pill pill-doing">${count("doing")} doing</span>
      <span class="pill pill-done">${count("done")} done</span>
    </div>
    ${shown.length ? `<ul class="team-task-list">${shown.map((t) => `
      <li><button type="button" class="team-task" data-goto="#/teams/${teamId}/tasks/${t.id}">
        <span class="dot dot-${t.status}"></span>${esc(t.title)}</button></li>`).join("")}</ul>`
      : `<p class="team-tasks-note">Everything is done.</p>`}
    ${open.length > shown.length ? `<p class="team-tasks-note">+${open.length - shown.length} more open</p>` : ""}`;
}

// ---------- My Teams ----------
export async function renderTeams(view, navigate) {
  view.innerHTML = `
    <div class="page-head">
      <div><h1>My Teams</h1><p class="muted">Every team you belong to.</p></div>
      <div class="page-actions"><button class="btn btn-primary" id="new-team">${icon("plus", 16)}New team</button></div>
    </div>
    <div id="teams-body">${spinner("Loading teams")}</div>`;

  const newTeam = () => openModal({
    title: "Create a team", submitLabel: "Create team",
    body: `<label class="field"><span>Team name</span><input name="name" placeholder="e.g. Platform squad" maxlength="80" /></label>
           <p class="hint">You become the team lead automatically.</p>`,
    async onSubmit(f, m) {
      const name = (f.get("name") || "").trim();
      if (!name) throw new Error("Team name is required.");
      const team = await api.post("user", "/teams", { name });
      m.close();
      toast(`Team created. Team ID: ${team.id}`);
      navigate(`#/teams/${team.id}`);
    },
  });
  $("#new-team", view).onclick = newTeam;

  const body = $("#teams-body", view);
  try {
    const teams = await fetchTeams();
    body.innerHTML = teams.length
      ? `<div class="team-grid">${teams.map((t) => `
          <article class="card team-card" data-team="${t.id}" tabindex="0">
            <div class="team-card-head">
              <div class="team-glyph">${esc(t.name.trim()[0]?.toUpperCase() || "T")}</div>
              <div class="team-info"><h3>${esc(t.name)}</h3>
                <div class="chips"><span class="chip mono">Team ID ${t.id}</span><span class="role role-${esc(t.role)}">${esc(t.role)}</span></div></div>
              ${t.role === "lead" ? `<div class="team-tools">
                <button type="button" class="btn btn-ghost btn-icon btn-xs" data-rename="${t.id}" title="Rename team" aria-label="Rename team">${icon("pencil", 14)}</button>
                <button type="button" class="btn btn-ghost btn-icon btn-xs" data-remove="${t.id}" title="Delete team" aria-label="Delete team">${icon("trash", 14)}</button>
              </div>` : ""}
            </div>
            <div class="team-tasks" data-tasks="${t.id}"><p class="team-tasks-note">Loading tasks...</p></div>
          </article>`).join("")}</div>`
      : emptyState({
          iconName: "users", title: "No teams yet",
          text: "Create your first team to start a board. Teams you are added to will show up here automatically.",
          action: `<button class="btn btn-primary" id="empty-new">${icon("plus", 16)}Create a team</button>`,
        });
    const empty = $("#empty-new", view);
    if (empty) empty.onclick = newTeam;
    const teamById = (id) => teams.find((t) => String(t.id) === id);
    $$("[data-team]", view).forEach((c) => {
      const go = () => navigate(`#/teams/${c.dataset.team}`);
      c.addEventListener("click", go);
      c.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target === c) go(); });
    });
    // These sit inside the clickable card, so stop the click from also opening the board.
    $$("[data-rename]", view).forEach((b) => b.addEventListener("click", (e) => {
      e.stopPropagation();
      renameTeam(teamById(b.dataset.rename), () => renderTeams(view, navigate));
    }));
    $$("[data-remove]", view).forEach((b) => b.addEventListener("click", (e) => {
      e.stopPropagation();
      deleteTeam(teamById(b.dataset.remove), () => renderTeams(view, navigate));
    }));
    // One request per team; a failing team only affects its own card.
    teams.forEach(async (t) => {
      const box = $(`[data-tasks="${t.id}"]`, view);
      try {
        box.innerHTML = taskSummary(t.id, await fetchTasks(t.id));
        $$("[data-goto]", box).forEach((b) => b.addEventListener("click", (e) => {
          e.stopPropagation();
          navigate(b.dataset.goto);
        }));
      } catch {
        box.innerHTML = `<p class="team-tasks-note">Could not load tasks.</p>`;
      }
    });
  } catch (e) {
    body.innerHTML = errorState(e, "retry-teams");
    $("#retry-teams", view).onclick = () => renderTeams(view, navigate);
  }
}

function renameTeam(team, done) {
  openModal({
    title: "Rename team", submitLabel: "Save",
    body: `<label class="field"><span>Team name</span><input name="name" maxlength="80" value="${esc(team.name)}" /></label>`,
    async onSubmit(f, m) {
      const name = (f.get("name") || "").trim();
      if (!name) throw new Error("Team name is required.");
      await api.patch("user", `/teams/${team.id}`, { name });
      m.close();
      toast("Team renamed");
      done();
    },
  });
}

function deleteTeam(team, done) {
  openModal({
    title: "Delete team", submitLabel: "Delete team", danger: true,
    body: `<p>Delete <strong>${esc(team.name)}</strong>? All of its tasks are deleted too and members lose access. This cannot be undone.</p>`,
    async onSubmit(_f, m) {
      // Tasks live in task-service, which checks membership, so they have to go before the team does.
      const tasks = await fetchTasks(team.id);
      for (const t of tasks) await api.del("task", `/tasks/${t.id}`);
      await api.del("user", `/teams/${team.id}`);
      m.close();
      toast(`Team "${team.name}" deleted`);
      done();
    },
  });
}

// ---------- Team page ----------
export async function renderTeamPage(view, teamId, navigate, openTaskId = null) {
  view.innerHTML = spinner("Loading team");
  let teams, members;
  try {
    [teams, members] = await Promise.all([fetchTeams(), fetchMembers(teamId)]);
  } catch (e) {
    view.innerHTML = errorState(e, "retry-team") + `<p style="text-align:center;margin-top:12px"><a class="btn btn-ghost" href="#/teams">${icon("back", 16)}Back to teams</a></p>`;
    $("#retry-team", view).onclick = () => renderTeamPage(view, teamId, navigate, openTaskId);
    return;
  }
  const team = teams.find((t) => String(t.id) === String(teamId)) || { id: Number(teamId), name: `Team ${teamId}` };
  const me = getUser()?.id;

  view.innerHTML = `
    <div class="page-head">
      <div class="team-title">
        <a class="btn btn-ghost btn-icon" href="#/teams" aria-label="Back to teams">${icon("back", 18)}</a>
        <div>
          <h1>${esc(team.name)}</h1>
          <div class="chips">
            <button class="chip mono chip-btn" id="copy-team" title="Copy team ID">Team ID ${team.id} ${icon("copy", 12)}</button>
          </div>
        </div>
      </div>
      <div class="page-actions">
        ${teams.length > 1 ? `<select id="switch-team" class="select" aria-label="Switch team">${teams.map((t) =>
          `<option value="${t.id}" ${String(t.id) === String(team.id) ? "selected" : ""}>${esc(t.name)}</option>`).join("")}</select>` : ""}
        <button class="btn btn-primary" id="new-task">${icon("plus", 16)}New task</button>
      </div>
    </div>
    <section class="members card" id="members"></section>
    <div id="board"></div>`;

  const drawMembers = () => {
    $("#members", view).innerHTML = `
      <div class="members-head"><h2>Members</h2>
        <button class="btn btn-secondary btn-sm" id="add-member">${icon("userPlus", 16)}Add member</button></div>
      <div class="member-list">${members.map((m) => `
        <span class="member" title="${esc(m.email || "")}"><span class="avatar avatar-sm">${esc((m.name || "?")[0].toUpperCase())}</span>
        <span>${esc(m.name)}${m.userId === me ? " (you)" : ""}</span>
        <span class="role role-${esc(m.role)}">${esc(m.role)}</span></span>`).join("")}</div>`;
    $("#add-member", view).onclick = () => openModal({
      title: "Add a member", submitLabel: "Add member",
      body: `<label class="field"><span>Email</span><input name="email" type="email" placeholder="teammate@example.com" autocomplete="off" /></label>
             <label class="field"><span>Role</span><select name="role"><option value="member">Member</option><option value="lead">Lead</option></select></label>
             <p class="hint">Only a team lead can add members. The person must already be registered.</p>`,
      async onSubmit(f, m) {
        const email = (f.get("email") || "").trim();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Enter a valid email address.");
        try {
          await api.post("user", `/teams/${team.id}/members`, { email, role: f.get("role") });
        } catch (e) {
          if (e.status === 404) throw new Error("No account with that email. They need to register first.");
          if (e.status === 409) throw new Error("That person is already a member of this team.");
          if (e.status === 403) throw new Error("Only a team lead can add members.");
          throw e;
        }
        members.splice(0, members.length, ...(await fetchMembers(team.id)));
        m.close();
        toast(`${email} added as ${f.get("role")}`);
        drawMembers();
      },
    });
  };
  drawMembers();

  const board = renderBoard($("#board", view), { team, members });
  $("#new-task", view).onclick = board.openCreate;
  if (openTaskId) {
    board.openDetails(openTaskId);
    // Drop the task from the URL so a refresh shows the plain board.
    history.replaceState(null, "", `#/teams/${team.id}`);
  }
  $("#copy-team", view).onclick = async () => { await copyText(String(team.id)); toast("Team ID copied"); };
  const sw = $("#switch-team", view);
  if (sw) sw.onchange = () => navigate(`#/teams/${sw.value}`);
}
