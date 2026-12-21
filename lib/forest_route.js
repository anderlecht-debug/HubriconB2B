/**
 * /api/forest: the Forest's one door (docs/history/SPEC.md section 12, task 8a). Hagen signs in with the
 * magic link and a code from his authenticator app; the app sends that session's token.
 *
 *   GET                         Authorization: Bearer <Hagen's session token>
 *     200 { view }              the whole business (lib/forest.js forestView), with view.columns:
 *                               the files and their own AI (lib/forest_rooms.js, task 8b)
 *   GET ?room=money             200 { money }      MRR, billed, exits, failed payments, cost per client
 *   GET ?room=learning          200 { learning }   what buyers said on demos and calls, where they stop ordering
 *   GET ?room=argo              200 { argo }       each business's release, files and kept lists (docs/build/ARGO.md)
 *   GET ?room=activity[&q=]     200 { log }        every action across all clients, newest first, searched
 *   GET ?room=caller            200 { caller }     the lead to call, the one after it, the day so far (task 9b;
 *                                                  lib/caller_data.js callerState)
 *   GET ?demo=<Meet id>         200 { demo }       the prospect a booked Meet's demo is filled with (task 9c)
 *   GET ?meet=<Meet id>         200 { booked }     a Meet booked on a call or on the site, opened from Hagen's
 *                                                  alert: the invite, the text to send and the demo (task 10a)
 *   GET ?drop=<event id>        200 { dropped }    a file dropped on /start by a visitor who said yes to a text:
 *                                                  the range and the follow-up prepared for Hagen (task 10b)
 *   GET ?client=<id>[&account=<name>]
 *     200 { view, viewing }     that client's own screens as they see them (lib/owner.js ownerView),
 *                               read-only: this door takes no writes for a client, so nothing here can
 *                               change one
 *   GET ?push=1                 200 { key }        the VAPID public key a device subscribes with
 *                                                  (null: push is not switched on here)
 *   POST { push: { subscription, device } }      this device's alerts on (task 8c): 200 { push: { on: true } }
 *   POST { push: { off: <endpoint> } }           this device's alerts off: 200 { push: { on: false } }
 *   POST { call: { lead, outcome, step, objections, newObjection, note, block, okToText, callbackAt, referral } }
 *                               a call's outcome, saved (lib/caller.js afterCall): 200 { caller } with the next lead;
 *                               a Meet booked takes meet: { at, email } and adds booked: the invite, the message for
 *                               Hagen to text with the Meet's own file link (lib/meet_token.js, sealed with
 *                               CHECKOUT_TOKEN_SECRET), and the demo (lib/meet.js)
 *   POST { callerSettings: { callbackNumber, meetLink, clientsLine } }          200 { settings }
 *   POST { demoDone: { meet, answers: [{ question, answer }] } }               200 { saved }
 *                               the demo's discovery answers (task 10d), kept for the learning room
 *                               the writes this door takes: Hagen's own devices, his own calls and the caller's
 *                               settings, never a client's
 *   401 { need: "signin" }      no session, or one that has expired
 *   401 { need: "code", say }   Hagen, signed in but not yet with his second factor
 *   403 { say }                 a session that is not a founder's
 *   404 { say }                 no such client, or no such lead
 *   405 { say }                 anything but GET, or a POST that is not one of the above
 *   422 { say }                 a browser subscription that can't be used, an unknown outcome, a setting refused
 *   503 { say }                 not configured, or the database's gate is not in place yet
 *
 * Who may see it is decided in the database: public.forest_access() (supabase/migrations/
 * 20261204000003_founders.sql), called with the session's own token. Nothing is read until it says "ok".
 */
import { viewFor } from "./owner_route.js";
import { Said, readSubscription } from "./owner_push.js";
import { vapidOf } from "./push.js";
import { forestView } from "./forest.js";
import { activityLog, argoView, columnsView, learningView, moneyView } from "./forest_rooms.js";
import { OUTCOME_KEYS } from "./caller.js";
import { Refused, bookedFor, callerState, demoFor, saveCall, saveDemo, saveSettings } from "./caller_data.js";
import { readAnswers } from "./demo.js";
import { followUp } from "./book.js";
import { meetSecret } from "./meet_token.js";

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
 *   caller        -> the call list and its log (lib/caller_data.js store)
 */
export async function handleForest(request, { env = {}, access, rows, money, log, argo = null, makeStore, devices, caller, now = () => new Date() }) {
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
    let body = null;
    try { body = await request.json(); } catch { /* not JSON */ }
    if (body?.demoDone) {
      try { return await demoDone(body.demoDone, { caller, at }); } catch (err) {
        console.error("forest demo:", err?.message ?? err);
        return json({ say: "That didn't save. Try it again." }, 500);
      }
    }
    if (body?.call || body?.callerSettings) {
      try { return await calls(body, { caller, at, secret: meetSecret(env) }); } catch (err) {
        console.error("forest caller:", err?.message ?? err);
        return json({ say: "That didn't save. Try it again." }, 500);
      }
    }
    try { return await alerts(body, { devices, at }); } catch (err) {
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
    if (room === "argo") {
      if (!argo) return json({ say: "Argo isn't set up here yet." }, 503);
      const [r, a] = await Promise.all([rows(at), argo(at)]);
      return json({ argo: argoView({ ...r, ...a }, { now: at }) });
    }
    const dropId = url.searchParams.get("drop");
    if (dropId) {
      if (!caller || !/^\d{1,18}$/.test(dropId)) return json({ say: "No such file." }, 404);
      const e = await caller.dropped(dropId);
      if (!e) return json({ say: "No such file." }, 404);
      return json({ dropped: { at: e.occurred_at, ...e.payload, message: followUp(e.payload, { now: now() }) } });
    }
    const meetId = url.searchParams.get("meet");
    if (meetId) {
      if (!caller || !UUID.test(meetId)) return json({ say: "No such Meet." }, 404);
      const b = await bookedFor(caller, meetId, { now: now(), secret: meetSecret(env) });
      return b ? json({ booked: b }) : json({ say: "No such Meet." }, 404);
    }
    const demo = url.searchParams.get("demo");
    if (demo) {
      if (!caller || !UUID.test(demo)) return json({ say: "No such Meet." }, 404);
      const d = await demoFor(caller, demo);
      return d ? json({ demo: d }) : json({ say: "No such Meet." }, 404);
    }
    if (room === "caller") {
      if (!caller) return json({ say: "The caller isn't set up here yet." }, 503);
      return json({ caller: await callerState(caller, { now: at }) });
    }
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

/** A call's outcome or the caller's settings: Hagen's own calls, never a client's data. */
async function calls(body, { caller, at, secret = null }) {
  if (!caller) return json({ say: "The caller isn't set up here yet." }, 503);
  if (body.callerSettings) {
    try { return json({ settings: await saveSettings(caller, body.callerSettings) }); } catch (err) {
      if (err instanceof Refused) return json({ say: err.message }, 422);
      throw err;
    }
  }
  const call = body.call;
  if (typeof call !== "object" || !OUTCOME_KEYS.has(call.outcome)) return json({ say: "That outcome isn't one of the seven." }, 422);
  if (!UUID.test(String(call.lead ?? ""))) return json({ say: "No such lead." }, 404);
  let done;
  try { done = await saveCall(caller, call.lead, call, { now: at, secret }); } catch (err) {
    if (err instanceof Refused) return json({ say: err.message }, 422);
    throw err;
  }
  if (!done) return json({ say: "No such lead." }, 404);
  return json({ caller: await callerState(caller, { now: at }), ...(done.booked ? { booked: done.booked } : {}) });
}

/** The demo's discovery answers: only answers to the demo's own questions, for a Meet that exists. */
async function demoDone(d, { caller, at }) {
  if (!caller) return json({ say: "The caller isn't set up here yet." }, 503);
  if (!UUID.test(String(d?.meet ?? ""))) return json({ say: "No such Meet." }, 404);
  const answers = readAnswers(d.answers);
  if (!answers) return json({ say: "Those aren't answers to the demo's questions." }, 422);
  const done = await saveDemo(caller, d.meet, answers, { now: at });
  return done ? json(done) : json({ say: "No such Meet." }, 404);
}

/** This device's alerts on or off, written only to Hagen's own devices. */
async function alerts(body, { devices, at }) {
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
