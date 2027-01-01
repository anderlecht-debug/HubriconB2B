/**
 * Closers and the demos each one runs (docs/foundation/SALES.md, "Setter and closer"). Hagen does not run demos, so a
 * booked one is given to a closer, who opens it from a private link of their own (lib/team_link.js) and never signs in.
 * Whose a demo is stays on the server and is read again at every request: a closer's link reaches the demos given to
 * them, from two weeks back on, and nothing else on this product.
 *
 *   closersView(store, links, { now })       -> { closers, all, given, rooms } for the Demos room; null where the table is not
 *                                               there yet (supabase/migrations/20261222000005_closers.sql)
 *   closerView(store, closer, { now })       -> a closer's page: their demos to come, and the last two weeks'
 *   theirDemo(store, closer, meet, { now })  -> that demo's row when it is theirs, or null
 *   changeClosers(store, body, { now })      -> Hagen's changes: add, a new link, one off, a demo given or taken back
 *   setRoom(store, closer, link)             -> the closer's own Google Meet link, kept
 *   roomOf(store, meet, { now })             -> { room, closed, at, tz, moved, cancelled, site }: the call an owner's own address is
 *                                               for (/join/<demo>, lib/join.js), room null while nobody has set one and once
 *                                               it is over or cancelled; null when there is no such demo
 *   supabaseClosers(db)                      the store
 */
import { Refused } from "./caller_data.js";
import { MAX_CLOSERS } from "./closers_page.js";
import { OPEN_FOR_MS } from "./join.js";
import { NOT_A_ROOM, meetRoom } from "./meet.js";
import { namesIn } from "./team.js";

const DAY = 86400e3, HOUR = 3600e3;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const since = (now) => new Date(now.getTime() - 14 * DAY).toISOString();
/** What Postgres and PostgREST answer for a table or a column that is not there. */
const NOT_THERE = new Set(["42P01", "42703", "PGRST204", "PGRST205"]);

/** The room a demo is held in: its closer's own, else the shared one, else the one it was booked with; null with none. */
const roomFor = (closer, shared, meet) => meetRoom(closer?.meet_link) ?? shared ?? meetRoom(meet.meet_link);

export async function closersView(store, links, { now = new Date() } = {}) {
  let all, given, shared;
  try { [all, given, shared] = await Promise.all([store.closers(), store.given(since(now)), store.shared()]); } catch (err) {
    if (NOT_THERE.has(err?.code)) return null;   // the rest of the room works without it
    throw err;
  }
  return {
    closers: all.filter((c) => c.active).map((c) => ({ id: c.id, name: c.name, room: Boolean(c.meet_link), link: links.closer(c) })),
    all: all.map((c) => ({ id: c.id, name: c.name })),
    given: Object.fromEntries(given.map((m) => [m.id, m.closer_id])),
    rooms: Object.fromEntries(given.map((m) => [m.id, roomFor(all.find((c) => c.active && c.id === m.closer_id), shared, m)])),
  };
}

export async function closerView(store, closer, { now = new Date() } = {}) {
  const meets = await store.demosOf(closer.id, since(now));
  const [shared, notes, reps, held] = await Promise.all([
    store.shared(),
    store.notes(meets.map((m) => m.lead_id).filter(Boolean)), store.callers(meets.map((m) => m.rep_id).filter(Boolean)), store.held(meets.map((m) => m.id)),
  ]);
  const rows = meets.map((m) => ({
    id: m.id, business: m.business, first: m.first_name ?? null, city: m.city ?? null, at: m.starts_at, tz: m.tz || "America/Chicago", phone: m.phone ?? null, link: roomFor(closer, shared, m),
    by: m.rep_id ? reps[m.rep_id] ?? null : null, from: m.source === "site" ? "site" : "call", note: m.lead_id ? notes[m.lead_id] ?? null : null,
    file: m.figures?.map ? { customers: m.figures.accounts ?? m.figures.map.customer ?? null, items: m.figures.map.item ?? null } : null,
    state: held.has(m.id) ? "held" : m.cancelled_at ? "cancelled" : m.no_show_at ? "missed" : null,
  }));
  // a demo runs an hour at most: until then it is still the one to open, its answers saved or not
  const over = (m) => m.state === "cancelled" || m.state === "missed" || Date.parse(m.at) + HOUR <= now.getTime();
  return { name: closer.name, room: closer.meet_link ?? null, coming: rows.filter((m) => !over(m)), past: rows.filter(over).reverse() };
}

export const theirDemo = async (store, closer, meet, { now = new Date() } = {}) => (UUID.test(String(meet)) ? store.theirs(closer.id, meet, since(now)) : null);

export async function setRoom(store, closer, link) {
  const room = meetRoom(link);
  if (!room) throw new Refused(NOT_A_ROOM);
  await store.putRoom(closer.id, room);
  return room;
}

export async function roomOf(store, meet, { now = new Date() } = {}) {
  const m = UUID.test(String(meet)) ? await store.meetRooms(meet) : null;
  if (!m) return null;
  // an old address opens no room: the one it led to is somebody else's demo by now
  const closed = Boolean(m.cancelled_at) || Date.parse(m.starts_at) + OPEN_FOR_MS < now.getTime();
  return { room: closed ? null : roomFor({ meet_link: m.closer }, await store.shared(), m), closed,
    at: m.starts_at, tz: m.tz || "America/Chicago", moved: Boolean(m.moved_at), cancelled: Boolean(m.cancelled_at), site: m.source === "site" };
}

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
  const cols = "id, name, link_no, active, meet_link";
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
    async putRoom(id, room) { must(await db.from("closers").update({ meet_link: room }).eq("id", id), "keeping their Meet link"); },
    // the one Hagen keeps in Calls, Settings, for a demo whose closer has none of their own
    async shared() { return meetRoom(must(await db.from("operator_state").select("value").eq("key", "caller").maybeSingle(), "reading the shared Meet link")?.value?.meetLink); },
    async meetRooms(id) {
      const m = must(await db.from("meets").select("closer_id, starts_at, tz, moved_at, cancelled_at, source, meet_link").eq("id", id).maybeSingle(), "reading the demo's room");
      return m && { ...m, closer: m.closer_id ? must(await db.from("closers").select("meet_link").eq("id", m.closer_id).eq("active", true).maybeSingle(), "reading the closer's room")?.meet_link ?? null : null };
    },
    async given(from) { return must(await db.from("meets").select("id, closer_id, meet_link").gte("starts_at", from).limit(500), "reading whose demos are whose"); },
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
