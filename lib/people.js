/**
 * The people of one business, and the log of who saw what (docs/build/ACCESS.md), over the two tables of
 * supabase/migrations/20261221000002_people_and_access.sql. An owner's own seat stays in client_users; everyone they add
 * is a row of business_people, which only this server can read, so a person's sign-in reaches the business through
 * /api/owner alone and never the database behind it.
 *
 *   personOf(db, userId)                       this user's live row, or null
 *   listPeople(db, clientId)                   the people of one business, or null before the migration is applied
 *   peopleAnswer({ db, clientId, body, by, now, ending })   the owner's add, change or remove: { status, body, log }. ending(id): what was opened to
 *                                              them by hand is over; asked before a change that takes or gives anything, and once more after it
 *   logSeen(db, who, seen, at)                 one line of who opened what
 *   seenLately(db, who, seen, at)              whether that same line was written within the hour (a page left on a wall)
 *   recentSeen(db, clientId, reader)           the newest lines, less the reader's own, which would crowd out everyone else's
 *   opensOf(db, clientId, { from, to })        what was opened and by whom in those days, for the month's page: { lines, since }
 */
import { GIVEN, ROLES, hidden } from "./access.js";
import { cleanEmail } from "./sign_in.js";

export const MAX_PEOPLE = 50;
const COLS = "id, client_id, user_id, email, name, role, sees_costs, sees_prices, added_at";
const tidy = (s, max) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, max);
/** The table is not there yet: the code reaches production before or after its migration, and neither order breaks it. */
const missing = (e) => e?.code === "42P01" || e?.code === "PGRST205";
const must = ({ data, error }, what) => { if (error) throw new Error(`${what}: ${error.message}`); return data; };

export async function personOf(db, userId) {
  const r = await db.from("business_people").select(COLS).eq("user_id", userId).is("removed_at", null).limit(1);
  if (missing(r.error)) return null;
  return (must(r, "reading a person's seat") ?? [])[0] ?? null;
}

export async function listPeople(db, clientId) {
  const r = await db.from("business_people").select(COLS).eq("client_id", clientId).is("removed_at", null).order("added_at", { ascending: true }).limit(MAX_PEOPLE);
  if (missing(r.error)) return null;
  return must(r, "reading the people") ?? [];
}

/** The sign-in user of an address: made if there is none. Nothing is sent; they sign in at /app with a code. */
async function userFor(db, email) {
  const made = await db.auth.admin.createUser({ email, email_confirm: true });
  if (!made.error && made.data?.user?.id) return made.data.user.id;
  const found = must(await db.rpc("sign_in_user_by_email", { p_email: email }), "finding a sign-in") ?? [];
  if (!found[0]?.id) throw new Error(`making a sign-in: ${made.error?.message ?? "no user came back"}`);
  return found[0].id;
}

const TAKEN = "That email already signs in to a business on Hubricon. Use another one for them.";
const sees = (body, role) => ({ sees_costs: typeof body.costs === "boolean" ? body.costs : ROLES[role].costs, sees_prices: typeof body.prices === "boolean" ? body.prices : ROLES[role].prices });

export async function peopleAnswer({ db, clientId, body, by = null, now = new Date(), ending = async () => {} }) {
  const no = (say, status = 422) => ({ status, body: { say } });
  const people = await listPeople(db, clientId);
  if (!people) return no("Adding people isn't switched on yet.", 503);
  const at = now.toISOString();
  if (body.do === "add") {
    const email = cleanEmail(body.email), name = tidy(body.name, 80);
    if (!name) return no("Give their name.");
    if (!email) return no("Give the work email they'll sign in with.");
    if (!GIVEN.includes(body.role)) return no("Choose what they do.");
    if (people.length >= MAX_PEOPLE) return no(`You have ${MAX_PEOPLE} people already. Write to us to add more.`);
    if (people.some((p) => p.email === email)) return no("They're already on your list.", 409);
    const userId = await userFor(db, email);
    // one address opens one business: an owner's own, or one already given to somebody
    const seats = must(await db.from("client_users").select("client_id").eq("user_id", userId).limit(1), "reading the seats") ?? [];
    if (seats.length || await personOf(db, userId)) return no(TAKEN, 409);
    const row = { client_id: clientId, user_id: userId, email, name, role: body.role, ...sees(body, body.role), added_by: by, added_at: at };
    const made = await db.from("business_people").insert(row);
    if (made.error?.code === "23505") return no(TAKEN, 409);
    must(made, "adding a person");
    return { status: 200, body: { people: await listPeople(db, clientId), said: `Added ${name}. Tell them to open hubricon.com/app and sign in with ${email}.` },
      log: { what: "person_added", detail: { email, role: row.role, costs: row.sees_costs, prices: row.sees_prices } } };
  }
  const p = people.find((x) => x.id === body.id);
  if (!p) return no("They're not on your list any more.", 404);
  // the Home kept for them was made for the seat they had (lib/home_kept.js); it is never shown to another seat, and it goes now
  const forget = async () => { const { error } = await db.from("hubris_homes").delete().eq("client_id", clientId).eq("who", String(p.user_id)); if (error && !missing(error)) console.error(`people: a kept Home not taken away: ${error.message}`); };
  if (body.do === "change") {
    if (!GIVEN.includes(body.role)) return no("Choose what they do.");
    const next = { role: body.role, ...sees(body, body.role) }, other = Object.keys(next).some((k) => next[k] !== p[k]);
    // before, so that nothing changes if it can't be ended; after, for one opened to them in between
    if (other) await ending(p.id);
    must(await db.from("business_people").update(next).eq("id", p.id).eq("client_id", clientId), "changing a person");
    await forget();
    if (other) await ending(p.id);
    return { status: 200, body: { people: await listPeople(db, clientId), said: `Kept. It holds from the next thing ${p.name} opens.` },
      log: { what: "person_changed", detail: { email: p.email, role: next.role, costs: next.sees_costs, prices: next.sees_prices } } };
  }
  if (body.do === "remove") {
    await ending(p.id);
    must(await db.from("business_people").update({ removed_at: at }).eq("id", p.id).eq("client_id", clientId), "removing a person");
    await forget();
    return { status: 200, body: { people: await listPeople(db, clientId), said: `Removed. ${p.name} can't open your business any more.` }, log: { what: "person_removed", detail: { email: p.email } } };
  }
  return no("Not here.", 400);
}

/**
 * One line of the log, written before the answer goes out. For a person the owner added it must be kept or the answer
 * does not go; the owner's own reading of their own business is never stopped by it.
 */
export async function logSeen(db, who, { what, kind = null, key = null }, at) {
  const row = { client_id: who.clientId, at: at.toISOString(), user_id: who.userId ?? null, email: who.email ?? null, role: who.seat.role, what, kind, key: key == null ? null : String(key).slice(0, 300), hidden: hidden(who.seat) };
  const isOwner = who.seat.role === "owner";
  try {
    const r = await db.from("access_log").insert(row);
    if (isOwner && missing(r.error)) return;
    must(r, "writing who saw what");
  } catch (err) {
    if (!isOwner) throw err;
    console.error(`owner: ${err.message}`);
  }
}

/**
 * Was this same screen already logged for this person within the hour? A page left open on a wall asks again every few
 * minutes: one line an hour says it was open, and the rest would crowd out everyone else's. When it can't be told, no.
 */
export async function seenLately(db, who, { what, key = null }, at) {
  if (!who.userId) return false;
  const r = await db.from("access_log").select("at").eq("client_id", who.clientId).eq("user_id", who.userId).eq("what", what).eq("key", String(key).slice(0, 300)).order("at", { ascending: false }).limit(1);
  const gap = at.getTime() - Date.parse(r.data?.[0]?.at ?? "");
  return !r.error && gap >= 0 && gap < 3600000;
}

export async function recentSeen(db, clientId, reader, n = 50) {
  const r = await db.from("access_log").select("at, email, role, what, kind, key, hidden").eq("client_id", clientId).or(`user_id.is.null,user_id.neq.${reader}`).order("at", { ascending: false }).limit(n);
  if (missing(r.error)) return [];
  return must(r, "reading who saw what") ?? [];
}

/** What was opened between two moments, and since when that has been logged at all; null before the table is there. */
export async function opensOf(db, clientId, { from, to }) {
  const first = await db.from("access_log").select("at").eq("client_id", clientId).order("at", { ascending: true }).limit(1);
  if (missing(first.error)) return null;
  const lines = [];
  for (;;) {
    const rows = must(await db.from("access_log").select("at, email, role, what, kind, key").eq("client_id", clientId).in("what", ["list", "work", "print"]).gte("at", from).lt("at", to).order("at", { ascending: true }).range(lines.length, lines.length + 999), "reading what was opened") ?? [];
    lines.push(...rows);
    if (rows.length < 1000) return { lines, since: must(first, "reading what was opened")?.[0]?.at ?? null };
  }
}
