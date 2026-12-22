/**
 * Closers and the demos each one runs (docs/foundation/SALES.md, "Setter and closer"). Hagen does not run demos, so a
 * booked one is given to a closer, who opens it from a private link of their own (lib/team_link.js) and never signs in.
 * Whose a demo is stays on the server and is read again at every request: a closer's link reaches the demos given to
 * them, from two weeks back on, and nothing else on this product.
 *
 *   closersView(store, links, { now })       -> { closers, all, given } for the Demos room; null where the table is not
 *                                               there yet (supabase/migrations/20261222000005_closers.sql)
 *   closerView(store, closer, { now })       -> a closer's page: their demos to come, and the last two weeks'
 *   theirDemo(store, closer, meet, { now })  -> that demo's row when it is theirs, or null
 *   changeClosers(store, body, { now })      -> Hagen's changes: add, a new link, one off, a demo given or taken back
 *   supabaseClosers(db)                      the store
 */
import { Refused } from "./caller_data.js";
import { MAX_CLOSERS } from "./closers_page.js";
import { namesIn } from "./team.js";

const DAY = 86400e3, HOUR = 3600e3;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const since = (now) => new Date(now.getTime() - 14 * DAY).toISOString();
/** What Postgres and PostgREST answer for a table or a column that is not there. */
const NOT_THERE = new Set(["42P01", "42703", "PGRST204", "PGRST205"]);

export async function closersView(store, links, { now = new Date() } = {}) {
  let all, given;
  try { [all, given] = await Promise.all([store.closers(), store.given(since(now))]); } catch (err) {
    if (NOT_THERE.has(err?.code)) return null;   // the rest of the room works without it
    throw err;
  }
  return {
    closers: all.filter((c) => c.active).map((c) => ({ id: c.id, name: c.name, link: links.closer(c) })),
    all: all.map((c) => ({ id: c.id, name: c.name })),
    given: Object.fromEntries(given.map((m) => [m.id, m.closer_id])),
  };
}

export async function closerView(store, closer, { now = new Date() } = {}) {
  const meets = await store.demosOf(closer.id, since(now));
  const [notes, reps, held] = await Promise.all([
    store.notes(meets.map((m) => m.lead_id).filter(Boolean)), store.callers(meets.map((m) => m.rep_id).filter(Boolean)), store.held(meets.map((m) => m.id)),
  ]);
  const rows = meets.map((m) => ({
    id: m.id, business: m.business, first: m.first_name ?? null, city: m.city ?? null, at: m.starts_at, tz: m.tz || "America/Chicago", phone: m.phone ?? null, link: m.meet_link ?? null,
    by: m.rep_id ? reps[m.rep_id] ?? null : null, from: m.source === "site" ? "site" : "call", note: m.lead_id ? notes[m.lead_id] ?? null : null,
    file: m.figures?.map ? { customers: m.figures.accounts ?? m.figures.map.customer ?? null, items: m.figures.map.item ?? null } : null,
    state: held.has(m.id) ? "held" : m.cancelled_at ? "cancelled" : m.no_show_at ? "missed" : null,
  }));
  // a demo runs an hour at most: until then it is still the one to open, its answers saved or not
  const over = (m) => m.state === "cancelled" || m.state === "missed" || Date.parse(m.at) + HOUR <= now.getTime();
  return { name: closer.name, coming: rows.filter((m) => !over(m)), past: rows.filter(over).reverse() };
}

export const theirDemo = async (store, closer, meet, { now = new Date() } = {}) => (UUID.test(String(meet)) ? store.theirs(closer.id, meet, since(now)) : null);

export async function changeClosers(store, body, { now = new Date() } = {}) {
  if (typeof body.closersAdd === "string") {
    const names = namesIn(body.closersAdd.slice(0, 5000)), have = (await store.closers()).filter((c) => c.active), taken = new Set(have.map((c) => c.name.toLowerCase()));
    const fresh = names.filter((n) => !taken.has(n.toLowerCase()));
    if (!fresh.length) throw new Refused(names.length ? "They're a closer already." : "Type at least one name.");
    if (have.length + fresh.length > MAX_CLOSERS) throw new Refused(`${MAX_CLOSERS} closers is the most this holds. This would make ${have.length + fresh.length}.`);
    await store.add(fresh);
    return;
  }
  const one = async (id) => {
    const c = UUID.test(String(id ?? "")) ? await store.closer(id) : null;
    if (!c) throw new Refused("That closer isn't here any more.");
    return c;
  };
  if (body.closerLink) return void (await store.newLink(await one(body.closerLink)));
  if (body.closerOff) return void (await store.off((await one(body.closerOff)).id, now));
  const { meet, closer = null } = body.demoTo ?? {};
  const to = closer == null || closer === "" ? null : (await one(closer)).id;
  if (!UUID.test(String(meet ?? "")) || !(await store.give(meet, to))) throw new Refused("That demo isn't here any more.");
}

const must = (r, what) => {
  if (r.error) throw Object.assign(new Error(`${what}: ${r.error.message}`), { code: r.error.code });
  return r.data;
};
export function supabaseClosers(db) {
  const cols = "id, name, link_no, active";
  const named = (rows, v) => Object.fromEntries(rows.map((r) => [r.id, r[v]]));
  return {
    async closers() { return must(await db.from("closers").select(cols).order("made_at").order("name"), "reading the closers"); },
    async closer(id) { return must(await db.from("closers").select(cols).eq("id", id).eq("active", true).maybeSingle(), "reading the closer"); },
    async add(names) { must(await db.from("closers").insert(names.map((name) => ({ name }))), "adding the closers"); },
    async newLink(c) { must(await db.from("closers").update({ link_no: c.link_no + 1 }).eq("id", c.id), "making a new link"); },
    // the link closes first; then what they had coming, or had started within the hour, is nobody's again
    async off(id, now) {
      must(await db.from("closers").update({ active: false }).eq("id", id), "taking the closer off");
      must(await db.from("meets").update({ closer_id: null }).eq("closer_id", id).gte("starts_at", new Date(now.getTime() - HOUR).toISOString()), "freeing their demos");
    },
    async give(meet, closer) { return must(await db.from("meets").update({ closer_id: closer }).eq("id", meet).select("id").maybeSingle(), "giving the demo"); },
    async given(from) { return must(await db.from("meets").select("id, closer_id").gte("starts_at", from).limit(500), "reading whose demos are whose"); },
    async demosOf(id, from) {
      return must(await db.from("meets").select("id, lead_id, business, first_name, city, phone, tz, starts_at, meet_link, source, figures, cancelled_at, no_show_at, rep_id")
        .eq("closer_id", id).gte("starts_at", from).order("starts_at").limit(200), "reading their demos");
    },
    async theirs(id, meet, from) { return must(await db.from("meets").select("id").eq("id", meet).eq("closer_id", id).gte("starts_at", from).maybeSingle(), "reading their demo"); },
    async notes(ids) { return ids.length ? named(must(await db.from("call_leads").select("id, notes").in("id", ids), "reading the callers' notes"), "notes") : {}; },
    async callers(ids) { return ids.length ? named(must(await db.from("call_reps").select("id, name").in("id", ids), "reading who booked them"), "name") : {}; },
    async held(ids) {
      if (!ids.length) return new Set();
      const rows = must(await db.from("funnel_events").select("payload").eq("kind", "demo_done").in("payload->>meet", ids), "reading what was saved");
      return new Set(rows.map((r) => r.payload?.meet));
    },
  };
}
