/**
 * /api/admin: the one door of Hagen's private page. Hagen signs in with Hubricon's own sign-in (a passkey,
 * lib/sign_in_server.js, docs/build/SIGN_IN.md) and the browser carries the session as a cookie no script can read.
 *
 *   GET ?room=today             200 { today }      what to do next, the day so far and who is calling (lib/today_room.js)
 *   GET                         200 { view }       the clients (lib/admin.js adminView), with view.work: the
 *                                                  files and their own AI this month (lib/admin_rooms.js)
 *   GET ?room=calls             200 { calls }      everyone's calls, the callbacks owed and what owners push back with
 *                                                  (lib/calls_room.js)
 *   GET ?room=money             200 { money }      MRR, billed, exits, failed payments, cost per client
 *   GET ?room=demos             200 { demos }      the demos booked and just held, and what buyers said
 *   GET ?room=argo              200 { argo }       each business's release, files and kept lists (docs/build/ARGO.md)
 *   GET ?check=1                200 { check }      what is live now, checked while it is asked (lib/argo_live.js): settings as
 *                                                  set or not set, never a value
 *   GET ?room=activity[&q=]     200 { log }        every action across all clients, newest first, searched
 *   GET ?room=caller            200 { caller }     the lead to call, the one after it, the day so far
 *                                                  (lib/caller_data.js callerState)
 *   GET ?room=teams             200 { teams }      the call teams, their day so far, and the numbers left
 *                                                  (lib/team_data.js teamsView)
 *   GET ?demo=<Meet id>         200 { demo }       the prospect a booked Meet's demo is filled with
 *   GET ?meet=<Meet id>         200 { booked }     a Meet booked on a call or on the site: the invite, the text to
 *                                                  send and the demo, with its video room or that it has none
 *   GET ?drop=<event id>        200 { dropped }    a file dropped on /start by a visitor who said yes to a text:
 *                                                  the range and the follow-up prepared for Hagen
 *   GET ?client=<id>[&account=<name>]
 *     200 { view, viewing }     that client's own screens as they see them (lib/owner.js ownerView),
 *                               read-only: this door takes no writes for a client, so nothing here can
 *                               change one
 *   GET ?push=1                 200 { key }        the VAPID public key a device subscribes with
 *                                                  (null: push is not switched on here)
 *   POST { push: { subscription, device } }      this device's alerts on: 200 { push: { on: true } }
 *   POST { push: { off: <endpoint> } }           this device's alerts off: 200 { push: { on: false } }
 *   POST { call: { lead, outcome, step, objections, newObjection, note, block, okToText, callbackAt, referral } }
 *                               a call's outcome, saved (lib/caller.js afterCall): 200 { caller } with the next lead;
 *                               a Meet booked takes meet: { at, email } and adds booked: the invite, the message for
 *                               Hagen to text with the Meet's own file link (lib/meet_token.js, sealed with
 *                               CHECKOUT_TOKEN_SECRET), and the demo (lib/meet.js)
 *   POST { callerSettings: { callbackNumber, meetLink } }          200 { settings }
 *   POST { demoDone: { meet, answers: [{ question, answer }] } }               200 { saved }
 *                               the demo's discovery answers, kept for the demos room
 *   POST { team: { id?, lead, name?, states?, names? } }    a team made or changed: 200 { teams }
 *   POST { teamAdd: { team, names } }                       people put on a team: 200 { teams }
 *   POST { repOff: { team, rep } }                          one of them taken off, their numbers back: 200 { teams }
 *   POST { teamLink: <team> }   the lead's link replaced, the old one closed: 200 { teams }
 *   POST { teamEnd: <team> }    the team stopped, its numbers back in the pile: 200 { teams }
 *   POST { closersAdd: "names" }                            closers added: 200 { demos }
 *   POST { closerLink: <closer> } / { closerOff: <closer> } a new link, or off, their demos to come nobody's: 200 { demos }
 *   POST { demoTo: { meet, closer } }                       who runs a booked demo; closer null: nobody: 200 { demos }
 *   POST { demoRoom: <Google Meet link> }  the shared room, pasted where a demo has none: the same setting as
 *                               callerSettings.meetLink: 200 { demos }
 *   POST { makers: [rows] }     a part of a state's list, at most PART rows: 200 { added, read }
 *                               the writes this door takes: Hagen's own devices, the calls, the calls room's settings
 *                               and the call teams, never a client's
 *   401 { need: "signin" }      no session, or one that has ended
 *   403 { say }                 a session that is not a founder's, or a write that did not come from our own page
 *   404 { say }                 no such client, or no such lead
 *   405 { say }                 anything but GET, or a POST that is not one of the above
 *   422 { say }                 a browser subscription that can't be used, an unknown outcome, a setting refused
 *   503 { say }                 not configured, or who may open it could not be read
 *
 * Nothing is read until the session's person is found in public.founders (lib/admin_data.js founderSession).
 */
import { aiPhrases, heardFrom } from "./ai_gate.js";
import { ourWords } from "./our_words.js";
import { viewFor } from "./owner_route.js";
import { Said, readSubscription } from "./owner_push.js";
import { vapidOf } from "./push.js";
import { adminView } from "./admin.js";
import { activityLog, argoView, demosView, moneyView, workView } from "./admin_rooms.js";
import { OUTCOME_KEYS } from "./caller.js";
import { Refused, bookedFor, callerState, demoFor, saveCall, saveDemo, saveSettings } from "./caller_data.js";
import { changeClosers, closersView, roomOf } from "./closers.js";
import { readAnswers } from "./demo.js";
import { followUp } from "./book.js";
import { datedStore } from "./local_time.js";
import { NOT_A_ROOM, meetRoom } from "./meet.js";
import { meetSecret } from "./meet_token.js";
import { fromOurPage } from "./sign_in_server.js";
import { PART } from "./team.js";
import { addMakers, addReps, saveTeam, teamsView } from "./team_data.js";
import { callsView } from "./calls_room.js";
import { todayView } from "./today_room.js";
import { liveCheck } from "./argo_live.js";

export const ADMIN_ENV = ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

/**
 * deps:
 *   access(request, now) -> "ok" | "signin" (no live session) | "none" (not a founder's); throws when it can't be read
 *   rows(now)     -> the rows adminView takes (lib/admin_data.js)
 *   money(now)    -> what Money adds to them: usage, logged minutes, cost rates
 *   meets(now)    -> the demos booked, from two weeks back on
 *   log(now)      -> the last 30 days of actions and MCP requests
 *   calls(now)    -> everyone's calls (lib/admin_data.js callRows)
 *   reach         -> { database(), stripe() }: a small read of each, for ?check=1
 *   makeStore()   -> the agent's store, for one client's own screens
 *   devices       -> Hagen's devices (lib/founder_push.js store): putDevice, dropDevice
 *   caller        -> the call list and its log (lib/caller_data.js store)
 *   closers       -> the closers and whose each demo is (lib/closers.js supabaseClosers)
 *   teams, links  -> the call teams (lib/team_data.js supabaseTeams) and their private links (linksOf)
 */
export async function handleAdmin(request, { env = {}, access, rows, money, meets, log, calls: callRows = null, argo = null, reach = {}, makeStore, devices, caller, closers = null, teams = null, links = null, now = () => new Date() }) {
  if (request.method !== "GET" && request.method !== "POST") return json({ say: "This page only reads." }, 405);
  if (ADMIN_ENV.some((k) => !env[k]) || !access) return json({ say: "This page isn't set up here yet." }, 503);
  // a write rides on the cookie, so it must come from one of our own pages
  if (request.method === "POST" && !fromOurPage(request)) return json({ say: "Not from here." }, 403);
  const at = now();
  let gate;
  try { gate = await access(request, at); } catch (err) {
    console.error("admin door:", err?.message ?? err);
    return json({ say: "I couldn't check who you are. Try again in a minute." }, 503);
  }
  if (gate === "signin") return json({ need: "signin" }, 401);
  if (gate !== "ok") return json({ say: "This page is Hagen's." }, 403);

  const url = new URL(request.url);
  const demosNow = async (r) => { const [m, c] = await Promise.all([meets(at), closers && links ? closersView(closers, links, { now: at }) : null]); return demosView({ ...r, ...m, closers: c }, { now: at }); };
  if (request.method === "POST") {
    let body = null;
    try { body = await request.json(); } catch { /* not JSON */ }
    if (body?.demoDone) {
      try { return await demoDone(body.demoDone, { caller, at }); } catch (err) {
        console.error("admin demo:", err?.message ?? err);
        return json({ say: "That didn't save. Try it again." }, 500);
      }
    }
    if (body?.call || body?.callerSettings) {
      try { return await calls(body, { caller, at, secret: meetSecret(env) }); } catch (err) {
        console.error("admin calls:", err?.message ?? err);
        return json({ say: "That didn't save. Try it again." }, 500);
      }
    }
    if (typeof body?.demoRoom === "string") {
      const link = meetRoom(body.demoRoom);
      if (!caller) return json({ say: "Calls aren't set up here yet." }, 503);
      if (!link) return json({ say: NOT_A_ROOM }, 422);
      try {
        await saveSettings(caller, { meetLink: link });
        return json({ demos: await demosNow(await rows(at)) });
      } catch (err) {
        console.error("admin room:", err?.message ?? err);
        return json({ say: "That didn't save. Try it again." }, 500);
      }
    }
    if (typeof body?.closersAdd === "string" || body?.closerLink || body?.closerOff || body?.demoTo) {
      if (!closers || !links) return json({ say: "Closers aren't set up here yet." }, 503);
      try {
        await changeClosers(closers, body, { now: at });
        return json({ demos: await demosNow(await rows(at)) });
      } catch (err) {
        if (err instanceof Refused) return json({ say: err.message }, 422);
        console.error("admin closers:", err?.message ?? err);
        return json({ say: "That didn't save. Try it again." }, 500);
      }
    }
    if (body?.team || body?.teamLink || body?.teamEnd || body?.teamAdd || body?.repOff || body?.makers) {
      try { return await callTeams(body, { teams, links, at }); } catch (err) {
        if (err instanceof Refused) return json({ say: err.message }, 422);
        console.error("admin teams:", err?.message ?? err);
        return json({ say: "That didn't save. Try it again." }, 500);
      }
    }
    try { return await alerts(body, { devices, at }); } catch (err) {
      console.error("admin alerts:", err?.message ?? err);
      return json({ say: "Alerts didn't change. Try again in a minute." }, 500);
    }
  }
  if (url.searchParams.get("push")) return json({ key: vapidOf(env)?.publicKey ?? null });
  const client = url.searchParams.get("client");
  try {
    if (client) {
      if (!UUID.test(client)) return json({ say: "No such client." }, 404);
      const store = datedStore(makeStore(), now);
      const who = await store.contact(client);
      if (!who) return json({ say: "No such client." }, 404);
      const { store: read, heard } = heardFrom(store), view = await viewFor(read, client, { business: who.business, name: who.name ?? null }, at, url.searchParams.get("account"));
      return json({ view: { ...view, ai_words: aiPhrases(heard, { ours: ourWords }) }, viewing: { client, business: who.business } });
    }
    if (url.searchParams.get("check")) return json({ check: await liveCheck({ env, reach, now: at }) });
    const room = url.searchParams.get("room"), withTeams = teams && links;
    if (room === "today") {
      const r = await rows(at);
      const [d, c, tv] = await Promise.all([demosNow(r), callRows?.(at), withTeams ? teamsView(teams, links, { now: at }) : null]);
      return json({ today: todayView({ view: adminView(r, { now: at }), demos: d, calls: c ? callsView({ ...c, events: r.events }, tv, { now: at }) : null, teams: tv }, { now: at }) });
    }
    if (room === "calls") {
      if (!callRows) return json({ say: "Calls aren't set up here yet." }, 503);
      const [r, c, tv] = await Promise.all([rows(at), callRows(at), withTeams ? teamsView(teams, links, { now: at }) : null]);
      return json({ calls: callsView({ ...c, events: r.events }, tv, { now: at }) });
    }
    if (room === "money") {
      const [r, m] = await Promise.all([rows(at), money(at)]);
      return json({ money: moneyView({ ...r, ...m }, { now: at }) });
    }
    if (room === "demos") {
      return json({ demos: await demosNow(await rows(at)) });
    }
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
      if (!b) return json({ say: "No such Meet." }, 404);
      // the room as it stands now, not as it was when the demo was booked; the page asks for one itself where there is none
      const r = closers ? await roomOf(closers, meetId, { now: at }) : null;
      return json({ booked: r ? { ...b, room: r.room, noRoom: !r.room && !r.closed, message: { ...b.message, needsLink: false } } : b });
    }
    const demo = url.searchParams.get("demo");
    if (demo) {
      if (!caller || !UUID.test(demo)) return json({ say: "No such Meet." }, 404);
      const d = await demoFor(caller, demo);
      return d ? json({ demo: d }) : json({ say: "No such Meet." }, 404);
    }
    if (room === "caller") {
      if (!caller) return json({ say: "Calls aren't set up here yet." }, 503);
      return json({ caller: await callerState(caller, { now: at }) });
    }
    if (room === "teams") {
      if (!teams || !links) return json({ say: "Teams aren't set up here yet." }, 503);
      return json({ teams: await teamsView(teams, links, { now: at }) });
    }
    if (room === "activity") {
      const [r, l] = await Promise.all([rows(at), log(at)]);
      return json({ log: activityLog({ ...r, ...l }, { q: (url.searchParams.get("q") ?? "").slice(0, 120) }) });
    }
    const r = await rows(at);
    return json({ view: { ...adminView(r, { now: at }), work: workView(r, { now: at }) } });
  } catch (err) {
    console.error("admin:", err?.message ?? err);
    return json({ say: "This page didn't open. Try again in a minute." }, 500);
  }
}

/** A call's outcome or the caller's settings: Hagen's own calls, never a client's data. */
async function calls(body, { caller, at, secret = null }) {
  if (!caller) return json({ say: "Calls aren't set up here yet." }, 503);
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

/** A team made, changed, stopped or given a new link, or a part of a state's list added. */
async function callTeams(body, { teams, links, at }) {
  if (!teams || !links) return json({ say: "Teams aren't set up here yet." }, 503);
  if (body.makers) {
    if (!Array.isArray(body.makers) || body.makers.length > PART) return json({ say: "That's too much of the list at once." }, 422);
    return json(await addMakers(teams, body.makers));
  }
  const id = body.team ? body.team.id : body.teamAdd ? body.teamAdd.team ?? "" : body.repOff ? body.repOff.team ?? "" : body.teamLink ?? body.teamEnd;
  if (id != null) {
    const team = UUID.test(String(id)) ? await teams.team(id) : null;
    if (!team) return json({ say: "No such team." }, 404);
    if (body.teamLink) await teams.newLink(team);
    if (body.teamEnd) await teams.endTeam(team.id);
    if (body.teamAdd) await addReps(teams, team, body.teamAdd.names);
    if (body.repOff) {
      const rep = UUID.test(String(body.repOff.rep ?? "")) ? await teams.rep(body.repOff.rep) : null;
      if (!rep || rep.team_id !== team.id) return json({ say: "They aren't on that team." }, 404);
      await teams.letGo([rep.id]);
    }
  }
  if (body.team) await saveTeam(teams, body.team);
  return json({ teams: await teamsView(teams, links, { now: at }) });
}

/** The demo's discovery answers: only answers to the demo's own questions, for a Meet that exists. */
async function demoDone(d, { caller, at }) {
  if (!caller) return json({ say: "Calls aren't set up here yet." }, 503);
  if (!UUID.test(String(d?.meet ?? ""))) return json({ say: "No such Meet." }, 404);
  const answers = readAnswers(d.answers);
  if (!answers) return json({ say: "Those aren't answers to the demo's questions." }, 422);
  const done = await saveDemo(caller, d.meet, answers, { now: at });
  return done ? json(done) : json({ say: "No such Meet." }, 404);
}

/** This device's alerts on or off, written only to Hagen's own devices. */
async function alerts(body, { devices, at }) {
  const push = body?.push;
  if (!push || typeof push !== "object" || !devices) return json({ say: "This page only reads." }, 405);
  if (typeof push.off === "string") {
    await devices.dropDevice(push.off.slice(0, 1000));
    return json({ push: { on: false } });
  }
  let sub;
  try { sub = readSubscription(push.subscription); } catch (err) { if (err instanceof Said) return json({ say: err.message }, 422); throw err; }
  await devices.putDevice({ ...sub, device: typeof push.device === "string" ? push.device.slice(0, 120) : null, created_at: at.toISOString() });
  return json({ push: { on: true } });
}
