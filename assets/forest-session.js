// Hagen's Forest sign-in on this device (docs/history/SPEC.md section 12, task 8a), shared by the Forest
// (assets/forest-app.js) and the demo (assets/demo-app.js): the session the magic link and the authenticator
// code leave in this browser, refreshed when it is about to run out, and /api/forest asked with it. A browser
// with no Forest session gets 401 from forestApi and nothing else: the demo then shows the sample's figures.
export const SUPABASE_URL = "https://cgqvdnhgbfxikzdqqaws.supabase.co";
export const SUPABASE_KEY = "sb_publishable_byrEWlQDgM9fDW-2bwIA3w_XA0mrg5X";
const KEY = "hubricon_forest_session";

export const save = (s) => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private mode */ } };
export const load = () => { try { const s = JSON.parse(localStorage.getItem(KEY)); return s?.access_token ? s : null; } catch { return null; } };
export const forget = () => { try { localStorage.removeItem(KEY); } catch { /* private mode */ } };
export const keep = (d, s = {}) => save({ access_token: d.access_token, refresh_token: d.refresh_token || s.refresh_token, expires_at: d.expires_at || Math.floor(Date.now() / 1000) + (d.expires_in || 3600) });

export async function session() {
  const s = load();
  if (!s) return null;
  if (!s.expires_at || s.expires_at * 1000 > Date.now() + 60000) return s;
  if (!s.refresh_token) { forget(); return null; }
  try {
    const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
      method: "POST", headers: { apikey: SUPABASE_KEY, "content-type": "application/json" }, body: JSON.stringify({ refresh_token: s.refresh_token }),
    });
    if (!res.ok) throw new Error("expired");
    const d = await res.json();
    keep(d, s);
    return load();
  } catch { forget(); return null; }
}

export async function auth(path, method = "GET", body) {
  const s = await session();
  const res = await fetch(`${SUPABASE_URL}/auth/v1${path}`, {
    method, headers: { apikey: SUPABASE_KEY, authorization: `Bearer ${s?.access_token}`, ...(body ? { "content-type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = {};
  try { data = await res.json(); } catch { /* empty */ }
  return { ok: res.ok, data };
}

/** /api/forest with this device's session: { status, data }, 401 { need: "signin" } with none. */
export async function forestApi(query = "", body = null) {
  const s = await session();
  if (!s) return { status: 401, data: { need: "signin" } };
  const res = await fetch(`/api/forest${query}`, body
    ? { method: "POST", headers: { authorization: `Bearer ${s.access_token}`, "content-type": "application/json" }, body: JSON.stringify(body) }
    : { headers: { authorization: `Bearer ${s.access_token}` } });
  let data = {};
  try { data = await res.json(); } catch { /* a page, not JSON */ }
  return { status: res.status, data };
}
