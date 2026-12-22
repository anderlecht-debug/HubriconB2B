/**
 * Booking a call from the site: the three-step funnel (the overhaul of 2026-12-15; before it, docs/history/SPEC.md
 * section 14.3). Apply on /book, pick a time on the same page, land on /book/confirmed; an application we
 * can't take on today goes to /book/not-a-fit and is never sent a time. The server decides who qualifies
 * (data/booking.json: the trades we serve and min_annual_revenue_usd), so the calendar's times only ever leave it for a qualified application.
 *
 *   bookTimes(now, { taken, max })       open 20-minute calls in the host's zone, today first
 *   daysOf(times, max)                   the same times, held to the first `max` business days
 *   readFields(input, config)            an application's fields as sent, checked: { patch } | { status, say, field }
 *   qualifies(application, config)       a trade we sell to, and a revenue range that starts at or above the minimum
 *   calendarOf(meet, { now, links })     the visitor's own calendar file and the two add-an-event links
 *   linksOf(token, site)                 the booking's own links: move it, manage it, add a file to it
 *   handleBook(request, deps)            POST /api/book, one request shape per step:
 *     { apply: { ...fields } }             screen 1 done: the application is saved and its id answered
 *     { apply: { id, ...fields } }         each screen after: the same application, updated
 *     { apply: { id, ...fields, done } }   the last screen: decided. Qualified: the open times. Not: { go }, no times
 *     { times: { application | token } }   the open times again (a reload; a booking being moved)
 *     { book: { application, at } }        the call booked, the confirmation sent (lib/book_mail.js)
 *     { move: { token, at } }              the same booking at a new time
 *     { cancel: { token } }                the booking cancelled, its time open again
 *     { booking: { token } }               what /book/confirmed shows, by the booking's own link
 *     { task: "reminders" | "no_show" }    the scheduler's pass and the no-show mark, behind BOOKING_CRON_SECRET
 *     { drop: { ... } }                    a file dropped on a booked call's own link, /start?meet=<token>&add=file (task 10b)
 *   mapOf / keptOf / readKept / readDrop / dropAnswer / followUp   a file dropped on a call's own link
 *
 * This file runs in the browser too (/start reads bookTimes and keptOf from it), so it imports nothing of the
 * server's: the tokens (lib/meet_token.js), the settings (data/booking.json) and the sender (lib/book_mail.js) are
 * handed in by the route. The founder's own alert still comes from the meet_booked event (lib/founder_push.js).
 */
import { MEET_MINUTES, atLocal, joinLink } from "./meet.js";
import { SlidingWindow } from "./ratelimit.js";

export const HAGEN_ZONE = "America/Chicago";            // the host's zone: the hours below are kept in it
export const HOURS = [10, 11, 13, 14, 15, 16];          // the calls offered each weekday, in the host's zone
export const MAX_TIMES = 6;
export const PAGE_TIMES = 30;                           // five weekdays' hours
export const DAYS_SHOWN = 3;                            // /book opens on the next three business days
export const DAYS_MAX = 5;                              // and never shows more than five
const LEAD_MINUTES = 60;                                // a time at least this far out
export const NOT_A_FIT = "/book/not-a-fit";
/** The consent a visitor ticks, word for word as the page shows it; the one ticked is kept with the application. */
export const CONSENT = {
  email: "Email me reminders about my call.",
  sms: "Send me reminders about my call by email and text message. Message and data rates may apply. Reply STOP to a text to end them.",
};

const parts = (at, tz) => Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", weekday: "short" })
  .formatToParts(at).map((x) => [x.type, x.value]));
const dayOf = (at, tz) => { const p = parts(at, tz); return `${p.year}-${p.month}-${p.day}`; };
const clock = (at, tz) => new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit" }).format(at);

/** The days nobody is asked to take a call, in the host's zone: New Year's Day, July 4, Thanksgiving and Christmas Day. */
export function isHoliday(day) {
  const [y, m, d] = day.split("-").map(Number);
  const thursday = new Date(Date.UTC(y, m - 1, d)).getUTCDay() === 4;
  return ["1-1", "7-4", "12-25"].includes(`${m}-${d}`) || (m === 11 && thursday && Math.ceil(d / 7) === 4);
}

/** Up to six open calls: the weekday hours still ahead today, then the next weekdays', skipping holidays and any taken. */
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
    if (isHoliday(day)) continue;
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

/** The times of the first `max` business days: a day with one open hour is still a day. */
export function daysOf(times, max = DAYS_MAX) {
  const keys = [...new Set(times.map((t) => t.dayKey))].slice(0, max);
  return times.filter((t) => keys.includes(t.dayKey));
}

const limit = (v, d, lo, hi) => (Number.isInteger(v) && v >= lo && v <= hi ? v : d);
/** The times a qualified application is sent: at most five business days of them, three shown first. */
function openTimes(now, taken, config = {}) {
  const max = limit(config.days_max, DAYS_MAX, 1, DAYS_MAX), shown = Math.min(max, limit(config.days_shown, DAYS_SHOWN, 1, DAYS_MAX));
  const times = daysOf(bookTimes(now, { taken, max: PAGE_TIMES + HOURS.length }), max);
  return { times, days: { shown, max } };
}
const timesBody = (open, config) => ({ times: open.times.map((t) => ({ at: t.at })), days: open.days, minutes: MEET_MINUTES, video: config.video?.call_url || null });

const text = (v, max) => (typeof v === "string" && v.trim() ? v.trim().replace(/\s+/g, " ").slice(0, max) : null);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// ── the application ──────────────────────────────────────────────────────────────────────────────────────────────
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const one = (list, id) => (Array.isArray(list) && typeof id === "string" ? list.find((x) => x.id === id) ?? null : null);
/** What must be answered before an application is decided, in the page's order, each with what to say when it is not. */
export const REQUIRED = [
  ["first_name", "first", "What's your first name?"], ["email", "email", "What's your work email?"], ["business", "business", "What's your business called?"],
  ["industry", "industry", "Pick what your business does."], ["revenue", "revenue", "Pick your yearly revenue."], ["team", "team", "Pick your team size."],
  ["pain", "pain", "Tell us in a sentence what you want gone."], ["start_when", "start", "Pick when you would want to start."],
];
export const PAIN_MIN = 10;

/**
 * The fields of an application as sent, checked one by one. Only the fields present are read, so each screen sends
 * its own; one that is present and wrong is refused with the words the page shows under it.
 */
export function readFields(a = {}, config = {}) {
  const patch = {};
  const no = (field, say) => ({ status: 422, say, field });
  if (has(a, "first")) { const v = text(a.first, 60); if (!v) return no("first", "What's your first name?"); patch.first_name = v; }
  if (has(a, "email")) { const v = text(a.email, 200); if (!v || !EMAIL.test(v)) return no("email", "That email doesn't look right."); patch.email = v; }
  if (has(a, "phone")) {
    const digits = String(a.phone ?? "").replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
    if (digits && digits.length !== 10) return no("phone", "That number needs 10 digits. Leave it empty to skip it.");
    patch.phone = digits || null;
  }
  if (has(a, "business")) { const v = text(a.business, 120); if (!v) return no("business", "What's your business called?"); patch.business = v; }
  if (has(a, "website")) {
    const v = text(a.website, 200);
    if (v && !/^[^\s]+\.[^\s]{2,}$/.test(v)) return no("website", "That website doesn't look right. Leave it empty if you have none.");
    patch.website = v;
  }
  for (const [field, list, say] of [["industry", config.industries, "Pick what your business does."], ["revenue", config.revenue_ranges, "Pick your yearly revenue."],
    ["team", config.team_ranges, "Pick your team size."], ["start", config.start_options, "Pick when you would want to start."]]) {
    if (!has(a, field)) continue;
    if (!one(list, a[field])) return no(field, say);
    patch[field === "start" ? "start_when" : field] = a[field];
  }
  if (has(a, "pain")) { const v = text(a.pain, 1000); if (!v || v.length < PAIN_MIN) return no("pain", "Tell us in a sentence what you want gone."); patch.pain = v; }
  if (has(a, "software")) patch.software = text(a.software, 500);
  if (has(a, "tz")) { try { if (typeof a.tz === "string" && a.tz.length < 60) { new Intl.DateTimeFormat("en-US", { timeZone: a.tz }); patch.tz = a.tz; } } catch { /* an unknown zone is left out */ } }
  if (has(a, "src")) patch.source_code = typeof a.src === "string" && /^[a-z0-9][a-z0-9._-]{0,47}$/.test(a.src) ? a.src : null;
  return { patch };
}

/** A trade we serve (data/booking.json industries), and a range whose lower bound is at or above min_annual_revenue_usd. */
export function qualifies(application, config = {}) {
  const range = one(config.revenue_ranges, application?.revenue), min = config.min_annual_revenue_usd;
  return one(config.industries, application?.industry)?.serve === true && Boolean(range) && Number.isFinite(min) && Number.isFinite(range.min_usd) && range.min_usd >= min;
}

// ── a booked call, as the visitor sees it ────────────────────────────────────────────────────────────────────────
/** The booking's own links: every one carries the booking's sealed token (lib/meet_token.js), never its id. */
export function linksOf(token, site = "https://www.hubricon.com") {
  if (!token) return { move: null, manage: null, file: null };
  return { move: `${site}/book?move=${token}`, manage: `${site}/book/confirmed?m=${token}`, file: `${site}/start?meet=${token}&add=file` };
}

const stamp = (d) => new Date(d).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const icsText = (s) => String(s ?? "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const query = (o) => Object.entries(o).filter(([, v]) => v != null).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&");

/** The visitor's own copy of the call for their calendar: a file, and the same event on two calendars' own pages. */
export function calendarOf(meet, { now = new Date(), links = {} } = {}) {
  const start = new Date(meet.starts_at), end = new Date(start.getTime() + MEET_MINUTES * 60e3);
  const title = `Hubricon: your ${MEET_MINUTES}-minute call`;
  const link = joinLink(meet);
  const details = [`A ${MEET_MINUTES}-minute video call with our team at Hubricon. We map what Hubricon would build first for your business.`,
    `Join the video call: ${link}`, links.move ? `Need a different time? ${links.move}` : null].filter(Boolean).join("\n");
  const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Hubricon//Booking//EN", "METHOD:PUBLISH", "BEGIN:VEVENT",
    `UID:${meet.id}@hubricon.com`, `DTSTAMP:${stamp(now)}`, `DTSTART:${stamp(start)}`, `DTEND:${stamp(end)}`,
    `SUMMARY:${icsText(title)}`, `DESCRIPTION:${icsText(details)}`, `LOCATION:${icsText(link)}`, `URL:${link}`,
    "END:VEVENT", "END:VCALENDAR"].join("\r\n") + "\r\n";
  return { ics,
    google: `https://calendar.google.com/calendar/render?${query({ action: "TEMPLATE", text: title })}&dates=${stamp(start)}/${stamp(end)}&${query({ details, location: link })}`,
    outlook: `https://outlook.live.com/calendar/0/deeplink/compose?${query({ path: "/calendar/action/compose", rru: "addevent", subject: title, startdt: start.toISOString(), enddt: end.toISOString(), body: details, location: link })}` };
}

/** What /book/confirmed draws: the time, the way in, the calendar, and whether a text is coming as well. */
function bookedView(meet, { token = null, config = {}, now = new Date(), smsOn = false } = {}) {
  const links = linksOf(token, config.site);
  return { at: meet.starts_at, minutes: MEET_MINUTES, first: meet.first_name ?? null, business: meet.business, email: meet.email ?? null, link: joinLink(meet),
    token, moved: Boolean(meet.moved_at), sms: Boolean(smsOn && meet.ok_to_text && meet.phone), reminders: meet.reminders_ok === true,
    video: config.video?.before_call_url || null, contact: config.contact_email ?? null, calendar: calendarOf(meet, { now, links }) };
}

// ── the requests ─────────────────────────────────────────────────────────────────────────────────────────────────
const HOUR = 3600e3;
const perIpApply = new SlidingWindow({ limit: 80, windowMs: HOUR });
const perIp = new SlidingWindow({ limit: 8, windowMs: HOUR });
const perIpLook = new SlidingWindow({ limit: 60, windowMs: HOUR });
const WAIT = { status: 429, body: { say: "Too many tries. Wait a little and try again." } };
const GONE = { status: 404, body: { say: "We couldn't find your application. Start again.", restart: true } };
const takenFrom = async (store, now) => (await store.meetsFrom(new Date(now.getTime() - HOUR).toISOString()));
const tokenFor = (tokenOf, meet) => { try { return tokenOf ? tokenOf(meet) : null; } catch { return null; } };
/** The mail and the texts due for a call right now; a failure here never fails the visitor's request. */
const tell = async (mail, store, meet, now, token) => { if (mail) { try { await mail.run(store, meet, now, { token }); } catch { /* the scheduler's pass sends it */ } } };

/** One screen of the application: saved from the first screen on, decided on the last. */
async function applyAnswer({ store, apply, now, ip, config, mail }) {
  if (!perIpApply.hit(ip || "none", now.getTime()).ok) return WAIT;
  if (!apply || typeof apply !== "object" || apply.fax) return { status: 400, body: { say: "Something went wrong. Try again." } };
  const r = readFields(apply, config);
  if (!r.patch) return { status: 422, body: { say: r.say, field: r.field } };
  const smsOn = Boolean(mail?.smsOn), at = now.toISOString();
  let app;
  if (apply.id == null) {
    // the first screen: who to follow up with, kept from here on
    const lack = REQUIRED.slice(0, 3).find(([k]) => !r.patch[k]);
    if (lack) return { status: 422, body: { say: lack[2], field: lack[1] } };
    app = await store.addApplication({ ...r.patch, status: "started", created_at: at, updated_at: at });
    await store.event({ kind: "application_started", occurred_at: at, payload: { application: app.id, business: app.business, source: "site", src: app.source_code ?? null } });
  } else {
    if (typeof apply.id !== "string" || !UUID.test(apply.id)) return GONE;
    const was = await store.application(apply.id);
    if (!was) return GONE;
    if (was.status === "booked") return { status: 409, body: { say: "This application already has a call booked." } };
    app = Object.keys(r.patch).length ? (await store.putApplication(was.id, { ...r.patch, updated_at: at })) ?? { ...was, ...r.patch } : was;
  }
  if (apply.done !== true) return { status: 200, body: { application: { id: app.id }, sms: smsOn } };

  const lack = REQUIRED.find(([k]) => !app[k]);
  if (lack) return { status: 422, body: { say: lack[2], field: lack[1], application: { id: app.id } } };
  // the reminders box: unticked unless they ticked it, and a text only where texts are on and a number was given
  const yes = apply.consent === true, texts = yes && smsOn && Boolean(app.phone);
  const qualified = qualifies(app, config);
  app = (await store.putApplication(app.id, { status: qualified ? "qualified" : "not_qualified", submitted_at: at, updated_at: at,
    consent_email: yes, consent_sms: texts, consent_text: yes ? (smsOn ? CONSENT.sms : CONSENT.email) : null, consent_at: yes ? at : null })) ?? app;
  const about = { application: app.id, business: app.business, industry: app.industry, revenue: app.revenue, team: app.team, source: "site" };
  await store.event({ kind: "application_submitted", occurred_at: at, payload: { ...about, start: app.start_when } });
  await store.event({ kind: qualified ? "application_qualified" : "application_not_qualified", occurred_at: at, payload: about });
  // a trade we don't sell to, or under the minimum when one is set: the way to /book/not-a-fit, and not one time
  if (!qualified) return { status: 200, body: { qualified: false, go: NOT_A_FIT } };
  const open = openTimes(now, (await takenFrom(store, now)).map((m) => m.starts_at), config);
  return { status: 200, body: { qualified: true, application: { id: app.id }, business: app.business, pain: app.pain, sms: smsOn, ...timesBody(open, config) } };
}

/** The open times again: for a qualified application (a reload), or for a booking being moved (its own link). */
async function timesAnswer({ store, ask, now, ip, config, meetOf }) {
  if (!perIpLook.hit(ip || "none", now.getTime()).ok) return WAIT;
  const taken = await takenFrom(store, now);
  if (typeof ask?.token === "string") {
    const id = meetOf ? meetOf(ask.token, now) : null, meet = id ? await store.meet(id) : null;
    if (!meet || meet.cancelled_at) return { status: 404, body: { say: "That link no longer works. You can book a new call below." } };
    // the time they hold stays taken, by them: moving means picking another
    const open = openTimes(now, taken.map((m) => m.starts_at), config);
    return { status: 200, body: { move: true, current: { at: meet.starts_at }, business: meet.business, ...timesBody(open, config) } };
  }
  const app = typeof ask?.application === "string" && UUID.test(ask.application) ? await store.application(ask.application) : null;
  if (!app) return GONE;
  if (app.status !== "qualified") return { status: 403, body: { say: "This application has no times to pick from.", go: app.status === "not_qualified" ? NOT_A_FIT : "/book" } };
  const open = openTimes(now, taken.map((m) => m.starts_at), config);
  return { status: 200, body: { qualified: true, application: { id: app.id }, business: app.business, pain: app.pain, ...timesBody(open, config) } };
}

/** The table's own refusal of a second call at one time (meets_site_time_once). */
const sameTime = (err) => /duplicate|meets_site_time_once/i.test(String(err?.message));

/** The call booked: only for a qualified application, only at a time still open; then the confirmation goes out. */
async function bookAnswer({ store, book, now, ip, config, mail, tokenOf }) {
  if (!perIp.hit(ip || "none", now.getTime()).ok) return WAIT;
  const app = typeof book?.application === "string" && UUID.test(book.application) ? await store.application(book.application) : null;
  if (!app) return GONE;
  const view = (meet) => bookedView(meet, { token: tokenFor(tokenOf, meet), config, now, smsOn: mail?.smsOn });
  if (app.status === "booked" && app.meet_id) {
    const held = await store.meet(app.meet_id);
    if (held && !held.cancelled_at) return { status: 409, body: { say: "You already have a call booked.", booked: view(held) } };
  } else if (app.status !== "qualified") {
    return { status: 403, body: { say: "This application has no times to pick from.", go: app.status === "not_qualified" ? NOT_A_FIT : "/book" } };
  }
  const taken = (await takenFrom(store, now)).map((m) => m.starts_at);
  const open = openTimes(now, taken, config);
  const gone = { status: 409, body: { say: "That time was just taken. Pick another.", ...timesBody(open, config) } };
  if (!open.times.some((t) => t.at === book.at)) return gone;
  const settings = (await store.settings()) ?? {}, at = now.toISOString();
  let meet;
  try {
    meet = await store.addMeet({ application_id: app.id, business: app.business, first_name: app.first_name, email: app.email, phone: app.phone ?? null, tz: app.tz || HAGEN_ZONE,
      starts_at: book.at, meet_link: typeof settings.meetLink === "string" ? settings.meetLink : null, source: "site", tools_said: app.software ?? null,
      ok_to_text: app.consent_sms === true && Boolean(app.phone), reminders_ok: app.consent_email === true, created_at: at });
  } catch (err) {
    // two visitors on one time: the table lets one in (meets_site_time_once), the other picks again
    if (sameTime(err)) return gone;
    throw err;
  }
  await store.putApplication(app.id, { status: "booked", meet_id: meet.id, updated_at: at });
  // the pipeline entry the private page counts and the founder's alert reads (lib/founder_push.js), with what they asked for
  await store.event({ kind: "meet_booked", occurred_at: at, payload: { business: meet.business, city: null, meet: meet.id, starts_at: meet.starts_at, source: "site",
    application: app.id, industry: app.industry, revenue: app.revenue, team: app.team, start: app.start_when, pain: app.pain,
    // the same answers as the visitor read them, and what they pay for today, so the alert can say them (lib/founder_push.js)
    said: { industry: labelIn(config.industries, app.industry), revenue: labelIn(config.revenue_ranges, app.revenue), team: labelIn(config.team_ranges, app.team), start: labelIn(config.start_options, app.start_when), software: app.software ?? null } } });
  const token = tokenFor(tokenOf, meet);
  await tell(mail, store, meet, now, token);
  return { status: 200, alert: true, body: { booked: bookedView(meet, { token, config, now, smsOn: mail?.smsOn }) } };
}

/** The booking's own link opened: the Meet it names, unless the link is wrong, old, or the call was cancelled. */
async function meetBy(store, token, now, meetOf) {
  const id = meetOf && typeof token === "string" ? meetOf(token, now) : null;
  return id ? await store.meet(id) : null;
}
const NO_LINK = { status: 404, body: { say: "That link no longer works. Book a new call at hubricon.com/book.", go: "/book" } };

async function moveAnswer({ store, move, now, ip, config, mail, meetOf, tokenOf }) {
  if (!perIp.hit(ip || "none", now.getTime()).ok) return WAIT;
  const meet = await meetBy(store, move?.token, now, meetOf);
  if (!meet || meet.cancelled_at) return NO_LINK;
  const open = openTimes(now, (await takenFrom(store, now)).map((m) => m.starts_at), config);
  if (move.at === meet.starts_at) return { status: 409, body: { say: "That is the time you already have. Pick another, or keep it.", ...timesBody(open, config) } };
  if (!open.times.some((t) => t.at === move.at)) return { status: 409, body: { say: "That time was just taken. Pick another.", ...timesBody(open, config) } };
  const at = now.toISOString(), was = meet.starts_at, change = { starts_at: move.at, moved_at: at, no_show_at: null };
  let moved;
  try { moved = (await store.putMeet(meet.id, change)) ?? { ...meet, ...change }; } catch (err) {
    // two visitors on one time, as in bookAnswer: the table lets one in
    if (!sameTime(err)) throw err;
    const left = openTimes(now, (await takenFrom(store, now)).map((m) => m.starts_at), config);
    return { status: 409, body: { say: "That time was just taken. Pick another.", ...timesBody(left, config) } };
  }
  await store.event({ kind: "call_rescheduled", occurred_at: at, payload: { business: meet.business, meet: meet.id, from: was, starts_at: moved.starts_at, source: "site" } });
  const token = tokenFor(tokenOf, moved);
  await tell(mail, store, moved, now, token);
  if (mail?.notice) { try { await mail.notice("moved", moved, { was }); } catch { /* the event is the record */ } }
  return { status: 200, body: { booked: bookedView(moved, { token, config, now, smsOn: mail?.smsOn }) } };
}

async function cancelAnswer({ store, cancel, now, ip, mail, meetOf }) {
  if (!perIp.hit(ip || "none", now.getTime()).ok) return WAIT;
  const meet = await meetBy(store, cancel?.token, now, meetOf);
  if (!meet) return NO_LINK;
  if (meet.cancelled_at) return { status: 200, body: { cancelled: true } };
  const at = now.toISOString();
  await store.putMeet(meet.id, { cancelled_at: at });
  // the application is free to book again, so "changed your mind?" needs no second form
  if (meet.application_id) await store.putApplication(meet.application_id, { status: "qualified", meet_id: null, updated_at: at });
  await store.event({ kind: "call_cancelled", occurred_at: at, payload: { business: meet.business, meet: meet.id, starts_at: meet.starts_at, source: "site" } });
  if (mail?.notice) { try { await mail.notice("cancelled", meet, {}); } catch { /* the event is the record */ } }
  return { status: 200, body: { cancelled: true, application: meet.application_id ?? null } };
}

async function viewAnswer({ store, ask, now, ip, config, mail, meetOf }) {
  if (!perIpLook.hit(ip || "none", now.getTime()).ok) return WAIT;
  const meet = await meetBy(store, ask?.token, now, meetOf);
  if (!meet) return NO_LINK;
  if (meet.cancelled_at) return { status: 200, body: { cancelled: true } };
  return { status: 200, body: { booked: bookedView(meet, { token: ask.token, config, now, smsOn: mail?.smsOn }) } };
}

/** The same secret, compared without stopping at the first wrong letter. */
function sameSecret(given, secret) {
  if (!secret || typeof given !== "string" || given.length !== secret.length) return false;
  let diff = 0;
  for (let i = 0; i < secret.length; i++) diff |= given.charCodeAt(i) ^ secret.charCodeAt(i);
  return diff === 0;
}
// how far the pass looks: back a week for a no-show's follow-up, ahead past the furthest time /book offers
/** An answer's label in data/booking.json, by its id. */
const labelIn = (list, id) => (Array.isArray(list) ? list.find((o) => o.id === id)?.label ?? null : null);

const REMIND_BACK_DAYS = 8, REMIND_AHEAD_DAYS = 10;

/**
 * The scheduler's two jobs, behind BOOKING_CRON_SECRET. "reminders": every site call near now is asked what it is
 * owed (lib/book_mail.js schedule) and sent it once. "no_show": the explicit mark that a booked visitor did not
 * come, which is the only thing that sends the one follow-up; nothing here guesses who showed.
 */
async function taskAnswer({ store, body, now, mail, tokenOf }) {
  if (body.task === "no_show") {
    const meet = typeof body.meet === "string" && UUID.test(body.meet) ? await store.meet(body.meet) : null;
    if (!meet || meet.cancelled_at) return { status: 404, body: { say: "No such call." } };
    const marked = (await store.putMeet(meet.id, { no_show_at: now.toISOString() })) ?? { ...meet, no_show_at: now.toISOString() };
    await store.event({ kind: "call_no_show", occurred_at: now.toISOString(), payload: { business: meet.business, meet: meet.id, starts_at: meet.starts_at, source: "site" } });
    const sent = mail ? await mail.run(store, marked, now, { token: tokenFor(tokenOf, marked) }) : [];
    return { status: 200, body: { marked: true, sent } };
  }
  if (body.task !== "reminders") return { status: 400, body: { say: "No such task." } };
  const meets = await store.meetsAround(new Date(now.getTime() - REMIND_BACK_DAYS * 86400e3).toISOString(), new Date(now.getTime() + REMIND_AHEAD_DAYS * 86400e3).toISOString());
  const sent = [];
  for (const meet of meets) {
    if (!mail) break;
    try { for (const key of await mail.run(store, meet, now, { token: tokenFor(tokenOf, meet) })) sent.push({ meet: meet.id, key }); } catch { /* the next pass tries this call again */ }
  }
  return { status: 200, body: { checked: meets.length, sent } };
}

// ── a file dropped on a booked call's own link (/start?meet=<token>) ──────────────────────────────────────────────
/**
 * The shape of their business as their file draws it, for the demo's map (lib/demo_page.js mapBeat): how many of each
 * kind of thing, and the first and last day the file covers. Counts and two dates only: never a name, an amount or a line.
 */
export function mapOf(rows = []) {
  if (!Array.isArray(rows) || !rows.length) return null;
  const n = (f) => new Set(rows.map(f).filter((x) => x != null && x !== "")).size;
  const days = rows.map((r) => r.when).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d ?? "")).sort();
  return {
    customer: n((r) => r.whoNo ?? r.who), item: n((r) => r.code ?? r.what), order: n((r) => r.invoice ?? `${r.who}|${r.when}`), order_line: rows.length,
    price: n((r) => (r.unitCents != null ? `${r.who}|${r.code ?? r.what}|${r.unitCents}` : null)) || n((r) => `${r.who}|${r.code ?? r.what}`),
    payment: n((r) => (r.paid ? r.invoice ?? `${r.who}|${r.when}` : null)), first: days[0] ?? null, last: days.at(-1) ?? null,
  };
}
export const MAP_KINDS = ["customer", "item", "order", "order_line", "price", "payment"];

/** What a booking keeps of a file read before the call: counts and two dates, never a row, a name or an amount. */
export function keptOf(rows = []) {
  const map = mapOf(rows);
  return { accounts: map?.customer ?? 0, asOf: map?.last ?? null, map };
}

/** The kept counts as sent, checked: anything else in them is dropped, and a count that is not a count fails. */
export function readKept(k) {
  if (!k || typeof k !== "object") return null;
  const m = k.map && typeof k.map === "object" ? k.map : null;
  if (!m) return null;
  const day = (d) => (/^\d{4}-\d{2}-\d{2}$/.test(d ?? "") ? d : null);
  const map = Object.fromEntries([...MAP_KINDS.map((x) => [x, Number.isInteger(m[x]) && m[x] >= 0 ? m[x] : 0]), ["first", day(m.first)], ["last", day(m.last)]]);
  if (!map.customer) return null;
  return { accounts: Number.isInteger(k.accounts) && k.accounts >= 0 ? k.accounts : null, asOf: day(k.asOf), map };
}

/** A drop notice as sent (lib/found.js dropNotice), checked: counts only, and a number only with its yes. */
export function readDrop(d) {
  if (!d || typeof d !== "object") return null;
  const count = (v) => (Number.isInteger(v) && v >= 0 && v < 1e7 ? v : null);
  const accounts = count(d.accounts), lines = count(d.lines);
  if (accounts == null || lines == null) return null;
  const phone = d.okToText === true && /^\d{10}$/.test(String(d.phone ?? "")) ? String(d.phone) : null;
  return { accounts, lines, phone, ok_to_text: Boolean(phone) };
}

const perIpDrops = new SlidingWindow({ limit: 10, windowMs: HOUR });
/**
 * A drop noted for the founder's alert. One with a call's token (drop.meet: its file link) has its counts
 * (drop.figures, keptOf) written onto that call alone, for its demo; meetOf (readMeetToken, given by the route, as
 * this file runs in the browser too) opens it. A token that does not open is ignored.
 */
export async function dropAnswer({ store, drop, now = new Date(), ip = "", meetOf = null }) {
  if (!perIpDrops.hit(ip || "none", now.getTime()).ok) return { status: 429, body: { say: "Too many tries." } };
  const d = readDrop(drop);
  if (!d) return { status: 422, body: { say: "Nothing to note." } };
  const id = meetOf && typeof drop.meet === "string" ? meetOf(drop.meet, now) : null;
  const kept = id ? readKept(drop.figures) : null;
  const onMeet = Boolean(kept && kept.accounts === d.accounts && store.putMeetFigures && await store.putMeetFigures(id, kept));
  await store.event({ kind: "file_dropped", occurred_at: now.toISOString(), payload: { source: "start", ...d, ...(onMeet ? { meet: id } : {}) } });
  return { status: 200, alert: true, body: { noted: true } };
}

/** The follow-up texted by hand to a visitor who dropped a file and ticked the box. It speaks as the company. */
export function followUp(d, { now = new Date() } = {}) {
  const open = bookTimes(now);
  const times = open.filter((t) => t.day === open[0]?.day).slice(0, 2).map((t) => t.label);
  const offer = times.length === 2 ? `We have ${times[0]} or ${times[1]}.` : times.length ? `We have ${times[0]}.` : "";
  const text = `Hi, it's the team at Hubricon. You dropped your invoices on hubricon.com. Want us to walk you through what Hubris would build from them? ${offer}`.trim();
  return { text, sms: d.phone ? `sms:+1${d.phone}&body=${encodeURIComponent(text)}` : null };
}

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

/**
 * POST /api/book: every request of the funnel. After a booking or a drop the founder's alerts go out at once (the
 * hourly pass is only the catch-up); a failure there never fails the visitor's request.
 */
export async function handleBook(request, { store, hagen = null, now = () => new Date(), ip = "", meetOf = null, tokenOf = null, config = null, mail = null, cronSecret = null }) {
  if (request.method !== "POST") return json({ say: "Book from hubricon.com/book." }, 405);
  if (!store) return json({ say: "Booking is not open yet. Try again in a minute." }, 503);
  let body;
  try { body = await request.json(); } catch { return json({ say: "Something went wrong. Try again." }, 400); }
  const at = now();
  let r;
  try {
    if (body?.drop) r = await dropAnswer({ store, drop: body.drop, now: at, ip, meetOf });
    else if (typeof body?.task === "string") {
      const given = request.headers.get("x-booking-secret") ?? (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
      if (!sameSecret(given, cronSecret)) return json({ say: "Not allowed." }, 401);
      r = await taskAnswer({ store, body, now: at, mail, tokenOf });
    }
    else if (!config) return json({ say: "Booking is not open yet. Try again in a minute." }, 503);
    else if (body?.apply) r = await applyAnswer({ store, apply: body.apply, now: at, ip, config, mail });
    else if (body?.times) r = await timesAnswer({ store, ask: body.times, now: at, ip, config, meetOf });
    else if (body?.book) r = await bookAnswer({ store, book: body.book, now: at, ip, config, mail, tokenOf });
    else if (body?.move) r = await moveAnswer({ store, move: body.move, now: at, ip, config, mail, meetOf, tokenOf });
    else if (body?.cancel) r = await cancelAnswer({ store, cancel: body.cancel, now: at, ip, mail, meetOf });
    else if (body?.booking) r = await viewAnswer({ store, ask: body.booking, now: at, ip, config, mail, meetOf });
    // a request from before the funnel (a time with no application): the way to the application, and no booking
    else r = { status: 400, body: { say: "Booking starts with a short application at hubricon.com/book.", go: "/book" } };
  } catch {
    return json({ say: "That didn't go through. Try again in a minute." }, 500);
  }
  if (r.status === 200 && r.alert && hagen) { try { await hagen(at); } catch { /* the hourly pass sends it */ } }
  return json(r.body, r.status);
}

/** An owner pressing the link to their call: straight on to the room; a word when it has none yet; the open times when there is
 *  no call to join. room(id): lib/closers.js roomOf */
export async function handleJoin(request, { room = null } = {}) {
  const to = (location) => new Response(null, { status: 302, headers: { location, "cache-control": "no-store", "referrer-policy": "no-referrer" } });
  const say = (words, status) => new Response(words, { status, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
  try {
    const call = room ? await room(new URL(request.url).searchParams.get("join") ?? "") : null;
    if (!call) return to("/book");
    return call.room ? to(call.room) : say("Your call's room isn't open yet. Press the same link again at the time of your call.", 200);
  } catch (err) {
    console.error("join:", err?.message ?? err);
    return say("Your call didn't open. Press the link again in a minute.", 503);
  }
}
