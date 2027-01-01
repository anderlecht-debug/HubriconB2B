/**
 * The caller (docs/history/SPEC.md sections 13.2 to 13.4, task 9b): the flow of a call, the objections, the outcomes,
 * and what each call does to the list. Pure functions only; lib/caller_data.js reads and writes, and
 * lib/caller_page.js and lib/team_page.js draw.
 *
 *   FLOW                               the five steps of a call: what each is for, what to get, when to move on
 *   PROBLEMS, problemsFor(makes)       the owner problems step 3 offers, and the three that fit what a lead makes
 *   GATEKEEPER, VOICEMAIL, CALLED_BACK, NOWHERE, NEVER, TONE   points for the rest of a call, and what is never said
 *   OBJECTIONS, CLARIFY                a shortcut key each, with points to make
 *   OUTCOMES, DNC                                                 the outcomes across the bottom, keys 1 to 6 and 0
 *   flowFor(lead, settings)            all of it with this lead's name and what they make in it
 *   stepAt(saved)                      the step a saved call ended on, whichever flow it was logged under
 *   inHours(lead, now)                 is it business hours where the lead is
 *   pick(rows, { now, suppressed })    the lead to call now and the one after: callbacks due, then new
 *   afterCall(lead, call, { now })     the lead's new state and the attempt row a call writes
 *   dayStats(attempts, { now })        dials, pickups, conversations and Meets, for the day and each block,
 *                                      where calls end in the flow and which objections come up most
 *
 * There is no script (Hagen, 2026-12-22): "they will all have the same flow", and every rep's words are their own
 * (lib/flow_words.js). So nothing here is a line to read out, but for an example or two marked as one. The paper is
 * docs/manual/COLD_CALL.md and the PDFs, written from these words by scripts/manuals.mjs.
 *
 * What holds whoever is talking: the rep says who they are and who they work for before asking about the business; names
 * no price, since the closer says it at the end of the demo (docs/foundation/OFFER.md); never offers or promises a
 * number; and says only what is built. Putting jobs on machines and planning a schedule are not
 * (docs/build/NEXT.md, lib/tool_recipes.js).
 */

import { digits, shownPhone, telHref } from "./phone.js";

export const CALLER_TZ = "America/Chicago";   // Hagen's own day, for "today" and the blocks
export const PER_DAY = 300;
export const BLOCK_ON_MIN = 50, BLOCK_OFF_MIN = 10;
export const MAX_ATTEMPTS = 4;                // dials without a pickup before a lead is left
const HOURS = { open: 8, close: 17 };          // a business's day, in its own time zone, Monday to Friday
const CALLBACK_HOURS = { open: 7, close: 20 }; // a callback the owner asked for may sit outside it

export const TONE = "Calm, certain, a little slower than normal. They know their business better than you do: say it plainly, then let them talk.";

/**
 * tab: the step in a word, for the bar. why: what it is for. get: what to find out or get across. careful: what goes
 * wrong if it is forgotten here. next: how they know it is time to move on. example: one way to say it, marked as one.
 * saved: the number call_attempts.step holds for it (stepAt).
 */
export const FLOW = [
  { key: "who", tab: "Who", name: "Breaking preoccupation", saved: 0,
    why: "Find out who picked up, and whether they're the one who decides.",
    get: ["Who you're speaking with. {who}", "Whether they decide what the business buys, or who does.", "Asked who's calling? Say so at once: your name, and Hubricon."],
    next: "You know who you have, and that they have a say. If they don't, get the name of who does and a good time to reach them." },
  { key: "intro", tab: "Intro", name: "Introduction", saved: 1,
    why: "Say who you are and who you work for, so they know why the phone rang.",
    get: ["Your own name, and that you're with Hubricon.", "Why you called them. {why}", "What Hubricon is, in one breath: an AI engineer that builds the software a business is missing."],
    example: "We build what your software leaves you doing by hand, around the way you already run.",
    next: "They know who's calling, and they're still talking to you." },
  { key: "problem", tab: "Problem", name: "Problem and solution", saved: 2,
    why: "Help the owner name what they still do by hand, then say what Hubricon does about it.",
    get: ["What still lives on a whiteboard, in a spreadsheet or in their head. Let them name it. If they can't, ask about one that fits what they make.",
      "Their own words, written down. If they put a number on it, the number is theirs: never offer one, correct it or promise it back.",
      "What we'd build for that one thing. Then stop and let them answer."],
    careful: "Late jobs and what to run next: write it down for the demo and promise nothing. Hubris doesn't put jobs on machines or plan a schedule.",
    next: "They've said the problem in their own words, and they want to know more about fixing it." },
  { key: "deal", tab: "Deal", name: "The deal", saved: 7,
    why: "Show them there's nothing to lose by looking.",
    get: ["No contract. Month to month, and they cancel online any time.", "They keep the software they have. Nothing gets switched off.", "The demo costs nothing. The price comes at the end of it, once they've seen what we'd build."],
    careful: "Asked for the price? It comes at the end of the demo, from the person who runs it. No figure, no range, no hint.",
    next: "They've heard the terms and aren't arguing with them." },
  { key: "demo", tab: "Demo", name: "To the demo", saved: 8,
    why: "Put a time on the calendar while they're still on the line.",
    get: ["What it is: twenty minutes on a video call. They see their own business mapped and what we'd build for the thing they named, and any questions come at the end.", "A time that suits them, with anyone else who decides on the call too.",
      "Their email for the invite. Ask before anyone texts them."],
    next: "The time is saved. Say it back to them, thank them and hang up." },
];

/**
 * What step 3 offers an owner who can't name one. Not a menu of what we sell: whatever they name instead is the better
 * one (docs/foundation/PROBLEMS.md). recipe: the list the product was measured on (lib/tool_recipes.js), or the owner's
 * own kinds of thing with a board and a calendar (lib/ontology.js setup.kinds), so nothing here is a promise of later.
 */
export const PROBLEMS = {
  quotes: { ask: "Quotes: where they live, and how anyone knows which ones became orders.", does: "We'd build one list of every quote they log, what it came to and what became of it.", recipe: "quotes" },
  materials_up: { ask: "Material going up: how they find out, and which of their own prices should have moved with it.", does: "We'd build the list of what each supplier raised and by how much, from the bills they already get.", recipe: "supplier_rises" },
  whiteboard: { ask: "What's on the whiteboard: machines due for service, molds, permits, anything only one person knows.", does: "We'd build their own list of it, with a board and a calendar of what's coming due.", recipe: "own kind" },
  running_low: { ask: "Running short: how they know something is about to run out before it does.", does: "We'd build the list of what runs out next, from how fast it goes and their count of what's on hand.", recipe: "running_low" },
  set_prices: { ask: "Prices in somebody's head: what each customer pays, and who is still on an old price.", does: "We'd build the list of customers paying less for an item than it usually sells for.", recipe: "prices_behind" },
  who_owes: { ask: "Late invoices: who chases them, and how they pick who to call first.", does: "We'd build the list of who owes what past its day, the longest first, from their own invoices.", recipe: "late_invoices" },
};
// what a lead makes, in the state lists' words and the list engine's; the first that fits, and a mix when none does
const FITS = [
  [/machinery|\bpumps?\b|valve|compressor|equipment|electr|instrument|motor|plastic|furniture|chemical|\bauto|tire|hardware|supplies|textile|apparel/i, ["running_low", "materials_up", "set_prices"]],
  [/food|bak|beverage|coffee|dairy|meat|poultry|seafood|produce|grocer|candy|snack|brew|packag|paper|box/i, ["set_prices", "running_low", "materials_up"]],
  [/machin|fabricat|weld|metal|steel|stamp|turned|cast|forg|plat(?:ed|ing)|coat|millwork|cabinet|wood|print|sign|tool|mold|concrete|stone|assembl/i, ["quotes", "materials_up", "whiteboard"]],
];
const ANY = ["whiteboard", "running_low", "who_owes"];
export const problemsFor = (makes) => (FITS.find(([re]) => re.test(makes ?? ""))?.[1] ?? ANY).map((key) => ({ key, ...PROBLEMS[key] }));

export const GATEKEEPER = ["Your name, Hubricon, and who you're calling for: {first}.", "Asked what it's about: the work their software leaves people doing by hand. Ask if {first} is the right person for that.", "If they're out, ask the best time to catch them."];
export const VOICEMAIL = ["Leave it live, in your own voice, after the beep. Never a recording.", "Fifteen seconds: your name, Hubricon, and one thing you'd like to ask them about how they run the place.", "The number to call you back on, said twice.{number}"];
export const CALLED_BACK = ["Thank them for calling back, then your name and Hubricon.", "Check you have the person who decides, then go to the problem."];
export const NOWHERE = ["Going nowhere? Ask if someone else there deals with this more than they do.", "Lost your place? Say so, say in one line what Hubricon does, and go back to the step you were on."];
export const NEVER = [
  "The price, or any hint of it. Not a range, not \"it's affordable\".",
  "A customer, a result or a partner that doesn't exist.",
  "A promise to save them money or make them money.",
  "That their software is bad. Ask what it leaves them doing by hand.",
  "That something is built when it isn't. Putting jobs on machines, planning a schedule, stacks of paper, video and voice are not.",
  "A text to anyone who didn't say yes to one on the call. And if they ask to come off the list, say it's done and mark them never to be called again.",
];

export const CLARIFY = "Ask what they mean first, calm and curious. Answer in a line or two, then go back to where you were. Offer the demo up to three times, then thank them and move on.";

// a letter each. p, r, v and x are the dashboard's own keys. o, q and s went on 2026-12-21 with the lines about
// ordering apps and the founder's age; their letters are not used again, so a call logged before then is never read
// as a different objection
export const OBJECTIONS = [
  { key: "a", they: "Send me some info.", points: ["Ask what they'd need to see to know it's worth twenty minutes.", "The best info is their own business on the screen. That's what the demo is."] },
  { key: "b", they: "Not interested.", points: ["Take it well. Ask for the one thing they or their team do by hand that drives them nuts.", "An answer takes you back to the problem. No answer: thank them and go."] },
  { key: "c", they: "We already have software, or an ERP.", points: ["Good, they keep it. Ask what it still leaves them doing by hand.", "That part is what we build, alongside what they have. Nothing gets switched off."] },
  { key: "d", they: "I already use AI.", points: ["Then they're ahead.", "This one learns their business from their own files and builds what's missing. The AI they use can plug into it."] },
  { key: "e", they: "How much is it?", points: ["A fair question: the price comes at the end of the demo, once they've seen what we'd build and have something to judge it against. If it's not worth it, they say no.", "Asked again: you set up the call, and the person running it gives the price out loud before they decide anything.", "No figure, no range, no hint."] },
  { key: "f", they: "I don't share our data.", points: ["They choose what they send, and can come to the demo without sending a thing.", "It's never sold, and no other business ever sees it."] },
  { key: "g", they: "I'm busy, call me later.", points: ["Ask if later today is better, or tomorrow morning.", "Pin an exact time and mark it Call back."] },
  { key: "h", they: "We're doing fine.", points: ["Glad to hear it. Ask which one job they'd take off their own plate this week."] },
  { key: "i", they: "Who else are you working with?", points: ["The truth: they'd be among the first.", "That's why it starts with their own business. They see what we'd build before they decide anything."] },
  { key: "j", they: "How'd you get my number?", points: ["It's the number listed for the business.", "Then back to the step you were on."] },
  { key: "k", they: "We're too small.", points: ["That's who this is for.", "An engineer used to be something only the biggest companies could pay for. Ours is AI, so a business their size can have one."] },
  { key: "l", they: "I don't trust AI.", points: ["They're right not to trust it blind.", "It does nothing on its own: what it builds is theirs to keep or take out, and it writes to no one unless they tap it."] },
  { key: "m", they: "We tried an ERP. It was a nightmare.", points: ["Ask what happened, and let them finish.", "Most of that pain is typing everything into a new system. We read the exports they already have, and nothing gets switched off."] },
  { key: "n", they: "Call me next quarter.", points: ["Ask what changes next quarter.", "If it's real, set the day and mark it Call back."] },
  { key: "t", they: "Are you with Palantir?", points: ["No. Hubricon is its own company.", "We share one idea: the engineer comes to the business and builds around it."] },
  { key: "u", they: "My office manager or IT person handles that.", points: ["Happy to have them on the demo. Book them both.", "The first question is still the owner's: what would they want built?"] },
  { key: "w", they: "Is this a robot?", points: ["No, you're a real person. The engineer we give our customers is AI. You're not."] },
  { key: "y", they: "So you'll save me that money?", points: ["You won't promise a number. You don't know their business yet.", "What you can promise: they'll see what we'd build for it, and they decide if it's worth it."] },
  { key: "z", they: "We do defense work.", points: ["That's no problem. We build for the business side: their quotes, their orders, their stock.", "Drawings, specs and defense files stay with them. None are ever sent to us.", "Book them like any other business, and write DEFENSE in the note."] },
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

// ── the flow, with this lead in it ──
const text = (v) => (typeof v === "string" ? v.trim() : "") || null;
const lower = (s) => (/^\p{Lu}\p{Ll}/u.test(s) ? s[0].toLowerCase() + s.slice(1) : s);
/** What each {word} in the flow stands for on this lead. */
const inIt = (lead, settings) => {
  const first = text(lead?.owner_first), makes = text(lead?.category) ?? text(lead?.sells), business = text(lead?.business) ?? "This business";
  return {
    first: first ?? "the owner",
    who: first ? `You're asking for ${first}.` : "There's no name on this one, so ask who runs the business.",
    why: makes ? `${business} is in ${lower(makes)}, and we build for businesses like it.` : `We build for businesses that make things, or sell them to other businesses.`,
    number: settings.callbackNumber ? ` Yours is ${shownPhone(settings.callbackNumber)}.` : "",
  };
};
export function flowFor(lead, settings = {}) {
  const words = inIt(lead, settings), fill = (t) => t.replace(/\{(\w+)\}/g, (_, k) => words[k]), all = (list) => list.map(fill);
  const makes = text(lead?.category) ?? text(lead?.sells);
  return {
    tone: TONE, makes, problems: problemsFor(makes),
    steps: FLOW.map(({ key, tab, name, why, get, careful = null, next, example = null }) => ({ key, tab, name, why, get: all(get), careful, next, example })),
    gatekeeper: all(GATEKEEPER), voicemail: all(VOICEMAIL), calledBack: all(CALLED_BACK), nowhere: all(NOWHERE), never: NEVER,
    objections: OBJECTIONS.map((o) => ({ ...o })), clarify: CLARIFY,
  };
}

/**
 * The step a saved call ended on. call_attempts.step was written by the nine-step script until 2026-12-22 (0 opening,
 * 1 their answer, 2 why I called, 3 the cost question, 4 their number, 5 who decides, 6 the fix, 7 the demo, 8 the
 * close), and nothing on a row says which it was logged under. So the five are kept on that same scale (FLOW saved),
 * where an old number and a new one mean the same place in a call: 2 to 6 were all the problem and its solution, 7 was
 * what is on offer and 8 the booking. An old 0 or 1 ended before the problem was named, as a new "who" or "intro" did.
 * From 2 up is a conversation, here and in the database (calls_on).
 */
export const stepAt = (saved) => (Number.isInteger(saved) && saved >= 0 && saved <= 8 ? FLOW.findLast((x) => x.saved <= saved).key : null);
/** What a page sends: a step's key, or the old number from one left open since before the change. */
const savedStep = (step) => (typeof step === "string" ? FLOW.find((x) => x.key === step)?.saved ?? null : stepAt(step) && step);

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
 * call: { outcome, step (where the call ended: a FLOW key), objections: [key], newObjection, note, block,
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
  const attempt = {
    lead_id: lead.id, at, outcome, picked_up: picked, step: picked ? savedStep(call.step) : null, objections, new_objection: newObjection, note,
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
      // a conversation got as far as the problem, an objection, or a booking
      conversations: picked.filter((a) => (a.step ?? 0) >= 2 || (a.objections ?? []).length || a.new_objection || a.outcome === "meet_booked" || a.outcome === "callback").length,
      meets: rs.filter((a) => a.outcome === "meet_booked").length,
    };
  };
  const blocks = [...new Set(rows.map((a) => a.block).filter(Boolean))].sort((a, b) => a - b).map((b) => ({ block: b, ...count(rows.filter((a) => a.block === b)) }));
  // where calls that were picked up and did not book ended, and which objections came up, over 30 days
  const month = attempts.filter((a) => new Date(a.at) >= new Date(now.getTime() - 30 * 86400e3));
  const ends = FLOW.map((x) => ({ step: x.key, name: x.name, n: month.filter((a) => a.picked_up && a.outcome !== "meet_booked" && stepAt(a.step) === x.key).length }));
  const tally = new Map();
  for (const a of month) for (const k of a.objections ?? []) tally.set(k, (tally.get(k) ?? 0) + 1);
  const objections = [...tally].sort((a, b) => b[1] - a[1]).map(([k, n]) => ({ key: k, they: OBJECTIONS.find((o) => o.key === k)?.they ?? k, n }));
  const fresh = rows.filter((a) => a.first_dial !== false).length;
  return { day: today, ...count(rows), ofDay: `${fresh} of ${PER_DAY}`, blocks, ends, objections };
}
