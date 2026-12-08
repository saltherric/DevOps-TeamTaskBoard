import * as api from "./api.js";
import { getUser } from "./auth.js";
import { renderBoard } from "./tasks.js";
import { $, $$, esc, icon, openModal, emptyState, toast, copyText } from "./ui.js";

// The backend has no "list teams" / "list members" endpoints, so references live in localStorage.
const teamsKey = () => `tt_teams_${getUser()?.id}`;
const membersKey = (teamId) => `tt_members_${teamId}`;
const read = (k) => { try { return JSON.parse(localStorage.getItem(k)) || []; } catch { return []; } };

export const getTeams = () => read(teamsKey());
export const getTeam = (id) => getTeams().find((t) => String(t.id) === String(id));
function saveTeam(team) {
  const list = getTeams().filter((t) => t.id !== team.id);
  list.unshift({ id: team.id, name: team.name });
  localStorage.setItem(teamsKey(), JSON.stringify(list));
}
function removeTeam(id) {
  localStorage.setItem(teamsKey(), JSON.stringify(getTeams().filter((t) => String(t.id) !== String(id))));
}
export function getMembers(teamId) {
  const list = read(membersKey(teamId));
  const me = getUser();
  if (me && !list.some((m) => m.userId === me.id)) list.unshift({ userId: me.id, role: null });
  return list;
}
function saveMember(teamId, member) {
  const list = read(membersKey(teamId)).filter((m) => m.userId !== member.userId);
  list.push(member);
  localStorage.setItem(membersKey(teamId), JSON.stringify(list));
}

// ---------- My Teams ----------
export function renderTeams(view, navigate) {
  const teams = getTeams();
  view.innerHTML = `
    <div class="page-head">
      <div><h1>My Teams</h1><p class="muted">Teams you created or opened on this device.</p></div>
      <div class="page-actions">
        <button class="btn btn-secondary" id="open-team">${icon("link", 16)}Open by ID</button>
        <button class="btn btn-primary" id="new-team">${icon("plus", 16)}New team</button>
      </div>
    </div>
    ${teams.length
      ? `<div class="team-grid">${teams.map((t) => `
          <article class="card team-card" data-team="${t.id}" tabindex="0">
            <div class="team-glyph">${esc(t.name.trim()[0]?.toUpperCase() || "T")}</div>
            <div class="team-info"><h3>${esc(t.name)}</h3><span class="chip mono">Team ID ${t.id}</span></div>
            <button class="btn btn-ghost btn-icon btn-xs team-forget" data-forget="${t.id}" title="Remove from this list" aria-label="Remove ${esc(t.name)} from this list">${icon("x", 14)}</button>
          </article>`).join("")}</div>`
      : emptyState({
          iconName: "users", title: "No teams yet",
          text: "Create your first team to start a board. Teams you are invited to can be opened with their ID.",
          action: `<button class="btn btn-primary" id="empty-new">${icon("plus", 16)}Create a team</button>`,
        })}`;

  const newTeam = () => openModal({
    title: "Create a team", submitLabel: "Create team",
    body: `<label class="field"><span>Team name</span><input name="name" placeholder="e.g. Platform squad" maxlength="80" /></label>
           <p class="hint">You become the team lead automatically.</p>`,
    async onSubmit(f, m) {
      const name = (f.get("name") || "").trim();
      if (!name) throw new Error("Team name is required.");
      const team = await api.post("user", "/teams", { name });
      saveTeam(team);
      (team.members || []).forEach((x) => saveMember(team.id, { userId: x.userId, role: x.role }));
      m.close();
      toast(`Team created. Team ID: ${team.id}`);
      navigate(`#/teams/${team.id}`);
    },
  });

  const openById = () => openModal({
    title: "Open an existing team", submitLabel: "Open team",
    body: `<label class="field"><span>Team ID</span><input name="id" inputmode="numeric" placeholder="e.g. 3" /></label>
           <label class="field"><span>Label <em>(optional)</em></span><input name="name" placeholder="A name for your own reference" maxlength="80" /></label>
           <p class="hint">Only teams you belong to will open.</p>`,
    async onSubmit(f, m) {
      const id = Number(f.get("id"));
      if (!Number.isInteger(id) || id <= 0) throw new Error("Enter a valid numeric team ID.");
      await api.get("task", `/tasks?teamId=${id}`); // membership check by the backend
      saveTeam({ id, name: (f.get("name") || "").trim() || `Team ${id}` });
      m.close();
      navigate(`#/teams/${id}`);
    },
  });

  $("#new-team", view).onclick = newTeam;
  $("#open-team", view).onclick = openById;
  const empty = $("#empty-new", view);
  if (empty) empty.onclick = newTeam;
  $$("[data-team]", view).forEach((c) => {
    const go = () => navigate(`#/teams/${c.dataset.team}`);
    c.addEventListener("click", go);
    c.addEventListener("keydown", (e) => { if (e.key === "Enter") go(); });
  });
  $$("[data-forget]", view).forEach((b) => b.addEventListener("click", (e) => {
    e.stopPropagation();
    removeTeam(b.dataset.forget);
    renderTeams(view, navigate);
  }));
}

// ---------- Team page ----------
export function renderTeamPage(view, teamId, navigate) {
  const team = getTeam(teamId) || { id: Number(teamId), name: `Team ${teamId}` };
  const teams = getTeams();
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
    const ms = getMembers(team.id);
    const me = getUser()?.id;
    $("#members", view).innerHTML = `
      <div class="members-head"><h2>Members</h2>
        <button class="btn btn-secondary btn-sm" id="add-member">${icon("userPlus", 16)}Add member</button></div>
      <div class="member-list">${ms.map((m) => `
        <span class="member"><span class="avatar avatar-sm">#${m.userId}</span>
        <span>User ${m.userId}${m.userId === me ? " (you)" : ""}</span>
        ${m.role ? `<span class="role role-${m.role}">${m.role}</span>` : ""}</span>`).join("")}</div>
      <p class="hint">Members are remembered on this device only; the API cannot list them.</p>`;
    $("#add-member", view).onclick = () => openModal({
      title: "Add a member", submitLabel: "Add member",
      body: `<label class="field"><span>User ID</span><input name="userId" inputmode="numeric" placeholder="Numeric user ID" /></label>
             <label class="field"><span>Role</span><select name="role"><option value="member">Member</option><option value="lead">Lead</option></select></label>
             <p class="hint">Only a team lead can add members.</p>`,
      async onSubmit(f, m) {
        const userId = Number(f.get("userId"));
        if (!Number.isInteger(userId) || userId <= 0) throw new Error("Enter a valid numeric user ID.");
        const res = await api.post("user", `/teams/${team.id}/members`, { userId, role: f.get("role") });
        saveMember(team.id, { userId: res.userId, role: res.role });
        m.close();
        toast(`User ${res.userId} added as ${res.role}`);
        drawMembers();
      },
    });
  };
  drawMembers();

  const board = renderBoard($("#board", view), { team, getMembers: () => getMembers(team.id), saveMember });
  $("#new-task", view).onclick = board.openCreate;
  $("#copy-team", view).onclick = async () => { await copyText(String(team.id)); toast("Team ID copied"); };
  const sw = $("#switch-team", view);
  if (sw) sw.onchange = () => navigate(`#/teams/${sw.value}`);
}
