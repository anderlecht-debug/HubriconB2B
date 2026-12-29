/**
 * The owner app's view of one client (docs/history/SPEC.md section 10, task 7a): what Home shows, as a
 * pure function of that client's own files and log. It reads no clock but the `now` handed in.
 *
 *   ownerView({ inputs, log, owner, now, llm, discovery, watched, drafts, proposals }) -> {
 *     business, person, greeting, state, line, action, tree, rooms, menu, stock, own, yours, wiring
 *   }
 *
 * Three tabs: Today and Build (Hagen, 2026-12-19) and Your business, with Settings behind the person's initial (menu). person is the signed-in person's first name, or null.
 * yours is the Built room (lib/owner_yours.js): the lists the owner keeps, the lists ready
 * for them to keep (built from what they told Hagen on the demo, `discovery`, and their own top items: no AI needed), and
 * their own AI's connection, if they use one. wiring is Settings: the files.
 * watched is the last look at the owner's lists (lib/own_watch.js), so Today marks who is new on one.
 * drafts are what the owner's own AI kept for them, and proposals the changes it proposed, waiting; needs gathers everything that waits for their yes
 * (lib/owner_needs.js), and is not there when nothing does.
 * account, when one is named, is that account's page (lib/owner_account.js, task 7d), or null.
 *
 * state is "setup" until the owner opens Today (section 10.1, task 7b; since 2026-12-21 the four steps of
 * lib/onboarding.js, as view.path: the file, the map, the first gap and the list built from it). After that it is one of section 9.5's: empty (nothing sent yet: a seedling), loading (a file arrived and
 * Hubris is reading it), broken (a connection stopped, or a file could not be read), stale (a file
 * is overdue), quiet (every account on rhythm this week) or live. Each comes with one plain sentence
 * in Hubris's voice (section 9.7) and one action.
 */
import { softwareList } from "./software.js";
import { stockView } from "./owner_stock.js";
import { ownView } from "./own.js";
import { reportView } from "./weekly_report.js";
import { MAX_NAMES, newsOf } from "./own_watch.js";
import { seatOf } from "./access.js";
import { workToday } from "./work.js";
import { rulesView } from "./rule_book.js";
import { needsView } from "./owner_needs.js";
import { gapsOf, restingOf } from "./map_gaps.js";
import { staleOf } from "./day_said.js";
import { firstView } from "./owner_first.js";
import { fold, ontologyOf } from "./ontology.js";
import { sinceLast } from "./since_last.js";
import { businessHref } from "./owner_business.js";
import { withPages } from "./own_pages.js";
import { treeFrom } from "./tree_data.js";
import { localNow } from "./local_time.js";
import { workOf } from "./gap_work.js";
import { listsOf } from "./today_lists.js";
import { awayOf } from "./today_press.js";
import { yoursView } from "./owner_yours.js";
import { accountView } from "./owner_account.js";
import { lastFile } from "./last_file.js";
import { wiringView } from "./owner_wiring.js";
import { STALE_AFTER_DAYS } from "./stale.js";
import { defense } from "./defense.js";
import { pathOf } from "./onboarding.js";
import { introOf } from "./intro.js";
import { lastDay } from "./last_day.js";
import { waitingView } from "./waiting.js";

const DAY = 86400000;
const usd = (cents) => `$${Math.round(cents / 100).toLocaleString("en-US")}`;
const SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const said = (iso) => `${SHORT[+iso.slice(5, 7) - 1]} ${+iso.slice(8, 10)}`;

/**
 * The tabs, in the top bar's order: Today and Build, each named by what the owner gets from it (Hagen, 2026-12-19, "Yes." on a call
 * to "Today, for what's happening, and Build, for what Hubris has made for the business"; they replaced Today, Yours and
 * the Record), then Your business, the map of it, which was only behind a card in Build until 2026-12-22. Settings sits behind the person's initial, in MENU. The keys are the code's and the hash routes'
 * (Stripe's card page comes back to /app#wiring); only the names reach a screen.
 */
export const ROOMS = [{ key: "home", name: "Today" }, { key: "built", name: "Build" }, { key: "business", name: "Your business" }];
export const MENU = [{ key: "wiring", name: "Settings", says: "Your AI, your files and your plan" }];

/** How long each kind of file may go unsent before Home says so (lib/stale.js: the private page reads it in a browser). */
export { STALE_AFTER_DAYS };
const KIND_WORDS = { invoices: "invoice export", bills: "supplier bills", statement: "bank statement" };
const READING = { invoices: "invoices", bills: "supplier bills", statement: "bank statement" };
const ROOT_OF = { invoices: "invoices", bills: "bills", statement: "bank" };

/** Morning, afternoon or evening where the owner is (Texas first, so Central time unless set). */
export function partOfDay(now, timeZone = "America/Chicago") {
  const h = Number(new Intl.DateTimeFormat("en-US", { hour: "numeric", hourCycle: "h23", timeZone }).format(now));
  return h < 12 ? "Morning" : h < 17 ? "Afternoon" : "Evening";
}

/** "Morning, Mike." in the owner's own time zone. */
export function greeting({ name, now, timeZone }) {
  return `${partOfDay(now, timeZone)}${name ? `, ${name}` : ""}.`;
}

/** Each file's health: live, stale (overdue) or broken (it could not be read on the last run). */
export function fileHealth({ received = {}, log = [], now }) {
  const out = {};
  const lastBroken = [...log].reverse().find((l) => l.what === "broken" || l.what === "done");
  for (const [kind, at] of Object.entries(received)) {
    const age = at ? Math.floor((now.getTime() - Date.parse(at)) / DAY) : 0;
    out[kind] = { at, age, health: age > STALE_AFTER_DAYS[kind] ? "stale" : "live" };
  }
  if (lastBroken?.what === "broken") {
    // the file that arrived last is the one it could not read
    const newest = Object.entries(received).sort((a, b) => Date.parse(b[1] ?? 0) - Date.parse(a[1] ?? 0))[0];
    if (newest) out[newest[0]] = { ...out[newest[0]], health: "broken", brokenAt: lastBroken.at };
  }
  return out;
}

/** True when a file arrived after the agent last finished: Hubris is reading it now. */
export function readingNow({ received = {}, log = [] }) {
  const lastRun = [...log].reverse().find((l) => l.what === "done" || l.what === "broken" || l.what === "stopped");
  const newest = Object.entries(received).filter(([, at]) => at).sort((a, b) => Date.parse(b[1]) - Date.parse(a[1]))[0];
  if (!newest) return null;
  // the agent reads a file inside the request that brought it, so a log with lines but no run in its
  // window (only the owner's taps, say) means the last file was read long ago
  if (!lastRun) return log.length ? null : newest[0];
  return Date.parse(newest[1]) > Date.parse(lastRun.at) ? newest[0] : null;
}

const UPLOAD = (label) => ({ label, kind: "upload" });

/**
 * Home for one client. inputs is the store's (null when nothing has been sent); log its recent log, oldest first;
 * owner { name, business }.
 */
export function ownerView(args) {
  const v = homeView(args);
  const { inputs = null, owner = {}, now = new Date(), account = null, llm = null, discovery = null, watched = null, drafts = [], proposals = [] } = args;
  const setup = inputs?.setup ?? owner.setup ?? {};
  // still in setup: the one path from the first file to the first thing built (lib/onboarding.js)
  if (v.state === "setup") return { ...v, path: pathOf({ setup, inputs, discovery }) };
  const timeZone = setup.time_zone ?? setup.timezone ?? "America/Chicago";
  const files = wiringView({ tree: v.tree, inputs, setup, now });
  const out = { ...v,
    // Settings: the files and how old they are
    wiring: files };
  // Today's stock card (docs/build/STOCK.md): what's low and the order to send, or the count that would say it
  out.stock = stockView({ inputs, business: v.business });
  // what the owner asked Hubris to keep an eye on, through their own assistant (lib/own.js): the ones due today, worked out now
  const asOf = lastDay(inputs?.rows, inputs?.today);
  const today = localNow(now, timeZone).date;
  out.own = asOf ? ownView(inputs?.own, inputs, asOf, { today, max: MAX_NAMES + 1, news: (o, r) => newsOf(o, r, inputs, { today, last: watched }) }) : null;
  // who has what on their lists (lib/work.js): what is theirs to finish, and what their people have
  const work = asOf ? workToday(inputs, { me: { id: owner.id ?? "owner", name: owner.name ?? null }, seat: owner.seat ?? seatOf({ role: "owner" }), today }) : null;
  if (work) out.work = work;
  // their own pieces of software: what needs somebody in each, and each as one line of Build (lib/software.js)
  if (setup.apps?.length || setup.apps_off?.length) out.software = softwareList(inputs, { seat: owner.seat ?? seatOf({ role: "owner" }), today });
  // what the rules they set told them this week, and Build's part (lib/rule_book.js)
  const rules = asOf ? rulesView(inputs, { me: { id: owner.id ?? "owner", name: owner.name ?? null }, seat: owner.seat ?? seatOf({ role: "owner" }), today }) : null;
  if (rules) out.rules = rules;
  // Built: every list the owner keeps, the lists ready for them to keep (from the demo's answers and their own top items),
  // and their own AI's connection, if they use one
  out.yours = yoursView({ own: inputs?.own, inputs, asOf: asOf || null, llm, timeZone, discovery: discovery ?? setup.discovery ?? null, gaps: setup.gaps ?? null });
  // the weekly report made of those lists (lib/weekly_report.js), on the morning the owner chose
  const report = reportView(inputs, today);
  if (report) out.report = report;
  // each name on a kept list opens its own page on the map (lib/own_pages.js)
  const ont = inputs?.rows?.length || inputs?.bills?.length ? ontologyOf(inputs) : null;
  if (out.own) out.own.due = withPages(out.own.due, inputs?.own, ont, inputs);
  out.yours.lists = withPages(out.yours.lists, inputs?.own, ont, inputs);
  if (out.yours.proposed) out.yours.proposed = withPages(out.yours.proposed, [], ont, inputs);   // plain until it is kept
  // and each customer in Today's table opens the same page, with their orders, prices and payments
  if (ont && v.tree?.accounts?.length) {
    out.tree = { ...v.tree, accounts: v.tree.accounts.map((a) => { const x = ont.get("customer", fold(a.name)); return x ? { ...a, page: businessHref({ thing: "customer", key: x._key }) } : a; }) };
  }
  // everything that waits for the owner's yes, in one card; the view carries nothing when nothing waits
  const needs = needsView({ inputs, ont, drafts, proposals, yours: out.yours, timeZone });
  if (needs) out.needs = needs;
  // the names on their invoices nobody has said for sure (lib/line_names.js): asked once, holding nothing back
  const names = ont?.doubts.names.length ?? 0;
  if (names) out.names = names;
  // the gaps on their map, each with what to do and the list that keeps it closed (lib/map_gaps.js): Today opens on them
  const desk = { inputs, ont, person: owner.name ?? setup.owner_first_name ?? null, business: v.business };
  const gaps = ont && inputs?.rows?.length ? gapsOf({ inputs, ont, asOf, kept: inputs.own ?? [], right: inputs.setup?.right, today, work: (g) => workOf(g, desk) }) : [];
  // what looks wrong and what is stuck, as Your business reads it (lib/owner_first.js), first on Today. Who is behind on
  // paying is counted from the gaps, so the sentence and the cards under it say the same
  const first = firstView(ont, inputs?.setup, gaps);
  if (first) out.first = first;
  out.calendar = today;
  const away = ont && inputs?.rows?.length ? awayOf(inputs, ont, today, (g) => workOf(g, desk)) : [];
  if (away.length) out.away = away;
  // what they turned on, worked here every day whatever its weekday (lib/today_lists.js)
  const seat = owner.seat ?? seatOf({ role: "owner" }), lists = asOf && ont ? listsOf(inputs, { ont, seat, asOf, today, desk, state: new Map(out.yours.lists.map((l) => [l.name, l])), news: (o, r) => newsOf(o, r, inputs, { today, last: watched })?.isNew }) : [];
  if (lists.length) out.lists = lists;
  // Build's table counts what is left on each the way Today does, so the two never say two figures of one list
  const leftOf = new Map(lists.map((l) => [l.name, l]));
  out.yours.lists = out.yours.lists.map((l) => { const t = leftOf.get(l.name); return t && t.left !== t.total ? { ...l, left: t.left, next: t.rows.find((r) => !r.done)?.who ?? null } : l; });
  // the list itself stays on the server: Keep sends its key, and it is worked out again there
  const resting = gaps.length || inputs?.setup?.handled?.length ? restingOf(inputs.setup, today).length : 0;
  if (resting) out.handled = resting;
  if (gaps.more) out.moreGaps = gaps.more;
  if ((gaps.more || gaps.unpaid) && gaps.rest?.length) out.restGaps = gaps.rest;
  // files older than this business ever leaves them are said to be, before anything read from them (lib/day_said.js)
  const stale = ont && inputs?.rows?.length ? staleOf(ont, today) : null;
  if (stale) out.stale = stale;
  if (gaps.unpaid) out.unpaidMore = gaps.unpaid;
  if (gaps.length || resting) out.gaps = gaps.map((g) => (g.build ? { ...g, build: { key: g.build.key, name: g.build.name, said: g.build.said, total: g.build.total } } : g));
  // what the newest file of each kind changed, until the next one (lib/since_last.js)
  const since = sinceLast({ inputs, setup, tree: v.tree, ont, now });
  if (since) out.since = since;
  // Today's sentence is the owner's own: what they keep, then what was built from their words, then what is ready to keep
  // (Hagen, 2026-12-19: "Only what owners name or keep")
  if (v.state === "live" || v.state === "quiet") Object.assign(out, todayLine(out));
  // the introduction (lib/intro.js): this person's own four jobs, on the names in front of them today
  const top = [...(v.tree?.accounts ?? [])].sort((a, b) => b.yearCents - a.yearCents)[0], met = top && ont?.things("customer").find((c) => fold(c._title) === fold(top.name));
  if (asOf && owner.userId) out.intro = introOf({ setup, id: owner.userId, customer: met ? { name: met._title, href: businessHref({ thing: "customer", key: met._key }) } : null,
    lists: [...(out.own?.due ?? []), ...out.yours.lists, ...(out.yours.proposed ?? []).map((l) => ({ ...l, mine: false }))].map((l) => ({ ...l, href: businessHref({ tool: l.name }) })) });
  // one account's page (task 7d), only when asked for: the tree zoomed in on its branch
  if (account) out.account = accountView({ name: account, inputs, tree: v.tree, owner, now });
  return out;
}

function homeView({ inputs = null, log = [], owner = {}, now = new Date() }) {
  const setup = inputs?.setup ?? owner.setup ?? {};
  const business = setup.business ?? owner.business ?? "";
  const name = owner.name ?? setup.owner_first_name ?? null;
  const waiting = waitingView(setup, inputs);
  const base = { ...(waiting ? { waiting } : {}), business, person: name, greeting: greeting({ name, now, timeZone: setup.timezone }), rooms: ROOMS, menu: MENU };

  // a business that has not opened its tree yet is still being set up, on the call
  if (inSetup(setup, inputs)) { const view = setupView({ setup, inputs, business, now }); return { ...base, state: "setup", setup: view, tree: treeOfSteps(view, setup, business) }; }

  if (!inputs) {
    const tree = treeFrom({ setup: { ...setup, business }, rows: [] });
    return { ...base, state: "empty", line: "Drop your first file and Hubris starts mapping your business.", action: UPLOAD("Drop your first file"), tree };
  }

  const health = fileHealth({ received: inputs.received, log, now });
  const tree = treeFrom({
    rows: inputs.rows, bills: inputs.bills, statement: inputs.statement,
    // no ordering page root since the three rooms of 2026-12-12: the app offers no ordering (an order placed on a page
    // set up before still grows its account's branch)
    setup: { ...setup, business },
    files: inputs.files, asOf: inputs.rows.length ? lastDay(inputs.rows, inputs.today) : now.toISOString().slice(0, 10),
  });
  // every source is a file, and a file is fixed by sending it again (The Wiring's "Fix this", task 7f)
  for (const r of tree.roots) {
    const kind = Object.keys(ROOT_OF).find((k) => ROOT_OF[k] === r.key);
    r.health = kind ? health[kind]?.health ?? "live" : "live";
  }

  // a file arrived and the agent has not finished with it
  const reading = readingNow({ received: inputs.received, log });
  if (reading) {
    // its lines are in the files this very view is drawn from, so Today says what they hold, never that they are coming
    if (inputs.rows.length) return { ...base, tree, state: "quiet", line: "Nothing needs you right now.", action: UPLOAD("Send this week's file") };
    const n = inputs[reading]?.length ?? 0;
    return { ...base, tree, state: "loading", line: `Reading your ${READING[reading]}: ${n.toLocaleString("en-US")} lines.`, action: UPLOAD("Add another file"), reading: { kind: reading, lines: n } };
  }
  // a file it could not read
  const broken = Object.entries(health).find(([, h]) => h.health === "broken");
  if (broken) {
    return { ...base, tree, state: "broken", line: `I couldn't read the ${KIND_WORDS[broken[0]]} that arrived on ${said(broken[1].at ?? broken[1].brokenAt)}. Send it again and I'll pick up from there.`, action: UPLOAD("Send it again") };
  }
  // the stalest overdue file
  const stale = Object.entries(health).filter(([, h]) => h.health === "stale").sort((a, b) => b[1].age - a[1].age)[0];
  if (stale) {
    return { ...base, tree, state: "stale", line: `Your last ${KIND_WORDS[stale[0]]} arrived ${stale[1].age} days ago.`, action: UPLOAD(`Send this ${stale[0] === "invoices" ? "week" : "month"}'s file`) };
  }
  // the files are in and read: Today's sentence is the owner's own lists' (todayLine), never a move of Hubris's own
  return { ...base, tree, state: "quiet", line: "Nothing needs you right now.", action: UPLOAD("Send this week's file") };
}

/**
 * Today's sentence and its one action: what looks wrong or is stuck in the owner's files (lib/owner_first.js), counted, then
 * the owner's own lists. With nothing wrong, the lists alone: a list they keep that has someone on it today
 * (its card is right under the sentence, so no button), else a list built from what they said, else the lists ready
 * from their own invoices (both kept in Build), else what waits for their yes, else nothing needs them. An account late on its usual order is no longer
 * the sentence: Hubris names only what the owner named or keeps.
 */
export function todayLine(v = {}) {
  const lead = v.first?.line, rest = listsLine(v);
  if (!lead) return rest;
  // then the owner's own lists due today; what is only ready, or waits for a yes, has its card and no sentence
  return { state: "live", action: null, line: (v.own?.due ?? []).some((w) => w.total > 0 || w.held) ? `${lead} ${rest.line}` : lead };
}
/** With this week's orders to look over (lib/buying.js, set on the view after it is made), Today never says nothing needs them. */
export const ordersLine = (v) => (v.buying?.state === "orders" && v.line === QUIET ? { state: "live", line: v.buying.bare ? "Some items are running low." : "This week's orders are ready to look over." } : null);
const QUIET = "Nothing needs you right now.";
function listsLine({ own = null, yours = null, needs = null } = {}) {
  const due = (own?.due ?? []).filter((w) => w.total > 0), held = (own?.due ?? []).filter((w) => w.held);
  if (due.length) {
    // a list with somebody new on it speaks first
    const first = due.find((w) => w.came) ?? due[0];
    const more = due.length - 1;
    return { state: "live", action: null, line: `Your list ${first.name} has ${first.total} today${first.came ? `, ${first.came} new` : ""}${first.recalled ? ", from the version before its last change" : ""}.${more ? ` ${more} more of yours ${more === 1 ? "has" : "have"} someone on ${more === 1 ? "it" : "them"}.` : ""}` };
  }
  // never "nothing needs you" over a list that shows nothing because it couldn't be worked out
  if (held.length) return { state: "quiet", action: null, line: `${held.length === 1 ? `Your list ${held[0].name}` : `${held.length} of your lists`} couldn't be worked out today. We see it on our side too.` };
  const ready = yours?.proposed ?? [];
  const asked = ready.find((p) => p.from === "gap");
  if (asked) return { state: "live", action: { kind: "room", room: "built", label: "Open Build" }, line: `${asked.name} is open and not on yet. Turn it on in Build.` };
  if (ready.length && !(yours?.lists ?? []).length) {
    return { state: "live", action: { kind: "room", room: "built", label: "Open Build" }, line: `${WORDS[ready.length] ?? ready.length} ${ready.length === 1 ? "list is" : "lists are"} ready from your own invoices. Turn on the ones you want in Build.` };
  }
  // never "nothing needs you" over a card of things that do
  if (needs?.total) return { state: "live", action: null, line: needs.total === 1 ? "One thing waits for your yes." : `${WORDS[needs.total] ?? needs.total} things wait for your yes.` };
  return { state: "quiet", line: "Nothing needs you right now.", action: UPLOAD("Send this week's file") };
}

/**
 * Words the owner must never meet (section 10): the engineering vocabulary and the machine's tone. "AI" left this list on
 * 2026-12-12: it names the owner's own assistant (Claude, ChatGPT, Gemini), which the app offers to connect if they use one, and
 * only that: Hubris is never called one (OWN_AI holds it).
 */
export const NEVER_SAY = /\b(?:module|modules|find|finds|run|runs|importer|error|errors|failed|failure|invalid|sync|data|dataset|null|undefined|NaN)\b/i;
/** The only ways "AI" is said on the owner's screens: their own one. */
export const OWN_AI = /\b(?:[Yy]our|YOUR|own|another|any) AI\b/g;

// ── Setup, on the call (section 10.1, task 7b) ───────────────────────────────────────────────────

const MONTH = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const monthOf = (iso) => `${MONTH[+iso.slice(5, 7) - 1]} ${iso.slice(0, 4)}`;
const count = (n, one, many = `${one}s`) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
/** The same, opening a sentence: a count under ten in words ("Two tools"), as a person writes it. */
const WORDS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine"];
const Count = (n, one, many = `${one}s`) => (n < 10 ? `${WORDS[n]} ${n === 1 ? one : many}` : count(n, one, many));
const andList = (xs) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);

/** "June 2025 to November 2026", or one month when the file covers one. */
export function spanOf(dates) {
  let first = null, last = null;
  for (const x of dates) { if (!x) continue; const d = String(x).slice(0, 10); if (first == null || d < first) first = d; if (last == null || d > last) last = d; }
  if (first == null) return "";
  const a = monthOf(first), b = monthOf(last);
  return a === b ? a : `${a} to ${b}`;
}

/** True while the owner has not pressed "Open Today": nothing sent yet, or the steps begun and not finished. */
export function inSetup(setup = {}, inputs = null) {
  if (setup.steps?.opened_at) return false;
  return !inputs || Boolean(setup.steps);
}

/**
 * The software an owner runs, one a line, by the name they call it. Hubris works alongside it; what
 * it costs is not asked, so an amount typed after a name is set aside: "Fishbowl, $329" is Fishbowl.
 */
export function readTools(text = "") {
  return String(text).split(/\r?\n|;/).map((l) => l.trim()).filter(Boolean).slice(0, 20).map((l) => {
    const m = l.match(/^(.*?)[\s,:\-–]*\$?\s*(\d[\d,]*(?:\.\d+)?)\s*(?:\/\s*mo(?:nth)?|a month|per month|monthly)?\s*$/i);
    const name = (m ? m[1] : l).replace(/[\s,:\-–]+$/, "").slice(0, 60);
    return { name: name || l.slice(0, 60) };
  });
}

/**
 * The setup screen: the welcome, and the three panels in order, each done, skipped or still to do,
 * with the one sentence that says what arrived. The panel in progress is the first one still to do.
 */
/** The supplier bills, said: how many lines, over what months, and what Hubris does with them. */
const billsSaidOf = (bills) => `${count(bills.length, "supplier bill line")}, ${spanOf(bills.map((b) => b.when))}. Hubris can catch a supplier's price rise or a rebate you're owed.`;

/**
 * What the supplier bills turned up, each read from the files (lib/defense.js), as what it is and the one that says it:
 * the supplier rebates that never came, the supplier price rises. A line each; none when the files hold none. Hubris
 * works alongside the software the owner pays for and offers to replace none of it (2026-12-21).
 */
function foundFrom({ rows, bills, setup, today = null }) {
  const asOf = lastDay(rows, today) || null;
  const out = [];
  if (bills.length) {
    const finds = defense({ rows, bills, setup, asOf, today }).finds;
    const rebates = finds.filter((x) => x.kind === "rebate"), rises = finds.filter((x) => x.kind === "price_creep");
    if (rebates.length) {
      const [d] = rebates, who = /bought from (.+?), past/.exec(d.detail ?? "")?.[1], amt = /about (\$[\d,]+), never came/.exec(d.detail ?? "")?.[1];
      const of = who && amt ? `${who}, about ${amt}` : d.detail;
      out.push({ k: rebates.length === 1 ? "A supplier rebate that never came" : `${rebates.length} supplier rebates that never came, the biggest`, words: `${of}.`.replace(/\.\.$/, "."), from: "From your supplier bills" });
    }
    if (rises.length) out.push({ k: rises.length === 1 ? "A supplier price rise" : `${rises.length} supplier price rises, the biggest`, words: rises[0].detail, from: "From your supplier bills" });
  }
  return out;
}

export function setupView({ setup = {}, inputs = null, business = "", now = new Date() }) {
  const steps = setup.steps ?? {};
  const rows = inputs?.rows ?? [], statement = inputs?.statement ?? [], bills = inputs?.bills ?? [];

  const salesSaid = rows.length
    ? `${count(rows.length, "invoice line")}, ${spanOf(rows.map((r) => r.when))}.`
    : null;

  const tools = setup.tools ?? [];
  const bankParts = [];
  if (statement.length) bankParts.push(`${count(statement.length, "statement line")}, ${spanOf(statement.map((r) => r.date))}.`);
  if (tools.length) bankParts.push(`The software you use: ${andList(tools.map((t) => t.name))}. Hubris works alongside ${tools.length === 1 ? "it" : "them"}.`);
  const bankDone = Boolean(statement.length || steps.bank_at);
  // a finished row's one line: what arrived, counted; the whole of it behind Change
  // with the bank, the supplier bills: one step, its one line counting what each file held
  const bankShort = [statement.length ? count(statement.length, "statement line") : null, bills.length ? count(bills.length, "bill line") : null,
    tools.length ? count(tools.length, "app") : null].filter(Boolean).join(" · ") || "Saved";

  const panels = [
    { key: "sales", tag: "Your sales", name: "Your sales", done: Boolean(rows.length), skipped: false, said: salesSaid,
      ask: "Send your invoice export: every line, with the date, the customer, the item, the quantity and the amount.",
      help: "From your accounting software: the sales report with every invoice line, or the invoice register, as Excel or CSV.",
      note: "An Excel or CSV file: choose it, or drop it here. Hubris reads it and never changes your books." },
    { key: "bank", tag: "Your bank and bills", name: "Your bank and bills", done: bankDone, skipped: !bankDone && Boolean(steps.bank_skipped_at),
      said: bankDone ? [...bankParts, ...(bills.length ? [billsSaidOf(bills)] : [])].join(" ") || "Saved." : null, short: bankDone ? bankShort : null,
      ask: "Send a bank statement and your supplier bills, and list the software you use.",
      why: "Your supplier bills, so Hubris can see when a supplier's price goes up or a rebate you're owed never came. It never moves money.",
      tools: tools.map((t) => t.name).join("\n"),
      go: "Add a statement, bills and software" },
  ];
  const current = panels.find((p) => !p.done && !p.skipped)?.key ?? null;
  for (const p of panels) p.here = p.key === current;
  const built = rows.length ? builtFrom(rows, setup, business, { today: inputs?.today }) : null;
  return {
    welcome: business ? `Welcome, ${business}${business.endsWith(".") ? "" : "."}` : "Welcome.",   // "Trinity Produce Co." ends its own sentence
    panels,
    current,
    canOpen: panels[0].done,
    // the outcome first: before the file, what it turns into
    headline: !built ? "Your business, read from your own invoices." : null,
    // the lead before the file; from the file on, each step of the path says its own (lib/onboarding_page.js HEAD)
    lead: !rows.length ? "Send your invoice export and Hubris builds the rest from it. It's the only file needed." : null,
    // what the invoices already hold, once they are in: the payoff straight under them
    built,
    // the supplier bills, when they were sent: a line of their own, never under the sales
    // the supplier bills sent before the bank step was done: a line of their own; after it, in the bank's
    billsSaid: bills.length && !bankDone ? billsSaidOf(bills) : null,
    billsShort: bills.length && !bankDone ? count(bills.length, "bill line") : null,
    // what the statement and the bills turned up, counted from them, under what Hubris built
    // the last file of each kind, so a wrong one can be taken back out (lib/last_file.js)
    sent: Object.fromEntries(["invoices", "bills", "statement"].map((k) => [k, lastFile(inputs, setup, k)]).filter(([, x]) => x).map(([kind, x]) => [kind, { kind, name: x.name, lines: x.lines }])),
    found: rows.length ? foundFrom({ rows, bills, statement, setup, today: inputs?.today }) : [],
    // before the file: the same card on the invented sample, so the owner sees what the file turns into
    sample: rows.length ? null : SAMPLE_BUILT,
    openNote: !panels[0].done ? "Then Hubris maps your business from it, and you say what to build first." : null,
  };
}

/**
 * What Hubris built from the invoices, counted: the customers, each with their own rhythm, the items they buy, the
 * accounts gone quiet (at least one order they were due to place has not come), the biggest of them by name with its
 * rhythm and its last order.
 */
export function builtFrom(rows, setup = {}, business = "", { today = null } = {}) {
  const tree = treeFrom({ rows, setup: { ...setup, business }, asOf: lastDay(rows, today) || null });
  // quiet is an order due and not placed: an account that still orders, only less, is slipping but has not gone quiet
  const days = (iso) => Date.parse(`${iso}T00:00:00Z`) / 86400000;
  const quiet = tree.accounts.filter((a) => a.state === "slipping" && days(tree.asOf) - days(a.last) >= 2 * a.gap).sort((a, b) => (b.yearCents ?? 0) - (a.yearCents ?? 0));
  return {
    lines: rows.length,
    customers: new Set(rows.map((r) => r.who)).size,
    items: new Set(rows.map((r) => r.code ?? r.what)).size,
    quiet: quiet.length,
    quietOne: quiet[0] ? { name: quiet[0].name, gap: quiet[0].gap, last: quiet[0].last } : null,
  };
}

/**
 * The same card on Henderson Supply, the invented distributor of the sample file (scripts/fixtures/henderson), shown
 * beside the first step before a file is in. lib/owner.test.mjs holds it to builtFrom over that file.
 */
export const SAMPLE_BUILT = Object.freeze({ business: "Henderson Supply", lines: 7195, customers: 40, items: 18, quiet: 1,
  quietOne: { name: "Acme Foods", gap: 9, last: "2026-11-12" } });

/** The seedling with a root for each finished step: the setup view's tree (setup itself has drawn no tree since 2026-12-09). */
export const setupTree = (setup = {}, inputs = null, business = "") => treeOfSteps(setupView({ setup, inputs, business }), setup, business);
function treeOfSteps(v, setup, business) {
  const tree = treeFrom({ setup: { ...setup, business }, rows: [] });
  const U = { sales: 0.06, bank: 0.5, rules: 0.94 };
  const LABEL = { sales: "Your sales", bank: "Your bank", rules: "Your rules" };
  tree.roots = v.panels.filter((p) => p.done).map((p) => ({ key: p.key, label: LABEL[p.key], money: false, u: U[p.key] }));
  return tree;
}
