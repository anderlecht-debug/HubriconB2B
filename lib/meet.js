/**
 * Meet booked (docs/history/SPEC.md section 13.2, task 9c): what one key on the caller does once the owner
 * says yes. Pure functions; lib/caller_data.js writes the Meet and the pipeline entry.
 *
 *   meetTimes(now, tz)                the times to offer: 2 and 4 this afternoon where the lead is, as the
 *                                     script's close asks, or the next weekday's when those have passed
 *   invite({ meet, more })            the invite: a calendar file (.ics) and a Google Calendar link that opens
 *                                     Hagen's own calendar with the guest and the Meet link filled in, so the
 *                                     invite goes out from his account when he saves it
 *   message({ meet, fileLink })       the text with the Meet link and the file link, for Hagen to send from
 *                                     his own phone (an sms: link to the lead's number); only to a lead who
 *                                     said yes to "Can I text you the link?". The file link is the Meet's own
 *                                     (lib/meet_token.js meetFileLink), so a file dropped on it fills that
 *                                     Meet's demo with the prospect's figures; without one it is the bare /start
 *   personalise(view, { business, city, first })  the demo: a sample business's screens (Henderson Supply's, or
 *                                     their trade's) with the prospect's company name and first name in them and
 *                                     their city in the tag
 *
 * Nothing here sends anything. Calendar access was settled on 2026-12-02: Hagen sends the link himself.
 */
import { digits } from "./phone.js";

export const EXPORT_LINK = "https://hubricon.com/start";   // where the export is dropped (section 14.2, task 10)
export const MEET_MINUTES = 20;
/**
 * A Google Meet room's address, from however it was pasted (no https, a trailing slash, ?authuser=0), and nothing else:
 * null for any other site and for Meet's own pages (/new, /landing), so /join can only ever lead to a room.
 */
export const meetRoom = (s) => {
  const code = typeof s === "string" ? s.trim().match(/^(?:https?:\/\/)?meet\.google\.com\/([a-z]{3}-[a-z]{4}-[a-z]{3})\/?(?:[?#]\S*)?$/i)?.[1] : null;
  return code ? `https://meet.google.com/${code.toLowerCase()}` : null;
};
/** Said when what was pasted is not one. */
export const NOT_A_ROOM = "That isn't a Google Meet link. Copy the whole link Google gives you. It looks like meet.google.com/abc-defg-hij.";
/**
 * What the owner is sent to join with: Hubricon's own address, which opens the room of whoever runs their demo when it is
 * pressed (lib/closers.js roomOf). It is good from the booking on, before anyone is picked or any room is set, so nothing
 * they were sent ever goes stale.
 */
export const joinLink = (meet) => `https://www.hubricon.com/join/${meet.id}`;
export const SAMPLE_BUSINESS = "Henderson Supply", SAMPLE_OWNER = "Dale";

const partsIn = (at, tz) => Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "numeric", minute: "numeric", hourCycle: "h23", weekday: "short" })
  .formatToParts(at).map((x) => [x.type, x.value]));

/** The UTC instant of a wall-clock time on a given local date in tz. */
export function atLocal(date, hour, minute, tz) {
  const guess = new Date(`${date}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:00Z`);
  const p = partsIn(guess, tz);
  const shown = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute);
  return new Date(guess.getTime() - (shown - guess.getTime()));
}

export function timeSaid(at, tz, now = new Date()) {
  const t = new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit" }).format(new Date(at));
  const day = (d) => { const p = partsIn(d, tz); return `${p.year}-${p.month}-${p.day}`; };
  const when = day(new Date(at)), today = day(now), tomorrow = day(new Date(now.getTime() + 86400e3));
  const word = when === today ? "today" : when === tomorrow ? "tomorrow" : new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "long" }).format(new Date(at));
  return `${t} ${word}`;
}

/** Two times to offer, at least 15 minutes out: 2 and 4 this afternoon, else 10 and 2 on the next weekday. */
export function meetTimes(now = new Date(), tz = "America/Chicago") {
  const p = partsIn(now, tz);
  const today = `${p.year}-${p.month}-${p.day}`;
  const soon = now.getTime() + 15 * 60e3;
  const weekend = (d) => ["Sat", "Sun"].includes(partsIn(d, tz).weekday);
  const slots = weekend(now) ? [] : [atLocal(today, 14, 0, tz), atLocal(today, 16, 0, tz)].filter((d) => d.getTime() > soon);
  let next = new Date(now.getTime() + 86400e3);
  while (weekend(next)) next = new Date(next.getTime() + 86400e3);
  const q = partsIn(next, tz), day = `${q.year}-${q.month}-${q.day}`;
  for (const [h, m] of [[10, 0], [14, 0]]) if (slots.length < 2) slots.push(atLocal(day, h, m, tz));
  return slots.map((d) => ({ at: d.toISOString(), label: timeSaid(d, tz, now) }));
}

const stamp = (d) => new Date(d).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const icsText = (s) => String(s ?? "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

export function invite({ meet, now = new Date(), more = "" }) {
  const start = new Date(meet.starts_at), end = new Date(start.getTime() + MEET_MINUTES * 60e3);
  const title = `Hubricon: ${meet.business}'s numbers`;
  const link = joinLink(meet);
  const details = `${MEET_MINUTES} minutes with Hagen at Hubricon, on what's in ${meet.business}'s numbers.\nJoin on Google Meet: ${link}${more}`;
  const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Hubricon//Caller//EN", "METHOD:REQUEST", "BEGIN:VEVENT",
    `UID:${meet.id}@hubricon.com`, `DTSTAMP:${stamp(now)}`, `DTSTART:${stamp(start)}`, `DTEND:${stamp(end)}`,
    `SUMMARY:${icsText(title)}`, `DESCRIPTION:${icsText(details)}`, `LOCATION:${icsText(link)}`, `URL:${link}`,
    ...(meet.email ? [`ATTENDEE;CN=${icsText(meet.first_name || meet.business)};RSVP=TRUE:mailto:${meet.email}`] : []),
    "END:VEVENT", "END:VCALENDAR"].join("\r\n") + "\r\n";
  const q = new URLSearchParams({ action: "TEMPLATE", text: title, dates: `${stamp(start)}/${stamp(end)}`, details, location: link, ...(meet.email ? { add: meet.email } : {}) });
  return { ics, google: `https://calendar.google.com/calendar/render?${q}` };
}

export function message({ meet, okToText, now = new Date(), fileLink = EXPORT_LINK }) {
  const hi = meet.first_name ? `Hi ${meet.first_name}` : "Hi";
  const when = timeSaid(meet.starts_at, meet.tz || "America/Chicago", now);
  const text = `${hi}, it's Hagen with Hubricon. Here's the Google Meet for ${when}: ${joinLink(meet)}\n`
    + `If you can, drop your export here before then and I'll have your numbers ready: ${fileLink}`;
  const d = digits(meet.phone);
  return { text, fileLink, sms: okToText && d ? `sms:+1${d}&body=${encodeURIComponent(text)}` : null, needsLink: !meet.meet_link,
    say: okToText ? null : "Ask first: \"Can I text you the link?\" Tick OK to text when they say yes." };
}

/**
 * A sample business's screens (Henderson Supply's, or another trade's: lib/trades.js), with the prospect's name and
 * city: every string, all the way down. The sample's own business and owner are the file's (demo.made), so each
 * trade's are the ones replaced.
 */
export function personalise(view, { business, city, first } = {}) {
  const made = view?.demo?.made ?? {};
  const sampleBusiness = made.business || SAMPLE_BUSINESS, sampleOwner = made.owner || SAMPLE_OWNER;
  const swap = (s) => {
    let out = s;
    // "Trinity Produce Co." takes the sample's own full stop, never a second
    if (business) out = out.replaceAll(`${sampleBusiness}.`, business.endsWith(".") ? business : `${business}.`).replaceAll(sampleBusiness, business);
    if (first) out = out.replace(new RegExp(`\\b${sampleOwner}\\b`, "g"), first);
    return out;
  };
  const walk = (x) => (typeof x === "string" ? swap(x) : Array.isArray(x) ? x.map(walk) : x && typeof x === "object" ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, walk(v)])) : x);
  return { ...walk(view), sample: { city: city || null, business: business || sampleBusiness } };
}
