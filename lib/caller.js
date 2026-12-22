/**
 * The caller (docs/history/SPEC.md sections 13.2 to 13.4, task 9b): the script, the objections, the outcomes,
 * and what each call does to the list. Pure functions only; lib/caller_data.js reads and writes, and
 * lib/caller_page.js draws.
 *
 *   SCRIPT, GATEKEEPER, NOWHERE, VOICEMAIL, CALLED_BACK, TONE   the words; docs/manual/COLD_CALL.md is the same script on
 *                                      paper, and lib/caller.test.mjs fails when the two differ
 *   OBJECTIONS, CLARIFY                a shortcut key each
 *   OUTCOMES, DNC                                                 the outcomes across the bottom, keys 1 to 6 and 0
 *   fill(parts, lead, settings)        a step's words with this lead's names in them
 *   scriptFor(lead, settings)          the nine steps, filled, with the clients line once it is true
 *   inHours(lead, now)                 is it business hours where the lead is
 *   pick(rows, { now, suppressed })    the lead to call now and the one after: callbacks due, then new
 *   afterCall(lead, call, { now })     the lead's new state and the attempt row a call writes
 *   dayStats(attempts, { now })        dials, pickups, conversations and Meets, for the day and each block,
 *                                      where calls end in the script and which objections come up most
 *
 * Rewritten 2026-12-21 for the offer in docs/foundation/OFFER.md and for a caller who is not Hagen. The caller books the
 * demo and names no price: the closer says it at the end. The owner's own cost comes out of the owner's mouth (steps 4
 * and 5) and no line offers a figure or promises to save it. The honesty rules cover what is said aloud: no line implies
 * clients or results that do not exist yet. Step 3's second first sentence is used only when settings.clientsLine is on, and the door
 * refuses to turn it on before a client has paid an invoice (lib/admin_route.js).
 */

import { digits, shownPhone, telHref } from "./phone.js";

export const CALLER_TZ = "America/Chicago";   // Hagen's own day, for "today" and the blocks
export const PER_DAY = 300;
export const BLOCK_ON_MIN = 50, BLOCK_OFF_MIN = 10;
export const MAX_ATTEMPTS = 4;                // dials without a pickup before a lead is left
const HOURS = { open: 8, close: 17 };          // a business's day, in its own time zone, Monday to Friday
const CALLBACK_HOURS = { open: 7, close: 20 }; // a callback the owner asked for may sit outside it

export const TONE = "Calm, certain, a little slower than normal. Voice drops at the end of statements. Curious on questions. No \"how are you\". Ready to walk away. They know their shop better than you do: say it plainly, then let them talk.";

// each part is { say } (the caller's words, in ink) or { act } (a stage direction, in the caption ink and italic).
// "[your name]" is said by whoever is calling: Hagen does not call, a team does (docs/foundation/SALES.md)
export const GATEKEEPER = [
  { say: "Hi, it's [your name] with Hubricon, calling for {first}. Are they around?" },
  { act: "If asked what it is about:" },
  { say: "It's about the work your software leaves people doing by hand: late jobs, what to run next, what's short. Is {first} the right person for that, or is it someone else?" },
  { act: "If they are out:" }, { say: "When's the best time to catch them?" },
];

const PROBLEM_TODAY = "That's why I called. The biggest manufacturers get an engineer sent in to build what their software leaves out. We give a shop your size one too, except ours is AI. It learns how you already run, and builds around that.";
const PROBLEM_LATER = "That's why I called. We work with manufacturers who got tired of doing by hand what their software leaves out. The biggest companies get an engineer sent in to build it. We give a shop your size one too, except ours is AI.";

export const SCRIPT = [
  { key: "open", name: "OPEN", parts: [
    { say: "Hey, is this {first}?" }, { act: "Pause." },
    { say: "{first}, it's [your name] with Hubricon. We've never spoken. I called with a guess about your shop, and I want you to be blunt with me. Your software does the books, and the rest of it, what's late, what to run next, what's short, lives on a whiteboard, in a spreadsheet, or in your head. Am I right, or am I wrong?" },
    { act: "Stop. Let them answer." }] },
  { key: "answer", name: "THEIR ANSWER", parts: [
    { act: "If they say you're right:" }, { say: "Which part of that eats the most of your week?" },
    { act: "If they say you're wrong:" }, { say: "Huh. Good for you. What did you do to fix it?" }, { act: "Then:" }, { say: "And what does it still leave you doing by hand?" },
    { act: "Write down their exact words. You say them back at the close, and the closer opens the demo with them." }] },
  { key: "problem", name: "WHY I CALLED", parts: [{ act: "Once they've talked:" }, { say: "{problem}" }, { act: "Then straight on to the question." }] },
  { key: "questions", name: "THE COST QUESTION", parts: [
    { act: "Ask the one that fits what they just said. One, two at most." },
    { act: "Late jobs:" }, { say: "When a job runs late, what do you end up paying to get it out the door? Rush freight, overtime, a rush fee at the plater?" },
    { act: "Scheduling:" }, { say: "How often does a machine sit there waiting on material, a setup, or somebody to say what's next?" },
    { act: "Stock:" }, { say: "What's sitting on your shelves right now that you already know you won't use or sell?" },
    { act: "Big customers:" }, { say: "When you ship late or short, do your customers charge you back for it?" }] },
  { key: "consequence", name: "THEIR NUMBER", parts: [
    { say: "Ballpark, what did the last one cost you, all in?" }, { act: "Stop talking. The number has to be theirs. Never offer one." },
    { act: "If they don't know:" }, { say: "What would you guess? You know it better than I do." },
    { act: "Then:" }, { say: "And how often does that happen?" },
    { act: "Say both back in their words, write them down, then:" }, { say: "And if it's still like that a year from now?" }, { act: "Let the silence sit." }] },
  { key: "decision", name: "DECISION MAKER", parts: [{ act: "Gently:" }, { say: "Is that something you'd look at yourself, or would anyone else usually be involved?" }] },
  { key: "fix", name: "THE FIX", parts: [
    { say: "That's the kind of gap we build around." }, { act: "Pause. When they ask how:" },
    { say: "You say what's missing, in your own words. Hubris, that's our engineer, reads the files you already have, maps how your shop really runs, and builds what you asked for on top of it. You keep the software you've got. It's easier to show you than explain." },
    { act: "Never say it will save them the number they gave you." }] },
  { key: "deal", name: "THE DEMO", parts: [{ say: "It's twenty minutes on a video call. You see your own business mapped, and what we'd build for the thing you just told me about. The price comes at the end, once you've seen it, and yes or no is fine." }] },
  { key: "close", name: "THE CLOSE", parts: [
    { act: "Say their words and their number back first. Then:" },
    { say: "So {first}, from what you said, that's the part still landing on you. Worth twenty minutes to see what we'd build around it? I've got time this afternoon. Does two or four work better?" },
    { act: "Offer only times a closer is free. If someone else decides with them, get both on it. Send the invite while they are on the line and ask them to accept it. Then:" },
    { say: "Can I text you the link? If you can drop your invoice export on it before we talk, you'll see your own business on the screen instead of an empty page." }] },
];

export const NOWHERE = [{ act: "If the call is going nowhere:" }, { say: "Is there someone else there who deals with this more than you do?" }];
export const VOICEMAIL = [{ say: "Hi {first}, it's [your name] with Hubricon. I've got one question about how you keep track of what's late and what to run next. Call me back at {number}. Again, that's {number}." }];
export const CALLED_BACK = [{ say: "Hey {first}, thanks for calling back. It's [your name] with Hubricon. I had a guess about your shop, and I wanted you to tell me if I'm wrong." }, { act: "Then step 1's guess: the books are in the software, and the rest is on a whiteboard, in a spreadsheet, or in their head." }];

export const CLARIFY = "Clarify first, calm and curious. \"What do you mean by that?\" Then answer in a line or two and return to the demo. Loop back to the close up to three times, then thank them and move on. Lost your place? \"Sorry, let me back up. The short version: we build what your software leaves you doing by hand, around the way you already run.\"";

// a letter each. p, r, v and x are the dashboard's own keys. o, q and s went on 2026-12-21 with the lines about
// ordering apps and the founder's age; their letters are not used again, so a call logged before then is never read
// as a different objection
export const OBJECTIONS = [
  { key: "a", they: "Send me some info.", parts: [{ say: "Happy to. So I send the right thing, what would you need to see to know it's worth twenty minutes?" }, { act: "Then:" }, { say: "Honestly, the best info is your own shop on the screen. That's what the call is." }] },
  { key: "b", they: "Not interested.", parts: [{ say: "Totally fair. Before I go, since you know your shop better than I do: what's the one thing you or your team do by hand that drives you nuts?" }, { act: "If they answer, go to step 4. If not:" }, { say: "Thanks for picking up. Have a good one." }] },
  { key: "c", they: "We already have software, or an ERP.", parts: [{ say: "Good, keep it. What does it still leave you doing by hand?" }, { act: "Then:" }, { say: "That's the part we build. We work alongside what you've got, with nothing to switch off." }] },
  { key: "d", they: "I already use AI.", parts: [{ say: "Good, then you're ahead. This one learns your business from your own files and builds what's missing, and the AI you already use can plug into it." }] },
  { key: "e", they: "How much is it?", parts: [{ say: "Fair question. You'll hear the price at the end of the demo, once you've seen what we'd build, so you've got something to judge it against. If it's not worth it, you say no." }, { act: "If they ask again:" }, { say: "I'm not dodging you. I set up the call, and the person running it gives you the price, out loud, before you decide anything. Does two or four work better?" }] },
  { key: "f", they: "I don't share our data.", parts: [{ say: "I get that. You choose what you send. It's never sold, and no other business ever sees it. You can also come to the call without sending a thing." }] },
  { key: "g", they: "I'm busy, call me later.", parts: [{ say: "No problem. Is later today better, or tomorrow morning?" }, { act: "Pin an exact time." }] },
  { key: "h", they: "We're doing fine.", parts: [{ say: "Glad to hear it. If you could take one job off your own plate this week, what would it be?" }] },
  { key: "i", they: "Who else are you working with?", parts: [{ say: "You'd be among the first. That's why it starts with your own shop: you see what we'd build before you decide anything." }] },
  { key: "j", they: "How'd you get my number?", parts: [{ say: "It's the number listed for the business. I call manufacturers." }, { act: "Then back to the guess." }] },
  { key: "k", they: "We're too small.", parts: [{ say: "That's who this is for. An engineer used to be something only the biggest companies could pay for. Ours is AI, so a shop your size can have one." }] },
  { key: "l", they: "I don't trust AI.", parts: [{ say: "You're right not to trust it blind. It does nothing on its own: what it builds comes to you to keep or take out, and it writes to no one unless you tap it." }] },
  { key: "m", they: "We tried an ERP. It was a nightmare.", parts: [{ say: "What happened?" }, { act: "Let them explain. Then:" }, { say: "Most of that pain is typing everything into a new system. We don't ask you to retype anything or switch anything off. We read the exports you already have." }] },
  { key: "n", they: "Call me next quarter.", parts: [{ say: "Sure. Out of curiosity, what changes next quarter?" }] },
  { key: "t", they: "Are you with Palantir?", parts: [{ say: "No. Hubricon is its own company. We share one idea: the engineer comes to the business and builds around it." }] },
  { key: "u", they: "My office manager or IT person handles that.", parts: [{ say: "Happy to have them on the call. The first question is yours, though: what would you want built?" }, { act: "Book both of them." }] },
  { key: "w", they: "Is this a robot?", parts: [{ say: "No, I'm a real person. The engineer we give our customers is AI. I'm not." }] },
  { key: "y", they: "So you'll save me that money?", parts: [{ say: "I won't promise you a number. I don't know your shop yet. What I can promise is you'll see what we'd build for it, and you decide if it's worth it." }] },
  { key: "z", they: "We do defense work.", parts: [{ say: "That's no problem. We build for the business side: your quotes, your jobs, your stock. Your drawings, specs and defense files stay with you. What does your software still leave you doing by hand?" }, { act: "Book them like any other shop, and write DEFENSE on the note. No drawings, specs or defense files are ever sent to us." }] },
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
    .replace(/\{first\}, it's \[your name\] with Hubricon\. We've/g, first ? `${first}, it's [your name] with Hubricon. We've` : "It's [your name] with Hubricon. We've")
    .replace(/So \{first\}, from/g, first ? `So ${first}, from` : "So, from")
    .replace(/Hi \{first\}, it's/g, first ? `Hi ${first}, it's` : "Hi, it's")
    .replace(/Hey \{first\}, thanks/g, first ? `Hey ${first}, thanks` : "Hey, thanks")
    .replace(/\{first\}/g, first ?? "the owner")
    .replace(/\{problem\}/g, settings.clientsLine ? PROBLEM_LATER : PROBLEM_TODAY)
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
