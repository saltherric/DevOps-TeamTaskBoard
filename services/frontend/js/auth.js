import * as api from "./api.js";
import { $, esc, icon, setBusy } from "./ui.js";

const USER_KEY = "tt_user";

export const getUser = () => {
  try { return JSON.parse(localStorage.getItem(USER_KEY)); } catch { return null; }
};
export const isLoggedIn = () => Boolean(api.getToken() && getUser());

function saveSession({ token, user }) {
  api.setToken(token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}
export function clearSession() {
  api.setToken(null);
  localStorage.removeItem(USER_KEY);
}

export async function login(email, password) {
  const data = await api.post("user", "/auth/login", { email, password }, { auth: false });
  saveSession(data);
  return data.user;
}
export async function register(name, email, password) {
  const data = await api.post("user", "/auth/register", { name, email, password }, { auth: false });
  saveSession(data);
  return data.user;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function renderAuth(container, onSuccess) {
  let mode = "login";
  const draw = () => {
    const reg = mode === "register";
    container.innerHTML = `
      <div class="auth-panel">
        <div class="auth-card">
          <div class="auth-brand"><img src="assets/images/logo.svg" width="36" height="36" alt="" /><span>TeamTask</span></div>
          <h1>${reg ? "Create your account" : "Welcome back"}</h1>
          <p class="muted">${reg ? "Start organising work with your team." : "Sign in to open your task boards."}</p>
          <div class="tabs" role="tablist">
            <button type="button" class="tab ${reg ? "" : "active"}" data-mode="login">Log in</button>
            <button type="button" class="tab ${reg ? "active" : ""}" data-mode="register">Register</button>
          </div>
          <form id="auth-form" novalidate>
            ${reg ? `<label class="field"><span>Name</span><input name="name" autocomplete="name" placeholder="Ada Lovelace" /></label>` : ""}
            <label class="field"><span>Email</span><input name="email" type="email" autocomplete="email" placeholder="you@company.com" /></label>
            <label class="field"><span>Password</span><input name="password" type="password" autocomplete="${reg ? "new-password" : "current-password"}" placeholder="${reg ? "At least 6 characters" : "Your password"}" /></label>
            <p class="form-error" id="auth-error" hidden></p>
            <button class="btn btn-primary btn-block" type="submit">${reg ? "Create account" : "Log in"}</button>
          </form>
        </div>
        <aside class="auth-aside">
          <div class="aside-inner">
            <div class="mini-board" aria-hidden="true">
              <div class="mini-col"><i></i><b></b><b class="short"></b></div>
              <div class="mini-col"><b></b><i class="accent"></i></div>
              <div class="mini-col"><b class="short"></b><b></b><b class="short"></b></div>
            </div>
            <h2>Plan it. Assign it. Ship it.</h2>
            <p>A focused board for small teams, with reminders that arrive before the deadline does.</p>
          </div>
        </aside>
      </div>`;
    container.querySelectorAll("[data-mode]").forEach((b) =>
      b.addEventListener("click", () => { mode = b.dataset.mode; draw(); }));
    $("#auth-form", container).addEventListener("submit", submit);
    $('[name="' + (reg ? "name" : "email") + '"]', container).focus();
  };

  async function submit(e) {
    e.preventDefault();
    const f = new FormData(e.target);
    const name = (f.get("name") || "").trim();
    const email = (f.get("email") || "").trim();
    const password = f.get("password") || "";
    const err = $("#auth-error", container);
    const show = (m) => { err.textContent = m; err.hidden = !m; };
    show("");
    if (mode === "register" && !name) return show("Please enter your name.");
    if (!EMAIL_RE.test(email)) return show("Please enter a valid email address.");
    if (!password) return show("Please enter your password.");
    if (mode === "register" && password.length < 6) return show("Password must be at least 6 characters.");
    const btn = $('button[type="submit"]', container);
    setBusy(btn, true);
    try {
      const user = mode === "register" ? await register(name, email, password) : await login(email, password);
      onSuccess(user);
    } catch (ex) {
      show(ex.message);
    } finally {
      setBusy(btn, false);
    }
  }
  draw();
}
