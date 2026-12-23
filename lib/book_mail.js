/**
 * What a booked call is sent, and when (the overhaul of 2026-12-15, the booking funnel; lib/book.js books the call).
 *
 *   schedule(meet, now, { sms })     which messages are due for this call right now. Pure: it reads the call and
 *                                    the clock, nothing else. Each is { key, channel, slot }:
 *       confirm_email       at once, and for two hours after the time was set (booked or moved): always
 *       confirm_sms         the same, by text
 *       day_before_email    from 24 hours before the call until 2 hours before; not for a call booked inside it
 *       morning_sms         from 8:00 on the day, the visitor's own clock, until an hour before; not for a call
 *                           booked that same morning
 *       soon_sms            the last 15 minutes, with the link to join
 *       no_show_email       once, only after the call is marked a no-show (meets.no_show_at); then nothing more
 *                                    A text is due only where texts are on (data/booking.json sms.enabled and the
 *                                    SMS_ variables) AND the visitor ticked the box with a number (meets.ok_to_text).
 *                                    The day-before email is a reminder too, so it needs the box (meets.reminders_ok).
 *                                    The confirmation and the one no-show follow-up are about their own booking
 *                                    and go either way. A cancelled call is owed nothing.
 *   compose(key, meet, ctx)          the words: { subject, text, html } for an email, { body } for a text. Every
 *                                    one carries the way to reschedule. Hubricon speaks as a company: no person's
 *                                    name, no other company's name, no dash.
 *   bookMail({ config, env, ... })   the sender the route hands to lib/book.js:
 *       run(store, meet, now, { token })   sends what is due, each claimed first in meet_messages so nothing is
 *                                          sent twice; a send that fails lets its claim go for the next pass
 *       notice(kind, meet, { was })        tells FOUNDER_EMAIL a call was moved or cancelled
 *       smsOn                              whether texts are on, which the page's consent wording follows
 *   bookingConfig()                  data/booking.json
 *
 * Email goes through Resend (lib/tool_email.js sendResend), from "Hubricon" at BOOKING_EMAIL_FROM. While TEST_MODE
 * is on (lib/test_mode.js) every email goes to FOUNDER_EMAIL and every text to FOUNDER_PHONE, the visitor named in
 * it, and with neither set nothing is sent. With no RESEND_API_KEY nothing is sent and nothing fails.
 *
 * Server only (node:fs). Nothing a visitor typed as prose is mailed: a stranger must not be able to use Hubricon's
 * sender to deliver their own words to someone else's inbox, so the only thing of theirs in a message is a first
 * name made of letters.
 */
import { sendLimit } from "./send_limit.js";
import { readFileSync } from "node:fs";
import { MEET_MINUTES, atLocal, joinLink } from "./meet.js";
import { HAGEN_ZONE as HOST_ZONE, linksOf } from "./book.js";
import { isTestMode } from "./test_mode.js";
import { EMAIL_BUTTON, EMAIL_FONT, EMAIL_INK, EMAIL_INK_2, EMAIL_LIST, EMAIL_P, EMAIL_RULE, EMAIL_SMALL, EMAIL_URL, sendResend } from "./tool_email.js";

export const DEFAULT_FROM = "Hubricon <hagen.simmons@hubricon.com>";
const MIN = 60e3, HOUR = 3600e3, DAY = 86400e3;
export const CONFIRM_WITHIN_MS = 2 * HOUR;
export const NO_SHOW_WITHIN_MS = 7 * DAY;
export const MORNING_HOUR = 8;
export const SOON_MINUTES = 15;
export const KEYS = ["confirm_email", "confirm_sms", "day_before_email", "morning_sms", "soon_sms", "no_show_email"];

let cached = null;
/** The funnel's settings, read once. */
export function bookingConfig() {
  cached ??= JSON.parse(readFileSync(new URL("../data/booking.json", import.meta.url), "utf8"));
  return cached;
}

const zoneOf = (meet) => { try { new Intl.DateTimeFormat("en-US", { timeZone: meet.tz }); return meet.tz || HOST_ZONE; } catch { return HOST_ZONE; } };
const dayIn = (at, tz) => { const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(at)).map((x) => [x.type, x.value])); return `${p.year}-${p.month}-${p.day}`; };

export function schedule(meet, now = new Date(), { sms = false } = {}) {
  if (!meet || meet.cancelled_at) return [];
  const t = now.getTime(), start = Date.parse(meet.starts_at);
  if (!Number.isFinite(start)) return [];
  const email = Boolean(meet.email);
  if (meet.no_show_at) {
    const marked = Date.parse(meet.no_show_at);
    return email && t >= marked && t < marked + NO_SHOW_WITHIN_MS ? [{ key: "no_show_email", channel: "email", slot: "once" }] : [];
  }
  // when this time was set: the booking, or the last time it was moved
  const set = Date.parse(meet.moved_at ?? meet.created_at ?? ""), booked = Number.isFinite(set) ? set : -Infinity;
  const texts = sms && meet.ok_to_text === true && /^\d{10}$/.test(String(meet.phone ?? ""));
  const slot = new Date(start).toISOString();
  const due = [];
  const add = (key, channel) => due.push({ key, channel, slot });
  if (t >= booked && t < booked + CONFIRM_WITHIN_MS && t < start) {
    if (email) add("confirm_email", "email");
    if (texts) add("confirm_sms", "sms");
  }
  if (email && meet.reminders_ok === true && booked < start - DAY && t >= start - DAY && t < start - 2 * HOUR) add("day_before_email", "email");
  if (texts) {
    const tz = zoneOf(meet), morning = atLocal(dayIn(start, tz), MORNING_HOUR, 0, tz).getTime();
    if (booked < morning && t >= morning && t < start - HOUR) add("morning_sms", "sms");
    if (t >= start - SOON_MINUTES * MIN && t < start) add("soon_sms", "sms");
  }
  return due;
}

// ── the words ────────────────────────────────────────────────────────────────────────────────────────────────────
const plain = (s) => s.replace(/[  ]/g, " ");
const clockIn = (at, tz) => plain(new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit", timeZoneName: "short" }).format(new Date(at)));
/** "Tuesday, December 16 at 10:00 AM CST", on the visitor's own clock. */
export const whenSaid = (at, tz) => `${new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "long", month: "long", day: "numeric" }).format(new Date(at))} at ${clockIn(at, tz)}`;
const whenShort = (at, tz) => `${new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short", month: "short", day: "numeric" }).format(new Date(at))} at ${clockIn(at, tz)}`;
/** "today", "tomorrow", or "on Thursday", as the visitor's own calendar has it when the message goes out. */
function dayWord(at, now, tz) {
  const day = dayIn(at, tz);
  if (day === dayIn(now, tz)) return "today";
  if (day === dayIn(now.getTime() + DAY, tz)) return "tomorrow";
  return `on ${new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "long" }).format(new Date(at))}`;
}
/** A first name made of letters, or none: nothing else a visitor typed is ever mailed. */
const nameOf = (v) => (typeof v === "string" && /^\p{L}[\p{L}\p{M}'’ .-]{0,39}$/u.test(v.trim()) ? v.trim() : null);

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
function htmlBlock(b) {
  if (b.p) return `  <p ${EMAIL_P}>${esc(b.p)}${b.url ? ` <a href="${esc(b.url)}" style="color:${EMAIL_INK}">${esc(b.url)}</a>` : ""}</p>`;
  if (b.button) return `  <p style="margin:0 0 10px"><a href="${esc(b.url)}" ${EMAIL_BUTTON}>${esc(b.button)}</a></p>\n  <p ${EMAIL_SMALL}><a href="${esc(b.url)}" ${EMAIL_URL}>${esc(b.url)}</a></p>`;
  if (b.ol) return `  <ol ${EMAIL_LIST}>\n${b.ol.map((i) => `    <li style="margin:0 0 10px">${esc(i.text)}${i.url ? ` <a href="${esc(i.url)}" style="color:${EMAIL_INK}">${esc(i.url)}</a>` : ""}</li>`).join("\n")}\n  </ol>`;
  return `  <p ${EMAIL_SMALL}>${esc(b.small)}${b.url ? ` <a href="${esc(b.url)}" style="color:${EMAIL_INK_2}">${esc(b.url)}</a>` : ""}</p>`;
}
const textBlock = (b) => (b.button ? `${b.button}: ${b.url}` : b.ol ? b.ol.map((i, n) => `${n + 1}. ${i.text}${i.url ? ` ${i.url}` : ""}`).join("\n") : `${b.p ?? b.small}${b.url ? ` ${b.url}` : ""}`);
/** One letter, both ways: the look every Hubricon email has (lib/tool_email.js), signed by the company. */
function letter(blocks, contact) {
  const html = [
    `<div style="max-width:520px;margin:0 auto;padding:32px 24px;font-family:${EMAIL_FONT};color:${EMAIL_INK};font-size:16px;line-height:1.6">`,
    `  <p style="font-size:17px;font-weight:600;letter-spacing:-0.01em;color:${EMAIL_INK};margin:0 0 28px">Hubricon</p>`,
    ...blocks.map(htmlBlock),
    `  <hr style="border:0;border-top:1px solid ${EMAIL_RULE};margin:8px 0 20px">`,
    `  <p style="font-size:14px;color:${EMAIL_INK_2};margin:0">Hubricon${contact ? `<br><a href="mailto:${esc(contact)}" style="color:${EMAIL_INK_2}">${esc(contact)}</a>` : ""}</p>`,
    `</div>`,
  ].join("\n");
  return { html, text: [...blocks.map(textBlock), `Hubricon${contact ? `\n${contact}` : ""}`].join("\n\n") };
}

/** The words of one message. ctx: { now, links: linksOf(token, site), contact }. */
export function compose(key, meet, { now = new Date(), links = linksOf(null), contact = "hagen.simmons@hubricon.com" } = {}) {
  const tz = zoneOf(meet), when = whenSaid(meet.starts_at, tz), name = nameOf(meet.first_name);
  const hi = { p: name ? `Hi ${name},` : "Hi," };
  const link = joinLink(meet);
  // an email is opened days ahead as well as at the time, so the button says when it is for; the link works whenever it is pressed
  const join = { button: `Join on ${whenShort(meet.starts_at, tz)}`, url: link };
  const move = links.move ? { p: "Need a different time? Reschedule here:", url: links.move } : { p: "Need a different time? Reply to this email and we'll move it." };
  const moveText = links.move ? `Need a new time? ${links.move}` : `Need a new time? Email ${contact}`;
  if (key === "confirm_email") {
    const moved = Boolean(meet.moved_at);
    return { subject: moved ? `Your call is moved: ${when}` : `You're booked: ${when}`, ...letter([hi,
      { p: moved ? `Your call with our team is moved to ${when}.` : `Your ${MEET_MINUTES}-minute call with our team is booked for ${when}.` },
      join,
      { p: "On the call we map the first thing Hubricon would build for your business, and what it is worth to you in time or money. Nothing is charged for the call." },
      { p: "Before your call:" },
      { ol: [{ text: `Be on time. The call is ${MEET_MINUTES} minutes.` },
        { text: "Have your numbers ready: the software you use, and the jobs your team still does by hand." },
        ...(links.file ? [{ text: "Optional: add your invoice export, so the call runs on your real numbers.", url: links.file }] : [])] },
      move,
      ...(links.manage ? [{ small: "To cancel, open your booking:", url: links.manage }] : []),
    ], contact) };
  }
  if (key === "day_before_email") {
    const word = dayWord(meet.starts_at, now, tz);
    return { subject: `Your Hubricon call is ${word} at ${clockIn(meet.starts_at, tz)}`, ...letter([hi,
      { p: `A reminder: your ${MEET_MINUTES}-minute call with our team is ${word}, ${when}.` },
      join,
      { p: "Have your numbers ready: the software you use, and the jobs your team still does by hand." },
      move,
    ], contact) };
  }
  if (key === "no_show_email") {
    return { subject: "We missed you. Pick a new time.", ...letter([hi,
      { p: `We had a call set for ${when} and didn't connect.` },
      links.move ? { p: "If you still want to see the first thing Hubricon would build for your business, pick a new time here:", url: links.move }
        : { p: "If you still want to see the first thing Hubricon would build for your business, reply to this email and we'll set a new time." },
      { small: "This is the only note we'll send about it." },
    ], contact) };
  }
  if (key === "confirm_sms") return { body: `Hubricon: your call is ${meet.moved_at ? "moved to" : "booked for"} ${whenShort(meet.starts_at, tz)}. ${moveText} Reply STOP to end texts.` };
  if (key === "morning_sms") return { body: `Hubricon: your ${MEET_MINUTES}-minute call is today at ${clockIn(meet.starts_at, tz)}. ${moveText}` };
  if (key === "soon_sms") return { body: `Hubricon: your call starts in ${SOON_MINUTES} minutes. Join: ${link} ${moveText}` };
  throw new Error(`no such message: ${key}`);
}

/** The founder's own notice that a booked call was moved or cancelled, in the host's zone. Never sent to a visitor. */
export function composeNotice(kind, meet, { was = null } = {}) {
  const at = whenSaid(meet.starts_at, HOST_ZONE);
  const line = kind === "moved" ? `${meet.business} moved their call from ${was ? whenSaid(was, HOST_ZONE) : "its first time"} to ${at}.` : `${meet.business} cancelled their call on ${at}. The time is open again.`;
  return { subject: kind === "moved" ? `A call was moved: ${meet.business}` : `A call was cancelled: ${meet.business}`, text: line, html: `<p ${EMAIL_P}>${esc(line)}</p>` };
}

// ── the sender ───────────────────────────────────────────────────────────────────────────────────────────────────
const ten = (v) => { const d = String(v ?? "").replace(/\D/g, "").replace(/^1(?=\d{10}$)/, ""); return d.length === 10 ? d : null; };

/** One text through the provider named by the SMS_ variables: a JSON POST of { to, from, body } with a bearer key. */
async function sendSmsHttp({ to, body }, { env, fetchFn }) {
  const url = env.SMS_PROVIDER_URL, key = env.SMS_PROVIDER_KEY, from = env.SMS_FROM;
  if (!url || !key || !from) return { ok: false, error: "SMS is not set up" };
  let dest = ten(to), words = body;
  if (!dest) return { ok: false, error: "no number" };
  if (isTestMode(env)) {
    const founder = ten(env.FOUNDER_PHONE);
    if (!founder) return { ok: false, error: "TEST_MODE is on and FOUNDER_PHONE is not set: nothing was sent" };
    words = `[TEST, meant for ${dest}] ${body}`; dest = founder;
  }
  try {
    const res = await fetchFn(url, { method: "POST", headers: { authorization: `Bearer ${key}`, "content-type": "application/json" }, body: JSON.stringify({ to: `+1${dest}`, from, body: words }), signal: sendLimit() });
    return res.ok ? { ok: true } : { ok: false, error: `HTTP ${res.status}` };
  } catch (err) { return { ok: false, error: String(err?.message || err) }; }
}

export function bookMail({ config = bookingConfig(), env = globalThis.process?.env ?? {}, fetchFn = fetch, sendEmail = null, sendSms = null } = {}) {
  const from = env.BOOKING_EMAIL_FROM || DEFAULT_FROM;
  const replyTo = (from.match(/<([^>]+)>/) ?? [null, from])[1];
  const smsOn = config.sms?.enabled === true && Boolean(sendSms || (env.SMS_PROVIDER_URL && env.SMS_PROVIDER_KEY && env.SMS_FROM));
  const email = sendEmail ?? ((m) => sendResend({ apiKey: env.RESEND_API_KEY, from, replyTo, to: m.to, subject: m.subject, text: m.text, html: m.html, once: m.once, fetchImpl: fetchFn, env }));
  const sms = sendSms ?? ((m) => sendSmsHttp(m, { env, fetchFn }));
  return {
    smsOn, from,
    async run(store, meet, now = new Date(), { token = null } = {}) {
      const ctx = { now, links: linksOf(token, config.site), contact: config.contact_email };
      const sent = [];
      for (const msg of schedule(meet, now, { sms: smsOn })) {
        const claim = { meet_id: meet.id, kind: msg.key, slot: msg.slot, channel: msg.channel };
        if (!(await store.claimMessage(claim))) continue;
        let ok = false;
        try {
          const m = compose(msg.key, meet, ctx);
          const r = msg.channel === "sms" ? await sms({ to: meet.phone, body: m.body, kind: msg.key }) : await email({ to: meet.email, subject: m.subject, text: m.text, html: m.html, kind: msg.key, once: `meet:${meet.id}:${msg.key}:${msg.slot}` });
          ok = r?.ok === true;
        } catch { ok = false; }
        if (ok) sent.push(msg.key); else await store.releaseMessage(claim);
      }
      return sent;
    },
    async notice(kind, meet, more = {}) {
      const to = String(env.FOUNDER_EMAIL ?? "").trim();
      if (!to) return { ok: false, error: "FOUNDER_EMAIL not set" };
      return email({ to, ...composeNotice(kind, meet, more), kind: `notice_${kind}` });
    },
  };
}
