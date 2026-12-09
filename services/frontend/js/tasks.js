import * as api from "./api.js";
import { $, $$, esc, icon, openModal, emptyState, spinner, toast, formatDate } from "./ui.js";

const COLUMNS = [
  { key: "todo", label: "To Do" },
  { key: "doing", label: "Doing" },
  { key: "done", label: "Done" },
];
const label = (s) => COLUMNS.find((c) => c.key === s)?.label || s;

// <input type="datetime-local"> wants local time without the zone, e.g. 2026-12-10T14:30.
function toLocalInput(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
}

export function renderBoard(container, { team, members }) {
  const getMembers = () => members;
  const nameOf = (id) => members.find((m) => m.userId === id)?.name || `User ${id}`;
  let tasks = [];

  const memberOptions = (selected = "", withNone = true) => {
    const ms = getMembers();
    return (withNone ? `<option value="">Unassigned</option>` : "") +
      ms.map((m) => `<option value="${m.userId}" ${String(selected) === String(m.userId) ? "selected" : ""}>${esc(m.name)}</option>`).join("");
  };

  async function load() {
    container.innerHTML = `<div class="board-loading">${spinner("Loading tasks")}</div>`;
    try {
      tasks = await api.get("task", `/tasks?teamId=${team.id}`);
      draw();
    } catch (e) {
      container.innerHTML = emptyState({
        iconName: "alert", title: e.status === 403 ? "You are not a member of this team" : "Could not load tasks",
        text: e.message, action: `<button class="btn btn-secondary" id="retry">${icon("refresh", 16)}Try again</button>`,
      });
      $("#retry", container).onclick = load;
    }
  }

  function card(t) {
    const overdue = t.dueDate && t.status !== "done" && new Date(t.dueDate) < new Date();
    return `
      <article class="task status-${t.status}" draggable="true" data-id="${t.id}">
        <div class="task-top"><h4 data-open="${t.id}" tabindex="0">${esc(t.title)}</h4>
          <div class="task-tools">
            <button class="btn btn-ghost btn-icon btn-xs" data-edit="${t.id}" title="Edit task" aria-label="Edit task">${icon("pencil", 14)}</button>
            <button class="btn btn-ghost btn-icon btn-xs" data-delete="${t.id}" title="Delete task" aria-label="Delete task">${icon("trash", 14)}</button>
          </div></div>
        ${t.description ? `<p class="task-desc">${esc(t.description)}</p>` : ""}
        <div class="task-meta">
          <span class="chip mono">Task #${t.id}</span>
          <span class="chip ${t.assigneeId ? "" : "chip-muted"}">${icon("user", 12)}${t.assigneeId ? esc(nameOf(t.assigneeId)) : "Unassigned"}</span>
          ${t.dueDate ? `<span class="chip ${overdue ? "chip-danger" : ""}">${icon("calendar", 12)}${esc(formatDate(t.dueDate))}</span>` : ""}
        </div>
        <div class="task-actions">
          <select class="select select-sm status-select" data-status="${t.id}" aria-label="Change status">
            ${COLUMNS.map((c) => `<option value="${c.key}" ${c.key === t.status ? "selected" : ""}>${c.label}</option>`).join("")}
          </select>
          <button class="btn btn-secondary btn-sm" data-assign="${t.id}">${icon("userPlus", 14)}Assign</button>
        </div>
      </article>`;
  }

  function draw() {
    container.innerHTML = `<div class="board">${COLUMNS.map((c) => {
      const items = tasks.filter((t) => t.status === c.key);
      return `<section class="column col-${c.key}" data-col="${c.key}">
        <header class="col-head"><span class="dot"></span><h3>${c.label}</h3><span class="count">${items.length}</span></header>
        <div class="col-body">${items.length ? items.map(card).join("") :
          `<div class="col-empty">${c.key === "todo" ? "Nothing planned. Add a task to get going." : "Nothing here yet."}</div>`}</div>
      </section>`;
    }).join("")}</div>`;
    bind();
  }

  const byId = (id) => tasks.find((t) => t.id === Number(id));
  const replace = (u) => { tasks = tasks.map((t) => (t.id === u.id ? u : t)); draw(); };

  async function setStatus(id, status) {
    try { replace(await api.patch("task", `/tasks/${id}/status`, { status })); toast(`Moved to ${label(status)}`); }
    catch (e) { toast(e.message, "error"); draw(); }
  }

  function bind() {
    $$("[data-status]", container).forEach((s) => s.addEventListener("change", () => setStatus(s.dataset.status, s.value)));
    $$("[data-assign]", container).forEach((b) => b.addEventListener("click", () => openAssign(byId(b.dataset.assign))));
    $$("[data-edit]", container).forEach((b) => b.addEventListener("click", () => openEdit(byId(b.dataset.edit))));
    $$("[data-delete]", container).forEach((b) => b.addEventListener("click", () => openDelete(byId(b.dataset.delete))));
    $$("[data-open]", container).forEach((h) => {
      const go = () => openDetails(h.dataset.open);
      h.addEventListener("click", go);
      h.addEventListener("keydown", (e) => { if (e.key === "Enter") go(); });
    });
    // Optional drag and drop between columns.
    $$(".task", container).forEach((el) => {
      el.addEventListener("dragstart", (e) => { e.dataTransfer.setData("text/plain", el.dataset.id); el.classList.add("dragging"); });
      el.addEventListener("dragend", () => el.classList.remove("dragging"));
    });
    $$("[data-col]", container).forEach((col) => {
      col.addEventListener("dragover", (e) => { e.preventDefault(); col.classList.add("drop"); });
      col.addEventListener("dragleave", () => col.classList.remove("drop"));
      col.addEventListener("drop", (e) => {
        e.preventDefault(); col.classList.remove("drop");
        const t = byId(e.dataTransfer.getData("text/plain"));
        if (t && t.status !== col.dataset.col) setStatus(t.id, col.dataset.col);
      });
    });
  }

  function openCreate() {
    openModal({
      title: "New task", submitLabel: "Create task",
      body: `<label class="field"><span>Title</span><input name="title" maxlength="120" placeholder="What needs doing?" /></label>
        <label class="field"><span>Description <em>(optional)</em></span><textarea name="description" rows="3" placeholder="Add a little context"></textarea></label>
        <div class="field-row">
          <label class="field"><span>Due date <em>(optional)</em></span><input name="dueDate" type="datetime-local" /></label>
          <label class="field"><span>Assignee <em>(optional)</em></span><select name="assignee">${memberOptions()}</select></label>
        </div>`,
      async onSubmit(f, m) {
        const title = (f.get("title") || "").trim();
        if (!title) throw new Error("Title is required.");
        const body = { teamId: team.id, title };
        const desc = (f.get("description") || "").trim();
        if (desc) body.description = desc;
        if (f.get("dueDate")) body.dueDate = new Date(f.get("dueDate")).toISOString();
        const assignee = Number(f.get("assignee"));
        if (assignee) body.assigneeId = assignee;
        const t = await api.post("task", "/tasks", body);
        tasks.push(t); draw(); m.close();
        toast(`Task #${t.id} created`);
      },
    });
  }

  function openAssign(t) {
    openModal({
      title: `Assign "${t.title}"`, submitLabel: "Assign",
      body: `<label class="field"><span>Team member</span><select name="member">${memberOptions(t.assigneeId, false)}</select></label>
        <p class="hint">The assignee must belong to this team. They will receive a notification.</p>`,
      async onSubmit(f, m) {
        const id = Number(f.get("member"));
        if (!Number.isInteger(id) || id <= 0) throw new Error("Choose a team member.");
        replace(await api.patch("task", `/tasks/${t.id}/assign`, { assigneeId: id }));
        m.close(); toast(`Assigned to ${nameOf(id)}`);
      },
    });
  }

  function openEdit(t) {
    openModal({
      title: "Edit task", submitLabel: "Save changes",
      body: `<label class="field"><span>Title</span><input name="title" maxlength="120" value="${esc(t.title)}" /></label>
        <label class="field"><span>Description <em>(optional)</em></span><textarea name="description" rows="3">${esc(t.description || "")}</textarea></label>
        <label class="field"><span>Due date <em>(optional)</em></span><input name="dueDate" type="datetime-local" value="${toLocalInput(t.dueDate)}" /></label>`,
      async onSubmit(f, m) {
        const title = (f.get("title") || "").trim();
        if (!title) throw new Error("Title is required.");
        const due = f.get("dueDate");
        replace(await api.patch("task", `/tasks/${t.id}`, {
          title,
          description: (f.get("description") || "").trim() || null,
          dueDate: due ? new Date(due).toISOString() : null,
        }));
        m.close(); toast("Task updated");
      },
    });
  }

  function openDelete(t) {
    openModal({
      title: "Delete task", submitLabel: "Delete", danger: true,
      body: `<p>Delete <strong>${esc(t.title)}</strong> (#${t.id})? This cannot be undone.</p>`,
      async onSubmit(_f, m) {
        await api.del("task", `/tasks/${t.id}`);
        tasks = tasks.filter((x) => x.id !== t.id); draw(); m.close(); toast("Task deleted");
      },
    });
  }

  async function openDetails(id) {
    const m = openModal({ title: "Task details", hideSubmit: true, body: spinner("Loading task"), size: "modal-wide" });
    try {
      const t = await api.get("task", `/tasks/${id}`);
      $(".modal-body", m.el).innerHTML = `
        <div class="detail-head"><h3>${esc(t.title)}</h3><span class="pill pill-${t.status}">${label(t.status)}</span></div>
        <p class="${t.description ? "" : "muted"}">${esc(t.description || "No description.")}</p>
        <dl class="detail-grid">
          <div><dt>Task ID</dt><dd class="mono">${t.id}</dd></div>
          <div><dt>Team ID</dt><dd class="mono">${t.teamId}</dd></div>
          <div><dt>Assignee</dt><dd>${t.assigneeId ? `${esc(nameOf(t.assigneeId))} <span class="mono muted">#${t.assigneeId}</span>` : "Unassigned"}</dd></div>
          <div><dt>Created by</dt><dd>${t.createdBy ? esc(nameOf(t.createdBy)) : "n/a"}</dd></div>
          <div><dt>Due</dt><dd>${t.dueDate ? esc(formatDate(t.dueDate)) : "No due date"}</dd></div>
          <div><dt>Created</dt><dd>${t.createdAt ? esc(formatDate(t.createdAt)) : "n/a"}</dd></div>
        </dl>`;
    } catch (e) {
      $(".modal-body", m.el).innerHTML = `<p class="form-error">${esc(e.message)}</p>`;
    }
  }

  load();
  return { openCreate, openDetails, reload: load };
}
