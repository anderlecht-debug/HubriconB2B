/**
 * The caller (docs/build/SPEC.md sections 13.2 to 13.4, task 9b): the script, the objections, the outcomes,
 * and what each call does to the list. Pure functions only; lib/caller_data.js reads and writes, and
 * lib/caller_page.js draws.
 *
 *   SCRIPT, GATEKEEPER, NOWHERE, VOICEMAIL, CALLED_BACK, TONE   the words, exactly as section 13.3 has them
 *   OBJECTIONS, CLARIFY                                           section 13.4, a shortcut key each
 *   OUTCOMES, DNC                                                 the outcomes across the bottom, keys 1 to 6 and 0
 *   fill(parts, lead, settings)        a step's words with this lead's names in them
 *   scriptFor(lead, settings)          the nine steps, filled, with the clients line once it is true
 *   inHours(lead, now)                 is it business hours where the lead is
 *   pick(rows, { now, suppressed })    the lead to call now and the one after: callbacks due, then new
 *   afterCall(lead, call, { now })     the lead's new state and the attempt row a call writes
 *   dayStats(attempts, { now })        dials, pickups, conversations and Meets, for the day and each block,
 *                                      where calls end in the script and which objections come up most
 *
 * The honesty rules cover what Hagen says aloud (section 13.3): no line implies clients or results that do
 * not exist yet. Step 3's second first sentence is used only when settings.clientsLine is on, and the door
 * refuses to turn it on before a client has paid an invoice (lib/forest_route.js).
 */

import { digits, shownPhone, telHref } from "./phone.js";

export const CALLER_TZ = "America/Chicago";   // Hagen's own day, for "today" and the blocks
export const PER_DAY = 300;
export const BLOCK_ON_MIN = 50, BLOCK_OFF_MIN = 10;
export const MAX_ATTEMPTS = 4;                // dials without a pickup before a lead is left
const HOURS = { open: 8, close: 17 };          // a business's day, in its own time zone, Monday to Friday
const CALLBACK_HOURS = { open: 7, close: 20 }; // a callback the owner asked for may sit outside it

export const TONE = "Calm, certain, a little slower than normal. Voice drops at the end of statements. Curious on questions. No \"how are you\". Ready to walk away.";

// each part is { say } (Hagen's words, in ink) or { act } (a stage direction, in the caption ink and italic)
export const GATEKEEPER = [
  { say: "Hi, this is Hagen calling for {first}. Is he around?" },
  { act: "If asked what it is about:" },
  { say: "It's about how they handle their reorders. Is he in?" },
];

const PROBLEM_TODAY = "I'm calling distributors about something a lot of them miss: a regular account quietly starts ordering less, or a price hasn't moved since their costs went up, and they don't catch it till the money's gone.";
const PROBLEM_LATER = "We work with distributors who get frustrated when a regular account quietly starts ordering less, or a price hasn't moved since their costs went up, and they don't catch it till the money's gone.";

export const SCRIPT = [
  { key: "open", name: "OPEN", parts: [{ say: "Hey, is this {first}?" }, { act: "Pause." }, { say: "Hey {first}, it's Hagen with Hubricon, over in Dallas." }] },
  { key: "unsure", name: "THE UNSURE TONE", parts: [{ act: "Slow, a little puzzled:" }, { say: "Yeah... I'm actually not sure if you can even help me with this or not..." }] },
  { key: "problem", name: "THE PROBLEM", parts: [{ act: "In the same tone:" }, { say: "{problem} I'm not sure if that's something you've run into or not?" }, { act: "Then stop talking." }] },
  { key: "questions", name: "QUESTIONS", parts: [
    { say: "How'd you land your very first customer?" }, { act: "Let him tell it." },
    { say: "And now, with all the accounts you've got, how do you keep an eye on which ones are starting to order less?" },
    { say: "When's the last time you lost one without seeing it coming?" },
    { say: "What's a good account worth to you over a year?" },
    { act: "If he says they are fine:" }, { say: "That's great to hear. Just out of curiosity, how would you know if one was?" }] },
  { key: "consequence", name: "THE CONSEQUENCE", parts: [{ say: "So if two or three are doing that right now and nobody's flagged it, what does that end up costing you this year?" }, { act: "Let the silence sit." }] },
  { key: "decision", name: "DECISION MAKER", parts: [{ act: "Gently:" }, { say: "Is that something you'd look at yourself, or would anyone else usually be involved?" }] },
  { key: "fix", name: "THE FIX", parts: [
    { say: "Your next lost account is already showing up in your numbers. We find it before it's gone." }, { act: "Pause. When he asks how:" },
    { say: "Every account has a rhythm. One restaurant orders every nine days, another every three weeks. Hubris learns each account's rhythm from your invoices, and the moment one's late or ordering less than it should, it flags it, usually weeks before you'd notice. We're not another software; we're the infrastructure underneath your business. It's easier to show you than explain." }] },
  { key: "deal", name: "THE DEAL", parts: [{ say: "We build the system that takes your orders and keeps your accounts. Your first $1,000 starts it, and after that you only pay in a month we've made you $1,000." }] },
  { key: "close", name: "THE CLOSE", parts: [
    { say: "So {first}, from what you said, you usually find out an account's slipping once the orders have already stopped. Would it be worth 20 minutes to see what's actually in your numbers? And if there's nothing there, I'll tell you straight. I've actually got time this afternoon. Does 2 or 4 work better?" },
    { act: "Send the invite while he is on the line and ask him to accept it. Then:" },
    { say: "Are you near your computer? Can I text you the link? It takes two minutes to drop the export." }] },
];

export const NOWHERE = [{ act: "If the call is going nowhere:" }, { say: "Can I send you our free guide on spotting slipping accounts?" }];
export const VOICEMAIL = [{ say: "Hi {first}, it's Hagen. I'm calling in reference to {competitor}. Please give me a call back at {number}." }];
export const CALLED_BACK = [{ say: "Hey {first}, thanks for calling back. I was looking at distributors around {city}, including {competitor}, and how they handle reorders, and it got me wondering how you do it." }, { act: "Then step 2." }];

export const CLARIFY = "Clarify first, calm and curious. \"What do you mean by that?\" Then acknowledge, ask, and return to the Meet. Loop back to the close up to three times, then thank them and move on.";

// a to n, then o and q (p is the gatekeeper), in the order section 13.4 lists them
export const OBJECTIONS = [
  { key: "a", they: "Send me some info.", parts: [{ say: "Happy to. So I send the right thing, what would you need to see to know it's worth 20 minutes?" }, { act: "Then:" }, { say: "Honestly, the best info is your own numbers. Send the export and the Meet is the info." }] },
  { key: "b", they: "Not interested.", parts: [{ say: "Fair enough. So I don't bother you later, is that because you already catch accounts that slip, or it's just not a priority right now?" }] },
  { key: "c", they: "We already have software.", parts: [{ say: "Makes sense. How's that working when it comes to spotting an account that's ordering less?" }, { act: "Then:" }, { say: "We sit underneath what you've got. Nothing to switch on day one." }] },
  { key: "d", they: "I already use AI.", parts: [{ say: "Good. This isn't a chatbot. It's sealed predictions on your own numbers, with proof, and your own AI can plug straight into it." }] },
  { key: "e", they: "How much is it?", parts: [{ say: "$1,000 to start, and after that you only pay in a month we've made you $1,000, on your own invoices. Whether it's worth it depends on what's in your numbers, which is what the Meet's for." }] },
  { key: "f", they: "I don't share our data.", parts: [{ say: "I get that. It's read-only and walled off, and you see exactly what we see. Or I can send you a sample run on a made-up distributor right now." }] },
  { key: "g", they: "I'm busy, call me later.", parts: [{ say: "No problem. Is later today better, or tomorrow morning?" }, { act: "Pin an exact time." }] },
  { key: "h", they: "We're doing fine.", parts: [{ say: "Good to hear, most of the ones we talk to are. The question is whether a few accounts are quietly slipping underneath that. Would it hurt to know?" }] },
  { key: "i", they: "Who else are you working with?", parts: [{ say: "We're new with distributors. That's exactly why, after your first $1,000, you only pay in a month we've made you $1,000. If we don't make you money, we don't get paid." }] },
  { key: "j", they: "How'd you get my number?", parts: [{ say: "Your business listing. I'm calling distributors around {city}." }, { act: "Then back to the problem." }] },
  { key: "k", they: "We're too small.", parts: [{ say: "How many accounts do you have?" }, { act: "Under about 50: agree, thank him, move on. Over:" }, { say: "That's right in the range where a few slipping ones really add up." }] },
  { key: "l", they: "I don't trust AI with my customers.", parts: [{ say: "Fair. Nothing goes out past the limits you set, and you can stop anything. Mostly it's maths on your invoices." }] },
  { key: "m", they: "We tried something like this.", parts: [{ say: "What happened?" }, { act: "Let him explain. Then:" }, { say: "The difference is that after your first $1,000, you only pay in a month our moves have proven $1,000 on your own numbers." }] },
  { key: "n", they: "Call me next quarter.", parts: [{ say: "Sure. Out of curiosity, what changes next quarter?" }] },
  { key: "o", they: "We already use Pepper, Choco or an ordering app.", parts: [{ say: "Good, then your customers already order online. What did setting it up take, and are you on a contract?" }, { act: "Let him answer. Then:" }, { say: "We set up on the call, month to month, and after the first month you only pay in a month that's paid for itself. We can sit next to what you have. Nothing to switch off on day one." }] },
  { key: "q", they: "Our app already reads our texts and emails.", parts: [{ say: "Then keep it doing that. Does it also tell you who's ordering less, who stopped buying one of their usual items, whose prices are a year old, and who's paying late? That's what Hubris reads from the invoices you already have." }] },
];

export const OUTCOMES = [
  { key: "1", outcome: "no_answer", label: "No answer" },
  { key: "2", outcome: "voicemail", label: "Voicemail left" },
  { key: "3", outcome: "wrong_number", label: "Wrong number" },
  { key: "4", outcome: "not_interested", label: "Not interested" },
  { key: "5", outcome: "callback", label: "Callback" },
  { key: "6", outcome: "meet_booked", label: "Meet booked" },
];
export const DNC = { key: "0", outcome: "dnc", label: "Do not call" };
export const OUTCOME_KEYS = new Set([...OUTCOMES.map((o) => o.outcome), DNC.outcome]);
const NO_PICKUP = new Set(["no_answer", "voicemail", "wrong_number"]);

// ── the words, with this lead in them ──
const firstOf = (lead) => (lead?.owner_first || "").trim() || null;
export function fillText(text, lead, settings = {}) {
  const first = firstOf(lead);
  return text
    .replace(/Hey, is this \{first\}\?/g, first ? `Hey, is this ${first}?` : "Hey, who am I speaking with?")
    .replace(/Hey \{first\}, it's/g, first ? `Hey ${first}, it's` : "Hey, it's")
    .replace(/So \{first\}, from/g, first ? `So ${first}, from` : "So, from")
    .replace(/Hi \{first\}, it's/g, first ? `Hi ${first}, it's` : "Hi, it's")
    .replace(/Hey \{first\}, thanks/g, first ? `Hey ${first}, thanks` : "Hey, thanks")
    .replace(/calling for \{first\}\. Is he around\?/g, first ? `calling for ${first}. Is he around?` : "calling for the owner. Are they around?")
    .replace(/\{problem\}/g, settings.clientsLine ? PROBLEM_LATER : PROBLEM_TODAY)
    .replace(/\{competitor\}/g, lead?.competitor || "a distributor near you")
    .replace(/\{city\}/g, lead?.city || "Texas")
    .replace(/\{number\}/g, settings.callbackNumber ? shownPhone(settings.callbackNumber) : "your number");
}
export const fill = (parts, lead, settings) => parts.map((p) => (p.say ? { say: fillText(p.say, lead, settings) } : { act: fillText(p.act, lead, settings) }));

export function scriptFor(lead, settings = {}) {
  return {
    tone: TONE,
    gatekeeper: fill(GATEKEEPER, lead, settings),
    steps: SCRIPT.map((s) => ({ key: s.key, name: s.name, parts: fill(s.parts, lead, settings) })),
    nowhere: fill(NOWHERE, lead, settings),
    voicemail: fill(VOICEMAIL, lead, settings),
    calledBack: fill(CALLED_BACK, lead, settings),
    objections: OBJECTIONS.map((o) => ({ key: o.key, they: o.they, parts: fill(o.parts, lead, settings) })),
    clarify: CLARIFY,
  };
}

// ── phones: lib/phone.js, said again here for the pages that read them from the caller ──
export { digits, shownPhone, telHref };

// ── time, where the lead is ──
const partsIn = (now, tz) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short", hour: "numeric", minute: "numeric", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit" })
    .formatToParts(now).map((x) => [x.type, x.value]));
  return { weekday: p.weekday, hour: Number(p.hour) + Number(p.minute) / 60, date: `${p.year}-${p.month}-${p.day}` };
};
const WEEKEND = new Set(["Sat", "Sun"]);
export function inHours(lead, now, hours = HOURS) {
  const p = partsIn(now, lead?.tz || CALLER_TZ);
  return !WEEKEND.has(p.weekday) && p.hour >= hours.open && p.hour < hours.close;
}
/** Hagen's day ("2026-12-04"), in Central time. */
export const dayOf = (at) => partsIn(new Date(at), CALLER_TZ).date;

/** The same local hour on the next weekday where the lead is, clamped inside its business hours. */
export function nextBusinessDay(now, tz = CALLER_TZ) {
  const p = partsIn(now, tz);
  const hour = Math.min(Math.max(p.hour, HOURS.open + 1), HOURS.close - 1);
  let t = new Date(now.getTime() + 24 * 3600e3);
  while (WEEKEND.has(partsIn(t, tz).weekday)) t = new Date(t.getTime() + 24 * 3600e3);
  // move to the chosen local hour on that day
  const q = partsIn(t, tz);
  return new Date(t.getTime() + (hour - q.hour) * 3600e3);
}

// ── who to call ──
/**
 * rows: call_leads rows (qualified, status new or callback). suppressed: a Set of 10-digit numbers.
 * Callbacks that are due come first, oldest first; then new leads by priority. A number on the do-not-call
 * list is never offered, a number is offered once, and a lead only in its business hours (a callback, inside 7 to 20).
 */
export function pick(rows, { now = new Date(), suppressed = new Set(), skip = new Set(), n = 2 } = {}) {
  const ok = (r) => r.qualified !== false && r.phone && !suppressed.has(digits(r.phone)) && !skip.has(r.id);
  const due = rows.filter((r) => ok(r) && r.status === "callback" && r.callback_at && new Date(r.callback_at) <= now && inHours(r, now, CALLBACK_HOURS))
    .sort((a, b) => new Date(a.callback_at) - new Date(b.callback_at));
  const fresh = rows.filter((r) => ok(r) && r.status === "new" && inHours(r, now))
    .sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0) || String(a.business).localeCompare(String(b.business)) || String(a.id).localeCompare(String(b.id)));
  // one lead per number: two rows on one line (a referral, the same business from two sources) are one call, never
  // the same phone dialled twice back to back (lead counterexamples, 2026-12-11)
  const seen = new Set();
  return [...due.map((r) => ({ ...r, isCallback: true })), ...fresh]
    .filter((r) => { const d = digits(r.phone); if (seen.has(d)) return false; seen.add(d); return true; }).slice(0, n);
}

/** When the next lead opens, if none is open now: the next weekday at 8 in Central time, said plainly. */
export function closedSay(now = new Date()) {
  const p = partsIn(now, CALLER_TZ);
  if (!WEEKEND.has(p.weekday) && p.hour < HOURS.open) return "Businesses open at 8 in the morning. The list is ready for them.";
  return "Every lead's business is closed now. The list opens again at 8 on the next weekday morning.";
}

// ── what a call does ──
const clean = (s, max) => (typeof s === "string" ? s.trim().slice(0, max) : "") || null;

/**
 * call: { outcome, step (0-8, where the call ended), objections: [key], newObjection, note, block,
 *         okToText, callbackAt (ISO), referral: { name, phone } }
 * Returns { lead: the fields to update, attempt: the call_attempts row, suppress: the number to add to the
 * do-not-call list or null, referral: a new call_leads row or null, event: a funnel_events row or null }.
 */
export function afterCall(lead, call, { now = new Date() } = {}) {
  const outcome = call?.outcome;
  if (!OUTCOME_KEYS.has(outcome)) throw new TypeError(`unknown outcome ${outcome}`);
  const at = now.toISOString();
  const picked = !NO_PICKUP.has(outcome);
  const attempts = (lead.attempts ?? 0) + 1;
  const note = clean(call.note, 300);
  const notes = note ? [lead.notes, `${dayOf(now)}: ${note}`].filter(Boolean).join("\n").slice(-2000) : lead.notes ?? null;
  const patch = { attempts, pickups: (lead.pickups ?? 0) + (picked ? 1 : 0), last_outcome: outcome, last_called_at: at, notes, callback_at: null };

  if (outcome === "no_answer" || outcome === "voicemail") {
    // tried again the next weekday at the same hour, up to MAX_ATTEMPTS dials without anyone picking up
    const left = attempts >= MAX_ATTEMPTS && !(lead.pickups > 0);
    Object.assign(patch, left ? { status: "done" } : { status: "callback", callback_at: nextBusinessDay(now, lead.tz || CALLER_TZ).toISOString() });
  } else if (outcome === "callback") {
    const when = call.callbackAt && !Number.isNaN(Date.parse(call.callbackAt)) ? new Date(call.callbackAt) : nextBusinessDay(now, lead.tz || CALLER_TZ);
    Object.assign(patch, { status: "callback", callback_at: when.toISOString() });
  } else if (outcome === "dnc") {
    Object.assign(patch, { status: "dnc" });
  } else {
    Object.assign(patch, { status: "done" });   // wrong number, not interested, Meet booked
  }
  if (call.okToText === true) patch.ok_to_text = true;

  const objections = (Array.isArray(call.objections) ? call.objections : []).filter((k) => OBJECTIONS.some((o) => o.key === k)).slice(0, 14);
  const newObjection = clean(call.newObjection, 300);
  const step = Number.isInteger(call.step) && call.step >= 0 && call.step < SCRIPT.length ? call.step : null;
  const attempt = {
    lead_id: lead.id, at, outcome, picked_up: picked, step: picked ? step : null, objections, new_objection: newObjection, note,
    block: Number.isInteger(call.block) && call.block > 0 ? call.block : null, callback_at: patch.callback_at ?? null, ok_to_text: call.okToText === true,
    first_dial: (lead.attempts ?? 0) === 0,
  };

  // a name given on a no: the same business, asked for by that name (a new number makes a lead of its own)
  let referral = null;
  const name = clean(call.referral?.name, 80);
  if (name && (outcome === "not_interested" || outcome === "callback")) {
    const phone = digits(call.referral?.phone) ?? digits(lead.phone);
    const first = name.split(/\s+/)[0];
    referral = phone !== digits(lead.phone)
      ? { new: { source_key: `referral:${lead.id}:${phone}`, source: "referral", metro: lead.metro, tz: lead.tz, business: lead.business, owner_name: name, owner_first: first,
        phone, city: lead.city, state: lead.state, category: lead.category, sells: lead.sells, competitor: lead.competitor, competitor_fact: lead.competitor_fact,
        competitor_url: lead.competitor_url, ordering_app: lead.ordering_app, fact: lead.fact, why: `${lead.owner_first || "The owner"} at ${lead.business} named ${name}`,
        qualified: true, priority: (lead.priority ?? 0) + 3, status: "new", referred_by: lead.id } }
      : null;
    if (!referral) {
      // the same number: ask for them by name on the next weekday
      Object.assign(patch, { owner_name: name, owner_first: first, status: "callback", callback_at: nextBusinessDay(now, lead.tz || CALLER_TZ).toISOString(),
        notes: [patch.notes, `${dayOf(now)}: ${lead.owner_first || "They"} named ${name}.`].filter(Boolean).join("\n").slice(-2000) });
      attempt.callback_at = patch.callback_at;
    }
  }

  // the Learning room reads what was said on calls: one event per call that met an objection
  const said = newObjection ?? (objections.length ? OBJECTIONS.find((o) => o.key === objections[0]).they : null);
  const event = said ? { kind: "call_logged", payload: { business: lead.business, objection: said, objections, outcome }, occurred_at: at } : null;

  return { lead: patch, attempt, suppress: outcome === "dnc" ? digits(lead.phone) : null, referral: referral?.new ?? null, event };
}

// ── the day ──
/** attempts: call_attempts rows. "Today" is Hagen's day in Central time; blocks are the numbers the browser sent. */
export function dayStats(attempts, { now = new Date() } = {}) {
  const today = dayOf(now);
  const rows = attempts.filter((a) => dayOf(a.at) === today);
  const count = (rs) => {
    const picked = rs.filter((a) => a.picked_up);
    return {
      dials: rs.length, pickups: picked.length,
      // a conversation got past the opener: into the script's third step, an objection, or a booking
      conversations: picked.filter((a) => (a.step ?? 0) >= 2 || (a.objections ?? []).length || a.new_objection || a.outcome === "meet_booked" || a.outcome === "callback").length,
      meets: rs.filter((a) => a.outcome === "meet_booked").length,
    };
  };
  const blocks = [...new Set(rows.map((a) => a.block).filter(Boolean))].sort((a, b) => a - b).map((b) => ({ block: b, ...count(rows.filter((a) => a.block === b)) }));
  // where calls that were picked up and did not book ended, and which objections came up, over 30 days
  const month = attempts.filter((a) => new Date(a.at) >= new Date(now.getTime() - 30 * 86400e3));
  const ends = SCRIPT.map((s, i) => ({ step: i + 1, name: s.name, n: month.filter((a) => a.picked_up && a.outcome !== "meet_booked" && a.step === i).length }));
  const tally = new Map();
  for (const a of month) for (const k of a.objections ?? []) tally.set(k, (tally.get(k) ?? 0) + 1);
  const objections = [...tally].sort((a, b) => b[1] - a[1]).map(([k, n]) => ({ key: k, they: OBJECTIONS.find((o) => o.key === k)?.they ?? k, n }));
  const fresh = rows.filter((a) => a.first_dial !== false).length;
  return { day: today, ...count(rows), ofDay: `${fresh} of ${PER_DAY}`, blocks, ends, objections };
}
