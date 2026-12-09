/**
 * Booking a Meet from the site (docs/build/SPEC.md section 14.3, task 10a). The page offers the open times of
 * the next five weekdays, each with its date. The visitor picks one, may drop their invoice export, which
 * Hubris reads in their browser (lib/importer.js, lib/firstrun.js), and may answer two questions (accounts,
 * tools). Only the file's figures are sent; its rows never leave the browser. A file under the first-run bar
 * gets the honest note and no booking; with no file the call runs on their trade's sample.
 *
 *   bookTimes(now, { max })           up to six (or max) open 20-minute Meets in Hagen's zone, today first
 *   stonesOf(times)                   the same times as The Audience's stones
 *   keptOf(result)                    what a booking keeps of a first run: the totals and the finds
 *   readBooking(body, { now, taken }) -> { booking } | { status, say, times? }
 *   bookingAnswer({ store, body, now, ip }) -> { status, body }
 *   readDrop(drop) / dropAnswer(...)  a file dropped on /start (task 10b): its figures, and a number only
 *                                     with the visitor's yes, as a file_dropped event for Hagen's alert; by a
 *                                     Meet's own file link, its figures written onto that Meet for its demo
 *   followUp(drop, { now })           the text Hagen sends a visitor who dropped a file and said yes
 *
 * Nothing here sends anything. Hagen gets the push from the meet_booked event (lib/founder_push.js),
 * and the invite and the text from the Forest's booked panel, as a Meet booked on a call.
 */
import { RULES } from "./rules.js";
import { HEALTHY } from "./firstrun.js";
import { MEET_MINUTES, atLocal, invite } from "./meet.js";
import { SlidingWindow } from "./ratelimit.js";

export const HAGEN_ZONE = "America/Chicago";
export const HOURS = [10, 11, 13, 14, 15, 16];          // the Meets offered each weekday, Hagen's time
export const MAX_TIMES = 6;
export const PAGE_TIMES = 30;                           // /book offers the next five weekdays' hours
const LEAD_MINUTES = 60;                                  // a time at least this far out, so the file is read first
export const BAR_CENTS = RULES.FIRST_RUN_BAR.yearlyUsd * 100;
export const HONEST_NOTE = HEALTHY;
export const KINDS = { slipping: "ACCOUNT SLIPPING", lapsed: "ACCOUNT GONE QUIET", stale_price: "PRICE LEFT BEHIND", slow_payer: "PAYING LATE" };
export const QUESTIONS = { accounts: "How many active accounts do you have?", tools: "Which tools do you pay for now?" };

const parts = (at, tz) => Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", weekday: "short" })
  .formatToParts(at).map((x) => [x.type, x.value]));
const dayOf = (at, tz) => { const p = parts(at, tz); return `${p.year}-${p.month}-${p.day}`; };
const clock = (at, tz) => new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit" }).format(at);

/** Up to six open Meets: the weekday hours still ahead today, then the next weekdays', skipping any taken. */
export function bookTimes(now = new Date(), { taken = [], tz = HAGEN_ZONE, max = MAX_TIMES } = {}) {
  const soon = now.getTime() + LEAD_MINUTES * 60e3;
  const busy = taken.map((t) => Date.parse(t)).filter(Number.isFinite);
  const free = (d) => busy.every((b) => Math.abs(b - d.getTime()) >= MEET_MINUTES * 60e3);
  const today = dayOf(now, tz), tomorrow = dayOf(new Date(now.getTime() + 86400e3), tz);
  const out = [];
  for (let k = 0; k < 14 && out.length < max; k++) {
    const noon = new Date(now.getTime() + k * 86400e3);
    if (["Sat", "Sun"].includes(parts(noon, tz).weekday)) continue;
    const day = dayOf(noon, tz);
    for (const h of HOURS) {
      const d = atLocal(day, h, 0, tz);
      if (d.getTime() <= soon || !free(d) || out.length >= max) continue;
      const word = day === today ? "Today" : day === tomorrow ? "Tomorrow" : parts(d, tz).weekday;
      const long = word === "Today" || word === "Tomorrow" ? word.toLowerCase() : new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "long" }).format(d);
      // "Tue, Dec 9", for the day strip and the button
      const date = `${parts(d, tz).weekday}, ${new Intl.DateTimeFormat("en-US", { timeZone: tz, month: "short" }).format(d)} ${Number(parts(d, tz).day)}`;
      out.push({ at: d.toISOString(), day: word, when: clock(d, tz), today: day === today, label: `${clock(d, tz)} ${long}`, date, dayKey: day });
    }
  }
  return out;
}

/** The times as The Audience's stepping stones, the soonest the nearest. */
export const stonesOf = (times) => times.map((t) => ({ id: t.at, day: t.day, when: t.when, today: t.today, tag: `OPEN · ${MEET_MINUTES} MIN`, type: `A ${MEET_MINUTES}-minute Google Meet`, account: "Hagen" }));

const cents = (v) => (Number.isInteger(v) && v >= 0 && v < 1e12 ? v : null);
const text = (v, max) => (typeof v === "string" && v.trim() ? v.trim().replace(/\s+/g, " ").slice(0, max) : null);

/** What a booking keeps of a first run (lib/firstrun.js): its totals and its finds, never a row of the file. */
export function keptOf(r) {
  return {
    low: r.total.low, high: r.total.high, accounts: r.accounts, asOf: r.asOf,
    waitingWeeklyCents: r.waiting?.weeklyCents ?? null,
    finds: r.finds.slice(0, 11).map((f) => ({ kind: f.kind, who: f.who, low: f.worth.low, high: f.worth.high, detail: f.detail })),
  };
}

/** The kept figures as sent, checked: anything else in them is dropped, and a figure that is not a figure fails. */
export function readKept(k) {
  if (!k || typeof k !== "object") return null;
  const low = cents(k.low), high = cents(k.high);
  if (low == null || high == null || high < low) return null;
  const finds = Array.isArray(k.finds) ? k.finds.slice(0, 11).map((f) => ({ kind: KINDS[f?.kind] ? f.kind : null, who: text(f?.who, 120), low: cents(f?.low), high: cents(f?.high), detail: text(f?.detail, 300) })) : [];
  if (finds.some((f) => !f.kind || !f.who || f.low == null || f.high == null)) return null;
  return { low, high, accounts: Number.isInteger(k.accounts) && k.accounts >= 0 ? k.accounts : null, asOf: /^\d{4}-\d{2}-\d{2}$/.test(k.asOf ?? "") ? k.asOf : null,
    waitingWeeklyCents: cents(k.waitingWeeklyCents), finds };
}

/** The middle of the range clears the bar: what decides a walkthrough, on the site as on a call. */
export const clears = (k) => (k.low + k.high) / 2 >= BAR_CENTS;

export function readBooking(body = {}, { now = new Date(), taken = [] } = {}) {
  if (body.website) return { status: 400, say: "Something went wrong. Try again." };
  // the file is optional
  const kept = body.figures == null ? null : readKept(body.figures);
  if (body.figures != null && !kept) return { status: 422, say: "Your file's figures didn't come through. Drop it again, or book without it." };
  if (kept && !clears(kept)) return { status: 422, say: HONEST_NOTE, honest: true };
  const times = bookTimes(now, { taken, max: PAGE_TIMES });
  if (!times.some((t) => t.at === body.at)) return { status: 409, say: "That time was just taken. Pick another.", times };
  const business = text(body.business, 120), first = text(body.first, 60);
  if (!business) return { status: 422, say: "What's your business called?" };
  if (!first) return { status: 422, say: "What's your first name?" };
  const email = text(body.email, 200);
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { status: 422, say: "That email doesn't look right." };
  const digits = String(body.phone ?? "").replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
  if (body.phone && digits.length !== 10) return { status: 422, say: "That phone number doesn't look right." };
  // optional, and checked when given
  const accounts = body.accounts == null || body.accounts === "" ? null : Number(body.accounts);
  if (accounts != null && !(Number.isInteger(accounts) && accounts > 0 && accounts <= 1e5)) return { status: 422, say: QUESTIONS.accounts };
  const tools = text(body.tools, 200);
  let tz = HAGEN_ZONE;
  try { if (typeof body.tz === "string" && body.tz.length < 60) { new Intl.DateTimeFormat("en-US", { timeZone: body.tz }); tz = body.tz; } } catch { tz = HAGEN_ZONE; }
  return { booking: { business, first_name: first, email, phone: digits || null, city: text(body.city, 80), tz, starts_at: body.at,
    ok_to_text: Boolean(digits) && body.okToText === true, accounts_said: accounts, tools_said: tools, figures: kept, source: "site" } };
}

const perIp = new SlidingWindow({ limit: 5, windowMs: 3600e3 });

/** One booking: checked, saved with its pipeline entry, and answered with the visitor's calendar file and, with
 *  no file, the Meet's token for adding one (tokenOf, from the route). */
export async function bookingAnswer({ store, body, now = new Date(), ip = "", tokenOf = null }) {
  if (!perIp.hit(ip || "none", now.getTime()).ok) return { status: 429, body: { say: "Too many tries. Wait a little and try again." } };
  const taken = await store.meetsFrom(new Date(now.getTime() - 3600e3).toISOString());
  const r = readBooking(body, { now, taken: taken.map((m) => m.starts_at) });
  if (!r.booking) return { status: r.status, body: { say: r.say, ...(r.times ? { times: r.times } : {}), ...(r.honest ? { honest: true } : {}) } };
  const settings = (await store.settings()) ?? {};
  const meet = await store.addMeet({ ...r.booking, meet_link: typeof settings.meetLink === "string" ? settings.meetLink : null });
  await store.event({ kind: "meet_booked", occurred_at: now.toISOString(),
    payload: { business: meet.business, city: meet.city ?? null, meet: meet.id, starts_at: meet.starts_at, source: "site", low: meet.figures?.low ?? null, high: meet.figures?.high ?? null } });
  const when = bookTimes(now, { taken: taken.map((m) => m.starts_at), max: PAGE_TIMES }).find((t) => t.at === meet.starts_at);
  // the visitor's own calendar file: no guest on it, it is their copy
  const ics = invite({ meet: { ...meet, email: null }, now }).ics;
  return { status: 200, body: { booked: { at: meet.starts_at, label: when?.label ?? null, link: meet.meet_link, ics, token: meet.figures || !tokenOf ? null : tokenOf(meet) } } };
}

/** A drop notice as sent (lib/found.js dropNotice), checked: figures only, and a number only with its yes. */
export function readDrop(d) {
  if (!d || typeof d !== "object") return null;
  const low = cents(d.low), high = cents(d.high);
  if (low == null || high == null || high < low) return null;
  const count = (v) => (Number.isInteger(v) && v >= 0 && v < 1e6 ? v : null);
  const phone = d.okToText === true && /^\d{10}$/.test(String(d.phone ?? "")) ? String(d.phone) : null;
  return { low, high, accounts: count(d.accounts), finds: count(d.finds), clears: (low + high) / 2 >= BAR_CENTS, phone, ok_to_text: Boolean(phone) };
}

const perIpDrops = new SlidingWindow({ limit: 10, windowMs: 3600e3 });
/**
 * A drop noted for Hagen. One with a Meet's token (drop.meet: its file link, or /book's done page) has its figures
 * (drop.figures, keptOf) written onto that Meet alone, for its demo; meetOf (readMeetToken, given by the route, as
 * this file runs in the browser too) opens it. A token that does not open is ignored.
 */
export async function dropAnswer({ store, drop, now = new Date(), ip = "", meetOf = null }) {
  if (!perIpDrops.hit(ip || "none", now.getTime()).ok) return { status: 429, body: { say: "Too many tries." } };
  const d = readDrop(drop);
  if (!d) return { status: 422, body: { say: "Nothing to note." } };
  const id = meetOf && typeof drop.meet === "string" ? meetOf(drop.meet, now) : null;
  const kept = id ? readKept(drop.figures) : null;
  const onMeet = Boolean(kept && kept.low === d.low && kept.high === d.high && store.putMeetFigures && await store.putMeetFigures(id, kept));
  await store.event({ kind: "file_dropped", occurred_at: now.toISOString(), payload: { source: "start", ...d, ...(onMeet ? { meet: id } : {}) } });
  return { status: 200, body: { noted: true } };
}

const usdOf = (c) => `$${Math.floor(c / 100).toLocaleString("en-US")}`;
/** The follow-up Hagen texts from his own phone to a visitor who dropped a file and ticked the box. */
export function followUp(d, { now = new Date() } = {}) {
  const open = bookTimes(now);
  const times = open.filter((t) => t.day === open[0]?.day).slice(0, 2).map((t) => t.label);
  const offer = times.length === 2 ? `I have ${times[0]} or ${times[1]}.` : times.length ? `I have ${times[0]}.` : "";
  const text = `Hi, it's Hagen with Hubricon. You dropped your invoices on hubricon.com and Hubris found ${usdOf(d.low)} to ${usdOf(d.high)} a year. Want me to walk you through it? ${offer}`.trim();
  return { text, sms: d.phone ? `sms:+1${d.phone}&body=${encodeURIComponent(text)}` : null };
}

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

/**
 * POST /api/book: the page's one request. After a booking, Hagen's alerts go out at once (the hourly pass
 * is only the catch-up); a failure there never fails the visitor's booking.
 */
export async function handleBook(request, { store, hagen = null, now = () => new Date(), ip = "", meetOf = null, tokenOf = null }) {
  if (request.method !== "POST") return json({ say: "Book from hubricon.com/book." }, 405);
  if (!store) return json({ say: "Booking is not open yet. Try again in a minute." }, 503);
  let body;
  try { body = await request.json(); } catch { return json({ say: "Something went wrong. Try again." }, 400); }
  const at = now();
  const r = body?.drop ? await dropAnswer({ store, drop: body.drop, now: at, ip, meetOf }) : await bookingAnswer({ store, body, now: at, ip, tokenOf });
  if (r.status === 200 && hagen) { try { await hagen(at); } catch { /* the hourly pass sends it */ } }
  return json(r.body, r.status);
}
