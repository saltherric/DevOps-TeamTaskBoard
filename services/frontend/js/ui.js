// Shared UI helpers: icons, escaping, dates, toasts, modals, status bar.
const ICONS = {
  logo: '<path d="m9 11 3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" x2="9" y1="12" y2="12"/>',
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  pencil: '<path d="M21.17 6.81a1 1 0 0 0-3.99-3.99L3.84 16.17a2 2 0 0 0-.5.83l-1.32 4.35a.5.5 0 0 0 .62.62l4.35-1.32a2 2 0 0 0 .83-.5z"/><path d="m15 5 4 4"/>',
  trash: '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>',
  userPlus: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><line x1="19" x2="19" y1="8" y2="14"/><line x1="22" x2="16" y1="11" y2="11"/>',
  user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  copy: '<rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
  play: '<polygon points="6 3 20 12 6 21 6 3"/>',
  calendar: '<rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  back: '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  alert: '<circle cx="12" cy="12" r="10"/><line x1="12" x2="12" y1="8" y2="12"/><line x1="12" x2="12.01" y1="16" y2="16"/>',
  clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
  refresh: '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
  inbox: '<polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>',
};

export const icon = (name, size = 18) =>
  `<svg class="icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ""}</svg>`;

export const esc = (v) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function fillIcons(root = document) {
  $$("[data-icon]", root).forEach((n) => { n.innerHTML = icon(n.dataset.icon); });
}

export const initials = (name) =>
  String(name || "?").trim().split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("") || "?";

export function formatDate(iso, withTime = true) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString(undefined, withTime
    ? { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }
    : { month: "short", day: "numeric", year: "numeric" });
}

export function timeAgo(iso) {
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (!Number.isFinite(s)) return "";
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 604800) return `${Math.floor(s / 86400)} d ago`;
  return formatDate(iso, false);
}

export function toast(message, type = "success") {
  const t = document.createElement("div");
  t.className = `toast toast-${type}`;
  t.innerHTML = `${icon(type === "success" ? "check" : "alert", 16)}<span>${esc(message)}</span>`;
  $("#toast-root").appendChild(t);
  setTimeout(() => { t.classList.add("leaving"); setTimeout(() => t.remove(), 250); }, type === "error" ? 6000 : 4000);
}

/**
 * Form modal. `body` is an HTML string. `onSubmit(formData, ctrl)` may throw; the message is shown inline.
 */
export function openModal({ title, body, submitLabel = "Save", danger = false, hideSubmit = false, onSubmit, size = "" }) {
  const root = $("#modal-root");
  const wrap = document.createElement("div");
  wrap.className = "modal-backdrop";
  wrap.innerHTML = `
    <form class="modal ${size}" role="dialog" aria-modal="true" aria-label="${esc(title)}" novalidate>
      <div class="modal-head"><h2>${esc(title)}</h2>
        <button type="button" class="btn btn-ghost btn-icon btn-xs" data-close aria-label="Close">${icon("x", 16)}</button></div>
      <div class="modal-body">${body}<p class="form-error" data-error hidden></p></div>
      <div class="modal-foot">
        <button type="button" class="btn btn-ghost" data-close>${hideSubmit ? "Close" : "Cancel"}</button>
        ${hideSubmit ? "" : `<button type="submit" class="btn ${danger ? "btn-danger" : "btn-primary"}">${esc(submitLabel)}</button>`}
      </div>
    </form>`;
  root.appendChild(wrap);
  requestAnimationFrame(() => wrap.classList.add("open"));

  const form = $("form", wrap);
  const errEl = $("[data-error]", wrap);
  const submitBtn = $('button[type="submit"]', wrap);
  const ctrl = {
    el: wrap,
    close() { wrap.classList.remove("open"); setTimeout(() => wrap.remove(), 180); document.removeEventListener("keydown", onKey); },
    error(msg) { errEl.textContent = msg; errEl.hidden = !msg; },
  };
  const onKey = (e) => { if (e.key === "Escape") ctrl.close(); };
  document.addEventListener("keydown", onKey);
  wrap.addEventListener("mousedown", (e) => { if (e.target === wrap) ctrl.close(); });
  $$("[data-close]", wrap).forEach((b) => b.addEventListener("click", ctrl.close));
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!onSubmit) return;
    ctrl.error("");
    setBusy(submitBtn, true);
    try { await onSubmit(new FormData(form), ctrl); }
    catch (err) { ctrl.error(err.message || "Something went wrong."); }
    finally { setBusy(submitBtn, false); }
  });
  const first = $("input:not([type=hidden]), select, textarea", wrap);
  (first || submitBtn)?.focus();
  return ctrl;
}

export function setBusy(btn, busy) {
  if (!btn) return;
  btn.disabled = busy;
  btn.classList.toggle("is-busy", busy);
}

export const spinner = (label = "Loading") => `<div class="loading"><span class="spinner"></span><span>${esc(label)}</span></div>`;

export function emptyState({ iconName, title, text, action = "" }) {
  return `<div class="empty"><div class="empty-art">${icon(iconName, 28)}</div><h3>${esc(title)}</h3><p>${esc(text)}</p>${action}</div>`;
}

export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); }
  catch {
    const ta = document.createElement("textarea");
    ta.value = text; document.body.appendChild(ta); ta.select();
    document.execCommand("copy"); ta.remove();
  }
}

// ---- Status bar (HTTP status + X-Request-Id of the latest request) ----
let lastRequestId = null;
export function initStatusBar() {
  $("#sb-copy").innerHTML = icon("copy", 14);
  $("#sb-copy").addEventListener("click", async () => {
    if (!lastRequestId) return;
    await copyText(lastRequestId);
    toast("Request ID copied");
  });
}
export function updateStatusBar({ status, requestId, method, url, ok }) {
  lastRequestId = requestId;
  const bar = $("#statusbar");
  bar.dataset.state = ok ? "ok" : "fail";
  $("#sb-status").textContent = status ? `HTTP ${status}` : "Network error";
  $("#sb-req").textContent = `${method} ${url}`;
  $("#sb-id").textContent = requestId || "not provided";
  $("#sb-copy").disabled = !requestId;
}
