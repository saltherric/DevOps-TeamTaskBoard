// Centralised Fetch helper. All calls use relative gateway paths (/user, /task, /notification).
const SERVICES = { user: "/user", task: "/task", notification: "/notification" };
const TOKEN_KEY = "tt_token";

let responseListener = () => {};
let unauthorizedListener = () => {};

export const onResponse = (fn) => (responseListener = fn);
export const onUnauthorized = (fn) => (unauthorizedListener = fn);
export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (t) => (t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY));

export class ApiError extends Error {
  constructor(message, status, requestId) {
    super(message);
    this.status = status;
    this.requestId = requestId;
  }
}

const FALLBACK = {
  400: "The request was invalid.",
  401: "You are not signed in, or your session expired.",
  403: "You do not have permission to do that.",
  404: "Not found.",
  409: "This conflicts with existing data.",
  500: "The server hit an unexpected error.",
  502: "A backend service is unreachable.",
  503: "A backend service is unavailable.",
  504: "A backend service timed out.",
};

/**
 * request("task", "/tasks?teamId=1", { method, body, auth })
 * Resolves with parsed JSON (or null for 204). Rejects with ApiError.
 */
export async function request(service, path, { method = "GET", body, auth = true } = {}) {
  const url = SERVICES[service] + path;
  const headers = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const token = getToken();
  if (auth && token) headers.Authorization = `Bearer ${token}`;

  let res;
  try {
    res = await fetch(url, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
  } catch {
    responseListener({ status: 0, requestId: null, method, url, ok: false });
    throw new ApiError("Cannot reach the server. Check your connection.", 0, null);
  }

  const requestId = res.headers.get("X-Request-Id");
  responseListener({ status: res.status, requestId, method, url, ok: res.ok });

  let data = null;
  const text = res.status === 204 ? "" : await res.text();
  if (text) {
    try { data = JSON.parse(text); } catch { data = null; }
  }

  if (!res.ok) {
    if (res.status === 401 && auth && token) unauthorizedListener();
    const msg = (data && (data.error || data.message)) || FALLBACK[res.status] || `Request failed (${res.status}).`;
    throw new ApiError(msg, res.status, requestId);
  }
  return data;
}

export const get = (svc, p, o) => request(svc, p, { ...o, method: "GET" });
export const post = (svc, p, body, o) => request(svc, p, { ...o, method: "POST", body });
export const patch = (svc, p, body, o) => request(svc, p, { ...o, method: "PATCH", body });
export const del = (svc, p, o) => request(svc, p, { ...o, method: "DELETE" });
