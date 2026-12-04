/**
 * The Audience (docs/build/SPEC.md section 10.6, task 7f-2): the owner's bookings, in place of a tool
 * like Calendly. A path of stepping stones toward the tree, the soonest the nearest and largest, and
 * beside it the same bookings by day for the next two weeks. "Add a booking" takes an account, a type,
 * a day and a time; a booking is moved or cancelled from its stone. Buyers booking from their ordering
 * link is task 15; until then every booking is the owner's own.
 *
 *   audienceView({ bookings, setup, accounts, now }) -> { today, line, stones, days, types, choices, accounts, add }
 *   readBooking(input, { today, types }) -> { booking } | { say }
 *   readTypes(list) -> { types } | { say }
 *   bookingAnswer({ store, clientId, body, setup, now, id }) -> { status, said, booking } | { status, say }
 *
 * A booking: { id, client_id, date "YYYY-MM-DD", time "HH:MM", type, account, note, by: "owner" | "buyer",
 * state: "booked" | "cancelled", made_at, updated_at }. Days and times are the owner's own (their zone).
 */

/** What a distributor's buyers book, as the owner picks at setup (section 10.6); any of these or their own. */
export const TYPE_CHOICES = ["Delivery", "Pickup", "Sales visit", "Tasting", "Equipment demo"];
export const DEFAULT_TYPES = ["Delivery", "Pickup"];
const DAYS_SHOWN = 14;
const NOTHING = "Nothing booked. Buyers book from their ordering link.";

const zoneOf = (setup) => setup?.time_zone ?? setup?.timezone ?? "America/Chicago";
/** The owner's calendar day at this moment, as YYYY-MM-DD. */
export const localDay = (now, timeZone) => new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
const atNoon = (date) => new Date(`${date}T12:00:00Z`);
const addDays = (date, n) => new Date(atNoon(date).getTime() + n * 86400000).toISOString().slice(0, 10);
const dayWords = (date) => atNoon(date).toLocaleDateString("en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric" });
const dayLong = (date) => atNoon(date).toLocaleDateString("en-US", { timeZone: "UTC", weekday: "long", month: "short", day: "numeric" });
/** "06:30" as "6:30 AM". */
export function timeWords(time) {
  const [h, m] = String(time).split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}
const byWhen = (a, b) => (a.date + a.time < b.date + b.time ? -1 : a.date + a.time > b.date + b.time ? 1 : 0);
export const typesOf = (setup) => (Array.isArray(setup?.booking_types) && setup.booking_types.length ? setup.booking_types : DEFAULT_TYPES);
/** The bookings still ahead from today, soonest first: what the path and Home's stones draw. */
export const upcoming = (bookings, today) => bookings.filter((b) => b.state !== "cancelled" && b.date >= today).sort(byWhen);

export function audienceView({ bookings = [], setup = {}, accounts = [], now = new Date() }) {
  const today = localDay(now, zoneOf(setup));
  const until = addDays(today, DAYS_SHOWN - 1);
  const ahead = upcoming(bookings, today);
  const shown = ahead.filter((b) => b.date <= until);
  const stones = shown.map((b) => ({
    id: b.id, date: b.date, time: b.time, type: b.type, account: b.account, note: b.note ?? "", by: b.by ?? "owner",
    today: b.date === today, day: dayWords(b.date), when: timeWords(b.time), tag: `${b.type} · ${b.account}`.toUpperCase(),
  }));
  const days = [];
  for (const s of stones) {
    if (days.at(-1)?.date !== s.date) days.push({ date: s.date, day: s.today ? `Today, ${dayLong(s.date).split(", ")[1]}` : dayLong(s.date), today: s.today, items: [] });
    days.at(-1).items.push(s);
  }
  const next = ahead[0];
  const line = stones.length ? null
    : next ? `Nothing booked in the next two weeks. The next is ${next.type.toLowerCase()} for ${next.account}, ${dayWords(next.date)} at ${timeWords(next.time)}.`
    : NOTHING;
  return {
    today, line, stones, days, types: typesOf(setup), choices: TYPE_CHOICES,
    accounts: [...new Set(accounts)].sort((a, b) => a.localeCompare(b)), add: { label: "Add a booking", until: addDays(today, 365) },
  };
}

/** A booking as the owner typed it, or the one thing to fix, in Hubris's words. */
export function readBooking(input = {}, { today, types = DEFAULT_TYPES, moving = false } = {}) {
  const date = String(input.date ?? "").trim(), time = String(input.time ?? "").trim();
  const real = /^\d{4}-\d{2}-\d{2}$/.test(date) && atNoon(date).toISOString().slice(0, 10) === date;
  if (!real) return { say: "Pick a day for it." };
  if (date < today) return { say: "Pick a day from today on." };
  if (date > addDays(today, 365)) return { say: "Pick a day within the next year." };
  if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)) return { say: "Pick a time, like 7:00 AM." };
  if (moving) return { booking: { date, time } };
  const type = types.find((t) => t.toLowerCase() === String(input.type ?? "").trim().toLowerCase());
  if (!type) return { say: "Pick one of your booking types." };
  const account = String(input.account ?? "").trim().replace(/\s+/g, " ");
  if (!account) return { say: "Say who it's for." };
  if (account.length > 80) return { say: "Keep the name under 80 letters." };
  const note = String(input.note ?? "").trim();
  if (note.length > 500) return { say: "Keep the note under 500 letters." };
  return { booking: { date, time, type, account, note } };
}

/** The booking types the owner keeps: one to eight, each a short name. */
export function readTypes(list) {
  if (!Array.isArray(list)) return { say: "Pick at least one booking type." };
  const types = [];
  for (const raw of list) {
    const t = String(raw ?? "").trim().replace(/\s+/g, " ");
    if (!t) continue;
    if (t.length > 24) return { say: "Keep each booking type under 24 letters." };
    const known = TYPE_CHOICES.find((c) => c.toLowerCase() === t.toLowerCase()) ?? t;
    if (!types.some((x) => x.toLowerCase() === known.toLowerCase())) types.push(known);
  }
  if (!types.length) return { say: "Pick at least one booking type." };
  if (types.length > 8) return { say: "Keep it to eight booking types." };
  return { types };
}

/**
 * Add, move or cancel one of this client's bookings. A booking is found only among the client's own,
 * so an id from another business is simply not there. id makes the new booking's id (the route passes
 * crypto.randomUUID; tests pass their own).
 */
export async function bookingAnswer({ store, clientId, body, setup = {}, now = new Date(), id = () => crypto.randomUUID() }) {
  const today = localDay(now, zoneOf(setup));
  const at = now.toISOString();
  const what = body?.do;
  if (what === "add") {
    const r = readBooking(body, { today, types: typesOf(setup) });
    if (r.say) return { status: 422, say: r.say };
    const b = { id: `bk_${id()}`, client_id: String(clientId), ...r.booking, by: "owner", state: "booked", made_at: at, updated_at: at };
    await store.putBooking(b);
    await store.log({ client_id: clientId, at, trigger: "owner", what: "booking_added", detail: { booking: b.id } });
    return { status: 200, booking: b, said: `Booked: ${b.type.toLowerCase()} for ${b.account}, ${dayWords(b.date)} at ${timeWords(b.time)}.` };
  }
  if (what !== "move" && what !== "cancel") return { status: 400, say: "Not here." };
  const b = (await store.bookings(clientId)).find((x) => x.id === body.id);
  if (!b) return { status: 404, say: "That booking isn't on your path." };
  if (b.state === "cancelled") return { status: 409, say: "That booking was already cancelled." };
  if (what === "cancel") {
    const out = { ...b, state: "cancelled", updated_at: at };
    await store.putBooking(out);
    await store.log({ client_id: clientId, at, trigger: "owner", what: "booking_cancelled", detail: { booking: b.id } });
    return { status: 200, booking: out, said: `Cancelled: ${b.type.toLowerCase()} for ${b.account}, ${dayWords(b.date)}. Let ${b.account} know.` };
  }
  const r = readBooking(body, { today, moving: true });
  if (r.say) return { status: 422, say: r.say };
  const out = { ...b, ...r.booking, updated_at: at };
  await store.putBooking(out);
  await store.log({ client_id: clientId, at, trigger: "owner", what: "booking_moved", detail: { booking: b.id, from: `${b.date} ${b.time}` } });
  return { status: 200, booking: out, said: `Moved: ${b.type.toLowerCase()} for ${b.account}, now ${dayWords(out.date)} at ${timeWords(out.time)}. Let ${b.account} know.` };
}
