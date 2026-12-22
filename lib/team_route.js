/**
 * /api/team: a lead's and a rep's door. The private link's token comes in the x-link header (lib/team_link.js); it says
 * who is asking, and nobody is asked anything until it opens. A lead reaches their own team and nobody else's; a rep
 * reaches the numbers that are theirs.
 *
 *   GET                       200 { lead } or { rep }   (lib/team_data.js leadView, repView)
 *   GET ?rep=<id>             200 { list }              a lead's: one person's numbers, for the file
 *   POST { add: "names" }     200 { lead }              a lead's: people added, their numbers ready at once
 *   POST { remove: <rep> }    200 { lead }              a lead's: someone off the team, their numbers back in the pile
 *   POST { filed: <rep> }     200 { ok }                these numbers left in a file (a rep names nobody: their own)
 *   POST { stop: "phone" }    200 { stopped }           a number on the do-not-call list, for every team at once
 *   POST { call: {...} }      200 { saved }             a rep's: what happened on a call
 *   401 { say }               a link that doesn't open, or one that was replaced
 *   404, 422, 500, 503 { say }
 */
import { Refused } from "./caller_data.js";
import { dayOf } from "./caller.js";
import { addReps, leadView, markCall, repView, stopCalling } from "./team_data.js";
import { readLink } from "./team_link.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
const NOT_OPEN = "This link doesn't open any more. Ask whoever sent it for a new one.";

export async function handleTeam(request, { store, caller, secret, links, now = () => new Date() }) {
  if (!store || !secret) return json({ say: "This page isn't set up here yet." }, 503);
  if (request.method !== "GET" && request.method !== "POST") return json({ say: "Not that." }, 405);
  const who = readLink(secret, request.headers.get("x-link"));
  if (!who) return json({ say: NOT_OPEN }, 401);
  const at = now();
  try {
    const rep = who.kind === "rep" ? await store.rep(who.id) : null;
    const team = await store.team(rep ? rep.team_id : who.kind === "lead" ? who.id : null);
    if (!team || (rep ?? team).link_no !== who.no || (who.kind === "rep" && !rep)) return json({ say: NOT_OPEN }, 401);
    const theirs = async (id) => (UUID.test(String(id)) ? (await store.reps(team.id)).find((r) => r.id === id) ?? null : null);

    if (request.method === "GET") {
      if (rep) return json({ rep: await repView(store, team, rep, { now: at }) });
      const asked = new URL(request.url).searchParams.get("rep");
      if (!asked) return json({ lead: await leadView(store, links, team, { now: at }) });
      const one = await theirs(asked);
      return one ? json({ list: await repView(store, team, one, { now: at }) }) : json({ say: "They aren't on this team." }, 404);
    }

    let body = null;
    try { body = await request.json(); } catch { /* not JSON */ }
    if (typeof body?.stop === "string") return json({ stopped: await stopCalling(store, body.stop) });
    if (rep) {
      if (body?.filed) { await store.filed(rep.id, dayOf(at)); return json({ ok: true }); }
      if (!body?.call || !UUID.test(String(body.call.lead ?? ""))) return json({ say: "Nothing to save." }, 422);
      const done = await markCall(store, caller, rep, body.call, { now: at });
      return done ? json({ saved: { lead: body.call.lead, outcome: body.call.outcome } }) : json({ say: "That number isn't on your list any more." }, 404);
    }
    if (typeof body?.add === "string") await addReps(store, team, body.add.slice(0, 5000));
    else if (body?.remove || body?.filed) {
      const one = await theirs(body.remove ?? body.filed);
      if (!one) return json({ say: "They aren't on this team." }, 404);
      if (body.filed) { await store.filed(one.id, dayOf(at)); return json({ ok: true }); }
      await store.letGo([one.id]);
    } else return json({ say: "Nothing to save." }, 422);
    return json({ lead: await leadView(store, links, team, { now: at }) });
  } catch (err) {
    if (err instanceof Refused) return json({ say: err.message }, 422);
    console.error("team door:", err?.message ?? err);
    return json({ say: "That didn't go through. Try again in a minute." }, 500);
  }
}
