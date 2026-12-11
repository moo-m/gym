import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, isSupabaseConfigured } from "./config.js";

const SESSION_KEY = "stars-power-gym.supabase-session.v1";
let session = null;

function loadSession() {
  if (session) return session;
  try { session = JSON.parse(sessionStorage.getItem(SESSION_KEY) || "null"); } catch { session = null; }
  return session;
}
function saveSession(value) {
  session = value;
  if (value) sessionStorage.setItem(SESSION_KEY, JSON.stringify(value));
  else sessionStorage.removeItem(SESSION_KEY);
}
function apiUrl(path) { return `${SUPABASE_URL.replace(/\/$/, "")}/${path.replace(/^\//, "")}`; }
async function parseResponse(response) {
  const text = await response.text();
  let payload = null;
  try { payload = text ? JSON.parse(text) : null; } catch { payload = text; }
  if (!response.ok) {
    const message = payload?.msg || payload?.message || payload?.error_description || payload?.error || `فشل الاتصال بـSupabase (${response.status}).`;
    throw new Error(String(message));
  }
  return payload;
}
function headers(token = null, extra = {}) {
  return { apikey: SUPABASE_PUBLISHABLE_KEY, ...(token ? { Authorization: `Bearer ${token}` } : {}), ...extra };
}

export async function signInWithPassword(email, password) {
  if (!isSupabaseConfigured()) throw new Error("أكمل إعداد عنوان Supabase والمفتاح العام في js/config.js أولًا.");
  const response = await fetch(apiUrl("auth/v1/token?grant_type=password"), {
    method: "POST",
    headers: headers(null, { "Content-Type": "application/json" }),
    body: JSON.stringify({ email: email.trim(), password }),
  });
  const result = await parseResponse(response);
  saveSession({
    access_token: result.access_token,
    refresh_token: result.refresh_token,
    expires_at: Math.floor(Date.now() / 1_000) + Number(result.expires_in || 3600),
    user: result.user,
  });
  return result.user;
}

async function refreshSession() {
  const current = loadSession();
  if (!current?.refresh_token) return null;
  const response = await fetch(apiUrl("auth/v1/token?grant_type=refresh_token"), {
    method: "POST",
    headers: headers(null, { "Content-Type": "application/json" }),
    body: JSON.stringify({ refresh_token: current.refresh_token }),
  });
  const result = await parseResponse(response);
  saveSession({
    access_token: result.access_token,
    refresh_token: result.refresh_token,
    expires_at: Math.floor(Date.now() / 1_000) + Number(result.expires_in || 3600),
    user: result.user,
  });
  return session;
}
async function accessToken() {
  if (!isSupabaseConfigured()) throw new Error("إعداد Supabase غير مكتمل.");
  let current = loadSession();
  if (!current?.access_token) throw new Error("انتهت الجلسة. سجّل الدخول مجددًا.");
  if (Number(current.expires_at || 0) <= Math.floor(Date.now() / 1_000) + 60) current = await refreshSession();
  if (!current?.access_token) throw new Error("انتهت الجلسة. سجّل الدخول مجددًا.");
  return current.access_token;
}
export async function getCurrentUser() {
  const token = await accessToken();
  const response = await fetch(apiUrl("auth/v1/user"), { headers: headers(token) });
  const user = await parseResponse(response);
  const current = loadSession();
  saveSession({ ...current, user });
  return user;
}
export async function signOut() {
  const current = loadSession();
  try {
    if (current?.access_token && isSupabaseConfigured()) {
      await fetch(apiUrl("auth/v1/logout"), { method: "POST", headers: headers(current.access_token) });
    }
  } finally { saveSession(null); }
}
export function clearSession() { saveSession(null); }
export function hasSavedSession() { return Boolean(loadSession()?.access_token); }

export async function selectRows(table, params = {}) {
  const token = await accessToken();
  const query = new URLSearchParams({ select: "*", ...params });
  const response = await fetch(apiUrl(`rest/v1/${encodeURIComponent(table)}?${query}`), { headers: headers(token) });
  return (await parseResponse(response)) ?? [];
}
export async function insertRow(table, values) {
  const token = await accessToken();
  const response = await fetch(apiUrl(`rest/v1/${encodeURIComponent(table)}`), {
    method: "POST", headers: headers(token, { "Content-Type": "application/json", Prefer: "return=representation" }), body: JSON.stringify(values),
  });
  return parseResponse(response);
}
export async function updateRows(table, filters, values) {
  const token = await accessToken();
  const query = new URLSearchParams(filters);
  const response = await fetch(apiUrl(`rest/v1/${encodeURIComponent(table)}?${query}`), {
    method: "PATCH", headers: headers(token, { "Content-Type": "application/json", Prefer: "return=representation" }), body: JSON.stringify(values),
  });
  return parseResponse(response);
}
export async function callRpc(name, args) {
  const token = await accessToken();
  const response = await fetch(apiUrl(`rest/v1/rpc/${encodeURIComponent(name)}`), {
    method: "POST", headers: headers(token, { "Content-Type": "application/json" }), body: JSON.stringify(args),
  });
  return parseResponse(response);
}
