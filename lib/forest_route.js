/**
 * /api/forest: the Forest's one door (docs/build/SPEC.md section 12, task 8a). Hagen signs in with the
 * magic link and a code from his authenticator app; the app sends that session's token.
 *
 *   GET                         Authorization: Bearer <Hagen's session token>
 *     200 { view }              the whole business (lib/forest.js forestView), with view.columns:
 *                               Attack, Defense and Infrastructure (lib/forest_rooms.js, task 8b)
 *   GET ?room=money             200 { money }      MRR, proven against billed, exits, failed payments, cost per client
 *   GET ?room=learning          200 { learning }   what buyers said on demos and calls, where they stop ordering
 *   GET ?room=activity[&q=]     200 { log }        every action across all clients, newest first, searched
 *   GET ?client=<id>[&account=<name>]
 *     200 { view, viewing }     that client's own screens as they see them (lib/owner.js ownerView),
 *                               read-only: this door takes no writes for a client, so nothing here can
 *                               change one
 *   GET ?push=1                 200 { key }        the VAPID public key a device subscribes with
 *                                                  (null: push is not switched on here)
 *   POST { push: { subscription, device } }      this device's alerts on (task 8c): 200 { push: { on: true } }
 *   POST { push: { off: <endpoint> } }           this device's alerts off: 200 { push: { on: false } }
 *                               the only writes this door takes, and only to Hagen's own devices
 *   401 { need: "signin" }      no session, or one that has expired
 *   401 { need: "code", say }   Hagen, signed in but not yet with his second factor
 *   403 { say }                 a session that is not a founder's
 *   404 { say }                 no such client
 *   405 { say }                 anything but GET, or a POST that is not about alerts
 *   422 { say }                 a browser subscription that can't be used
 *   503 { say }                 not configured, or the database's gate is not in place yet
 *
 * Who may see it is decided in the database: public.forest_access() (supabase/migrations/
 * 20261204000003_founders.sql), called with the session's own token. Nothing is read until it says "ok".
 */
import { viewFor } from "./owner_route.js";
import { Said, readSubscription } from "./owner_push.js";
import { vapidOf } from "./push.js";
import { forestView } from "./forest.js";
import { activityLog, columnsView, learningView, moneyView } from "./forest_rooms.js";

export const FOREST_ENV = ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

/**
 * deps:
 *   access(token) -> "ok" | "second_factor" | "none" | "expired" | null (the gate could not be asked)
 *   rows(now)     -> the rows forestView takes (lib/forest_data.js)
 *   money(now)    -> what Money adds to them: usage, logged minutes, cost rates
 *   log(now)      -> the last 30 days of actions and MCP requests
 *   makeStore()   -> the agent's store, for one client's own screens
 *   devices       -> Hagen's devices (lib/founder_push.js store): putDevice, dropDevice
 */
export async function handleForest(request, { env = {}, access, rows, money, log, makeStore, devices, now = () => new Date() }) {
  if (request.method !== "GET" && request.method !== "POST") return json({ say: "The Forest only reads." }, 405);
  if (FOREST_ENV.some((k) => !env[k]) || !access) return json({ say: "The Forest isn't set up here yet." }, 503);
  const token = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (!token) return json({ need: "signin" }, 401);
  const gate = await access(token);
  if (gate === "expired") return json({ need: "signin" }, 401);
  if (gate === "second_factor") return json({ need: "code", say: "Enter the code from your authenticator app." }, 401);
  if (gate === "none") return json({ say: "This page is Hagen's." }, 403);
  if (gate !== "ok") return json({ say: "The Forest's door isn't in place yet: its database change is waiting to be applied." }, 503);

  const at = now();
  const url = new URL(request.url);
  if (request.method === "POST") {
    try { return await alerts(request, { devices, at }); } catch (err) {
      console.error("forest alerts:", err?.message ?? err);
      return json({ say: "Alerts didn't change. Try again in a minute." }, 500);
    }
  }
  if (url.searchParams.get("push")) return json({ key: vapidOf(env)?.publicKey ?? null });
  const client = url.searchParams.get("client");
  try {
    if (client) {
      if (!UUID.test(client)) return json({ say: "No such client." }, 404);
      const store = makeStore();
      const who = await store.contact(client);
      if (!who) return json({ say: "No such client." }, 404);
      const view = await viewFor(store, client, { business: who.business, name: who.name ?? null }, at, url.searchParams.get("account"));
      return json({ view, viewing: { client, business: who.business } });
    }
    const room = url.searchParams.get("room");
    if (room === "money") {
      const [r, m] = await Promise.all([rows(at), money(at)]);
      return json({ money: moneyView({ ...r, ...m }, { now: at }) });
    }
    if (room === "learning") return json({ learning: learningView(await rows(at), { now: at }) });
    if (room === "activity") {
      const [r, l] = await Promise.all([rows(at), log(at)]);
      return json({ log: activityLog({ ...r, ...l }, { q: (url.searchParams.get("q") ?? "").slice(0, 120) }) });
    }
    const r = await rows(at);
    return json({ view: { ...forestView(r, { now: at }), columns: columnsView(r, { now: at }) } });
  } catch (err) {
    console.error("forest:", err?.message ?? err);
    return json({ say: "The Forest didn't open. Try again in a minute." }, 500);
  }
}

/** This device's alerts on or off: the one thing the Forest writes, and only to Hagen's own devices. */
async function alerts(request, { devices, at }) {
  let body = null;
  try { body = await request.json(); } catch { /* not JSON */ }
  const push = body?.push;
  if (!push || typeof push !== "object" || !devices) return json({ say: "The Forest only reads." }, 405);
  if (typeof push.off === "string") {
    await devices.dropDevice(push.off.slice(0, 1000));
    return json({ push: { on: false } });
  }
  let sub;
  try { sub = readSubscription(push.subscription); } catch (err) { if (err instanceof Said) return json({ say: err.message }, 422); throw err; }
  await devices.putDevice({ ...sub, device: typeof push.device === "string" ? push.device.slice(0, 120) : null, created_at: at.toISOString() });
  return json({ push: { on: true } });
}
