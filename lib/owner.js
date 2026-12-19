/**
 * The owner app's view of one client (docs/history/SPEC.md section 10, task 7a): what Home shows, as a
 * pure function of that client's own files, calls and log. It reads no clock but the `now` handed in.
 *
 *   ownerView({ inputs, calls, record, log, owner, now, llm, discovery }) -> {
 *     business, person, greeting, state, line, action, tree, rooms, menu, calls, month, verdict, stock, own, yours, wiring
 *   }
 *
 * Three tabs (Hagen, 2026-12-12: "clutter-free. Not a ton of tabs, 3 max"): Today, Yours and the Record since
 * 2026-12-18, with Settings behind the person's initial (menu). person is the signed-in person's first name, or null.
 * calls is what Hubris plans (lib/owner_calls.js): Today answers the moves waiting for a yes and lists the ones that go
 * out unless stopped, an account still ordering but no longer buying an item it bought again and again first. month is
 * Today's one line for the month (lib/owner_month.js, the engine's month proof). verdict is the Record, its own tab
 * (lib/owner_verdict.js). yours is the Yours room (lib/owner_yours.js): the lists the owner keeps, the lists ready
 * for them to keep (built from what they told Hagen on the demo, `discovery`, and their own top items: no AI needed), and
 * their own AI's connection, if they use one. wiring is Settings: the files and the rules.
 * account, when one is named, is that account's page (lib/owner_account.js, task 7d), or null.
 *
 * state is "setup" until the owner opens Today (section 10.1, task 7b, redrawn 2026-12-09): the welcome,
 * the three steps and what Hubris built. After that it is one of section 9.5's: empty (nothing sent yet: a seedling), loading (a file arrived and
 * Hubris is reading it), broken (a connection stopped, or a file could not be read), stale (a file
 * is overdue), quiet (every account on rhythm this week) or live. Each comes with one plain sentence
 * in Hubris's voice (section 9.7) and one action.
 */
import { stockView } from "./owner_stock.js";
import { ownView } from "./own.js";
import { treeFrom } from "./tree_data.js";
import { DEFAULT_RULES, RULE_SENTENCES } from "./house_rules.js";
import { byRank, callsView } from "./owner_calls.js";
import { productSaid } from "./notes.js";
import { localNow, pageOrdersOf } from "./ordering.js";
import { monthOf as monthWindow, monthProof } from "./owner_month.js";
import { BUILT, builtSoFar } from "./own_proof.js";
import { yoursView } from "./owner_yours.js";
import { accountView } from "./owner_account.js";
import { verdictView } from "./owner_verdict.js";
import { wiringView } from "./owner_wiring.js";
import { catalog } from "./owner_ordering.js";
import { STALE_AFTER_DAYS } from "./stale.js";
import { defense, toolsOnStatement } from "./defense.js";

const DAY = 86400000;
const dayNo = (d) => Math.floor(Date.parse(`${String(d).slice(0, 10)}T00:00:00Z`) / DAY);
const usd = (cents) => `$${Math.round(cents / 100).toLocaleString("en-US")}`;
const SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const said = (iso) => `${SHORT[+iso.slice(5, 7) - 1]} ${+iso.slice(8, 10)}`;

/**
 * The tabs, in the top bar's order: three, each named by what the owner gets from it (Hagen, 2026-12-12: "I want it to
 * be clutter-free. Not a ton of tabs, 3 max."). Since 2026-12-18 the third is the Record (every move written down
 * before it goes out and measured after: what the business can trust), and Settings sits behind the person's initial,
 * in MENU, with whatever else the company menu holds as it is built. The keys are the code's and the hash routes'
 * (Stripe's card page comes back to /app#wiring); only the names reach a screen.
 */
export const ROOMS = [{ key: "home", name: "Today" }, { key: "yours", name: "Yours" }, { key: "record", name: "Record" }];
export const MENU = [{ key: "wiring", name: "Settings", says: "Your AI, your files, your rules and your plan" }];

/** How long each kind of file may go unsent before Home says so (lib/stale.js: the Forest reads it in a browser). */
export { STALE_AFTER_DAYS };
const KIND_WORDS = { invoices: "invoice export", bills: "supplier bills", statement: "bank statement" };
const READING = { invoices: "invoices", bills: "supplier bills", statement: "bank statement" };
const ROOT_OF = { invoices: "invoices", bills: "bills", statement: "bank" };

/** Morning, afternoon or evening where the owner is (Texas first, so Central time unless set). */
export function partOfDay(now, timeZone = "America/Chicago") {
  const h = Number(new Intl.DateTimeFormat("en-US", { hour: "numeric", hourCycle: "h23", timeZone }).format(now));
  return h < 12 ? "Morning" : h < 17 ? "Afternoon" : "Evening";
}

/** The money graded as landed in the last seven days, in cents: the sales and savings Hubris brought in this week. */
export function madeThisWeek(calls, now) {
  const since = now.getTime() - 7 * DAY;
  return calls.filter((c) => c.state === "landed" && Date.parse(c.updated_at) > since).reduce((s, c) => s + (c.credited_cents ?? 0), 0);
}

/** "Morning, Mike. $1,240 brought in or saved this week." (section 9.7; "made and kept" until 2026-12-13, when the promise became sales or savings). */
export function greeting({ name, now, calls = [], timeZone }) {
  const hello = `${partOfDay(now, timeZone)}${name ? `, ${name}` : ""}.`;
  const week = madeThisWeek(calls, now);
  return week > 0 ? `${hello} ${usd(week)} brought in or saved this week.` : hello;
}

/** The calls in the shape the tree draws them: sealed day, account, move, and how it was graded. */
export function treeCalls(calls) {
  // an account held back by the draw (lib/agent.js HOLD_BACK) had no move made on it, so its branch draws none
  return calls.filter((c) => c.evidence?.account && !["coming_up", "needs_yes", "stopped", "held_back"].includes(c.state)).map((c) => ({
    sealed: c.issued_at.slice(0, 10),
    account: c.evidence.account,
    move: c.action_text,
    outcome: c.state === "landed" || c.state === "missed" ? c.state : null,
    made_usd: (c.credited_cents ?? 0) / 100,
  }));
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
function readingNow({ received = {}, log = [] }) {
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
 * Home for one client. inputs is the store's (null when nothing has been sent); calls the client's
 * calls; log its recent log, oldest first; owner { name, business }.
 */
export function ownerView(args) {
  const v = homeView(args);
  if (v.state === "setup") return v;
  const { inputs = null, calls = [], record = null, owner = {}, now = new Date(), account = null, llm = null, discovery = null } = args;
  const setup = inputs?.setup ?? owner.setup ?? {};
  const timeZone = setup.time_zone ?? setup.timezone ?? "America/Chicago";
  // a note to a buyer signs with the owner's first name, as the sign-in knows it ("Hi, it's Dale, Henderson Supply.")
  const signed = { ...setup, owner: setup.owner ?? owner.name ?? setup.owner_first_name ?? undefined };
  const orders = pageOrdersOf(inputs?.rows);
  const files = wiringView({ tree: v.tree, inputs, setup, rules: rulesView(setup.house_rules ?? {}), now });
  // what the owner's kept lists showed is sealed as calls of kind BUILT (lib/agent.js step 7): they are on the Record and
  // in the month's line, and never among the moves, because nothing is sent
  const moves = calls.filter((c) => c.kind !== BUILT), startedAt = owner.started_at ?? null;
  const month = monthWindow(now, startedAt), dayOf = (ms) => new Date(ms).toISOString().slice(0, 10);
  const soFar = inputs && calls.some((c) => c.kind === BUILT) ? builtSoFar({ calls, inputs, from: dayOf(month.start), to: dayOf(month.end) }) : null;
  const out = { ...v, calls: callsView({ calls: moves, record, setup: signed, roots: v.tree.roots, now, orders }),
    // the Record, its own tab: every call sealed and graded
    verdict: verdictView({ calls, record, now, timeZone }),
    // Today's one line for the month: what has been counted so far, as the engine's month proof counts it
    month: monthProof({ calls, startedAt, now, built: soFar }),
    // Settings: the files and how old they are, and the house rules (no tool offered to take over, no ordering page)
    wiring: { ...files, roots: files.roots.filter((r) => !r.takeOver && r.key !== "ordering_page") } };
  // Today's stock card (docs/build/STOCK.md): what's low and the order to send, or the count that would say it
  out.stock = stockView({ inputs, business: v.business });
  // what the owner asked Hubris to keep an eye on, through their own assistant (lib/own.js): the ones due today, worked out now
  const asOf = (inputs?.rows ?? []).reduce((m, r) => (r.when > m ? r.when : m), "");
  out.own = asOf ? ownView(inputs?.own, inputs, asOf, { today: localNow(now, timeZone).date }) : null;
  // Yours: every list the owner keeps, the lists ready for them to keep (from the demo's answers and their own top items),
  // and their own AI's connection, if they use one
  out.yours = yoursView({ own: inputs?.own, inputs, asOf: asOf || null, llm, timeZone, discovery: discovery ?? setup.discovery ?? null, gaps: setup.gaps ?? null });
  // Today's sentence is the owner's own: what they keep, then what was built from their words, then what is ready to keep
  // (Hagen, 2026-12-19: "Only what owners name or keep"; lib/agent.js OWN_MOVES)
  if (setup.own_moves !== true && (v.state === "live" || v.state === "quiet")) Object.assign(out, todayLine(out));
  // before a card is on file no month can be charged: the line is drawn only once something is counted or being read
  if (out.month.k == null && !(out.month.cents || out.month.pending || out.month.reading)) out.month = null;
  // one account's page (task 7d), only when asked for: the tree zoomed in on its branch
  if (account) out.account = accountView({ name: account, inputs, calls, record, tree: v.tree, owner, now });
  return out;
}

function homeView({ inputs = null, calls = [], log = [], owner = {}, now = new Date() }) {
  const setup = inputs?.setup ?? owner.setup ?? {};
  const business = setup.business ?? owner.business ?? "";
  const name = owner.name ?? setup.owner_first_name ?? null;
  const base = { business, person: name, greeting: greeting({ name, now, calls, timeZone: setup.timezone }), rooms: ROOMS, menu: MENU };

  // a business that has not opened its tree yet is still being set up, on the call
  if (inSetup(setup, inputs)) return { ...base, state: "setup", setup: setupView({ setup, inputs, business, now }), tree: setupTree(setup, inputs, business) };

  if (!inputs) {
    const tree = treeFrom({ setup: { ...setup, business, connections: (setup.connections ?? []).filter((c) => c.kind !== "ordering_page") }, rows: [] });
    return { ...base, state: "empty", line: "Drop your first file and Hubris starts growing your tree.", action: UPLOAD("Drop your first file"), tree };
  }

  const health = fileHealth({ received: inputs.received, log, now });
  const tree = treeFrom({
    rows: inputs.rows, bills: inputs.bills, statement: inputs.statement,
    // no ordering page root since the three rooms of 2026-12-12: the app offers no ordering (an order placed on a page
    // set up before still grows its account's branch)
    setup: { ...setup, business, connections: (setup.connections ?? []).filter((c) => c.kind !== "ordering_page") },
    calls: treeCalls(calls), files: inputs.files, asOf: inputs.rows.length ? null : now.toISOString().slice(0, 10),
  });
  // a direct connection that stops (QuickBooks and the like) joins this with The Wiring (task 7f),
  // where its "Fix this" leads; today every source is a file, and a file is fixed by sending it again
  for (const r of tree.roots) {
    const kind = Object.keys(ROOT_OF).find((k) => ROOT_OF[k] === r.key);
    r.health = kind ? health[kind]?.health ?? "live" : "live";
  }

  // a file arrived and the agent has not finished with it
  const reading = readingNow({ received: inputs.received, log });
  if (reading) {
    const n = (reading === "invoices" ? inputs.rows : inputs[reading])?.length ?? 0;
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
  // the week: an account late or lost, or a move waiting for a yes, is news; otherwise it is quiet
  const late = tree.accounts.filter((a) => a.state === "slipping").sort((a, b) => b.yearCents - a.yearCents);
  const waiting = calls.filter((c) => c.state === "needs_yes");
  // what the owner can't see from their chair leads (2026-12-13): an account still ordering but no longer buying an item
  // it bought again and again, the one Today lists first (lib/owner_calls.js byRank); its move is right under the line
  const stopped = calls.filter((c) => c.kind === "item_stopped" && c.find?.who && c.find?.product && (c.state === "coming_up" || (c.state === "needs_yes" && !c.approved_at))).sort(byRank)[0];
  if (stopped) {
    const more = waiting.filter((c) => c !== stopped).length;
    return { ...base, tree, state: "live", action: null,
      line: `${stopped.find.who} still orders from you, but stopped buying ${productSaid(stopped.find.product)}.${more ? ` ${more} more move${more === 1 ? " waits" : "s wait"} for your yes.` : ""}` };
  }
  if (!late.length && !waiting.length) {
    return { ...base, tree, state: "quiet", line: "All accounts on rhythm this week.", action: UPLOAD("Send this week's file") };
  }
  const first = late[0];
  // an account can be slipping without being late: its orders shrank (lib/rules.js SLIPPING_LESS). Then no days are
  // said, and never a part of a day or a day below zero (the proving ground's finding, 2026-12-19: "-10.5 days late")
  const lateBy = first ? Math.round(dayNo(tree.asOf) - dayNo(first.last) - first.gap) : 0;
  const line = first
    ? `${first.name} ${lateBy >= 1 ? `is ${lateBy} day${lateBy === 1 ? "" : "s"} late on its usual order` : "is ordering less than it used to"}.${waiting.length ? ` ${waiting.length} move${waiting.length === 1 ? " waits" : "s wait"} for your yes.` : ""}`
    : `${waiting.length} move${waiting.length === 1 ? " waits" : "s wait"} for your yes.`;
  // the action is the sentence's: the moves waiting for a yes are answered on Home right under it (lib/owner_page.js
  // waitingMoves), so they need no button; a late account alone opens its page. The week's file is in The Wiring.
  const action = waiting.length ? null : { kind: "account", account: first.name, label: `Open ${first.name}` };
  return { ...base, tree, state: "live", line, action };
}

/**
 * Today's sentence and its one action, from the owner's own lists alone: a list they keep that has someone on it today
 * (its card is right under the sentence, so no button), else a list built from what they said, else the lists ready
 * from their own invoices (both kept in Yours), else nothing needs them. An account late on its usual order is no longer
 * the sentence: Hubris names only what the owner named or keeps.
 */
export function todayLine({ own = null, yours = null } = {}) {
  const due = (own?.due ?? []).filter((w) => w.total > 0);
  if (due.length) {
    const [first] = due;
    const more = due.length - 1;
    return { state: "live", action: null, line: `Your list ${first.name} has ${first.total} today.${more ? ` ${more} more of yours ${more === 1 ? "has" : "have"} someone on ${more === 1 ? "it" : "them"}.` : ""}` };
  }
  const ready = yours?.proposed ?? [];
  const asked = ready.find((p) => p.from === "gap" || p.from === "discovery");
  if (asked) return { state: "live", action: { kind: "room", room: "yours", label: "Open Yours" }, line: `A list is ready from what you said: ${asked.name}. Keep it in Yours.` };
  if (ready.length && !(yours?.lists ?? []).length) {
    return { state: "live", action: { kind: "room", room: "yours", label: "Open Yours" }, line: `${WORDS[ready.length] ?? ready.length} ${ready.length === 1 ? "list is" : "lists are"} ready from your own invoices. Keep the ones you want in Yours.` };
  }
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
  const ds = dates.filter(Boolean).map((d) => String(d).slice(0, 10)).sort();
  if (!ds.length) return "";
  const a = monthOf(ds[0]), b = monthOf(ds.at(-1));
  return a === b ? a : `${a} to ${b}`;
}

/** True while the owner has not pressed "Open Today": nothing sent yet, or the steps begun and not finished. */
export function inSetup(setup = {}, inputs = null) {
  if (setup.steps?.opened_at) return false;
  return !inputs || Boolean(setup.steps);
}

/** The four house rules as the owner reads them, each with the number they can change. */
export function rulesView(rules = {}) {
  return Object.keys(DEFAULT_RULES).map((key) => {
    const n = Number.isInteger(rules?.[key]) ? rules[key] : DEFAULT_RULES[key];
    return { key, n, sentence: RULE_SENTENCES[key](n) };
  });
}

/** The highest each house rule may be set to: past these a rule stops protecting anyone. */
export const RULE_LIMITS = { max_raise_without_asking_pct: 25, top_accounts_heads_up: 50, win_back_discount_cap_pct: 30, max_messages_per_buyer_per_week: 7 };

/** The rules an owner sent, checked: whole numbers from 0 to each limit. Returns { rules } or { say }. */
export function readRules(sent = {}) {
  const rules = {};
  for (const key of Object.keys(DEFAULT_RULES)) {
    const v = sent?.[key] ?? DEFAULT_RULES[key];
    const n = typeof v === "string" && v.trim() !== "" ? Number(v) : v;
    if (!Number.isInteger(n) || n < 0 || n > RULE_LIMITS[key]) return { say: `Each house rule takes a whole number from 0 to ${RULE_LIMITS[key]}.` };
    rules[key] = n;
  }
  return { rules };
}

/**
 * The tools an owner pays for, one a line, each with what it costs a month: "QuickBooks 90" or
 * "Fishbowl, $329". A line with no amount keeps its name and no amount.
 */
export function readTools(text = "") {
  return String(text).split(/\r?\n|;/).map((l) => l.trim()).filter(Boolean).slice(0, 20).map((l) => {
    const m = l.match(/^(.*?)[\s,:\-–]*\$?\s*(\d[\d,]*(?:\.\d+)?)\s*(?:\/\s*mo(?:nth)?|a month|per month|monthly)?\s*$/i);
    const name = (m ? m[1] : l).replace(/[\s,:\-–]+$/, "").slice(0, 60);
    return m && name ? { name, monthly_usd: Math.round(Number(m[2].replace(/,/g, ""))) } : { name: l.slice(0, 60) };
  });
}

/** Order entry as the owner gave it: minutes an order (five unless they say) and the hourly cost. */
export function readOrderEntry({ minutes_per_order, hourly_usd } = {}) {
  const min = minutes_per_order == null || minutes_per_order === "" ? 5 : Number(minutes_per_order);
  const hour = hourly_usd == null || hourly_usd === "" ? null : Number(hourly_usd);
  if (!Number.isFinite(min) || min <= 0 || min > 120) return { say: "Minutes an order takes a number from 1 to 120." };
  if (hour != null && (!Number.isFinite(hour) || hour <= 0 || hour > 500)) return { say: "The hourly cost takes a dollar figure from 1 to 500." };
  return { order_entry: { minutes_per_order: Math.round(min * 10) / 10, ...(hour != null ? { hourly_usd: Math.round(hour * 100) / 100 } : {}) } };
}

/**
 * The setup screen: the welcome, and the three panels in order, each done, skipped or still to do,
 * with the one sentence that says what arrived. The panel in progress is the first one still to do.
 */
/** The supplier bills, said: how many lines, over what months, and what Hubris does with them. */
const billsSaidOf = (bills) => `${count(bills.length, "supplier bill line")}, ${spanOf(bills.map((b) => b.when))}. Hubris can catch a supplier's price rise or a rebate you're owed.`;

/**
 * What the bank statement and the supplier bills turned up, each read from the files (lib/defense.js), as what it is
 * and the one that says it: the software
 * still charging on the statement, the supplier rebates that never came, the supplier price rises. A line each, as
 * the payoff counts them; none when the files hold none.
 */
function foundFrom({ rows, bills, statement, setup }) {
  const asOf = rows.reduce((m, r) => (r.when > m ? r.when : m), "") || null;
  const out = [];
  if (statement.length && (setup.tools ?? []).length) {
    const t = toolsOnStatement(statement, setup.tools, asOf).finds;
    const each = t.map((x) => `${x.who}, ${/(\$[\d,]+) a month/.exec(x.detail ?? "")?.[1] ?? "charging"} a month`.replace(/charging a month$/, "still charging"));
    if (t.length) out.push({ k: t.length === 1 ? "Software Hubris could replace" : `${t.length} subscriptions Hubris could replace`, words: `${andList(each)}.`, from: "From your bank statement" });
  }
  if (bills.length) {
    const finds = defense({ rows, bills, setup, asOf }).finds;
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
  const oe = setup.order_entry ?? null;
  const bankParts = [];
  if (statement.length) bankParts.push(`${count(statement.length, "statement line")}, ${spanOf(statement.map((r) => r.date))}.`);
  if (tools.length) bankParts.push(`${Count(tools.length, "subscription")} you pay for: ${andList(tools.map((t) => t.name))}. Hubris shows you which ${tools.length === 1 ? "it is" : "of them"} it can take over.`);
  // the minutes and the hourly cost stay behind Change, unless they are all that was sent
  if (oe?.hourly_usd && !bankParts.length) bankParts.push(`Hubris counts the time it saves at ${oe.minutes_per_order} minutes an order and $${oe.hourly_usd} an hour.`);
  const bankDone = Boolean(statement.length || steps.bank_at);
  // a finished row's one line: what arrived, counted; the whole of it behind Change
  // with the bank, the supplier bills: one step, its one line counting what each file held
  const bankShort = [statement.length ? count(statement.length, "statement line") : null, bills.length ? count(bills.length, "bill line") : null,
    tools.length ? count(tools.length, "subscription") : null].filter(Boolean).join(" · ") || "Saved";

  const rules = rulesView(setup.house_rules);
  const rulesDone = Boolean(steps.rules_at);

  const panels = [
    { key: "sales", tag: "YOUR SALES", name: "Your sales", done: Boolean(rows.length), skipped: false, said: salesSaid,
      ask: "Send your invoice export: every line, with the date, the customer, the item, the quantity and the amount.",
      help: "In QuickBooks: the Sales by Customer Detail report, saved as CSV. Elsewhere: the invoice register, as CSV.",
      note: "A CSV file: choose it, or drop it here. Hubris reads it and never changes your books." },
    { key: "bank", tag: "YOUR BANK AND BILLS", name: "Your bank and bills", done: bankDone, skipped: !bankDone && Boolean(steps.bank_skipped_at),
      said: bankDone ? [...bankParts, ...(bills.length ? [billsSaidOf(bills)] : [])].join(" ") || "Saved." : null, short: bankDone ? bankShort : null,
      ask: "Send a bank statement and your supplier bills, list the software you pay for each month, and say what taking an order costs you.",
      why: "A statement and your supplier bills, so Hubris can count the hours it saves, the software it can replace and a supplier's price rise. It never moves money.",
      tools: tools.map((t) => (t.monthly_usd ? `${t.name} ${t.monthly_usd}` : t.name)).join("\n"),
      order_entry: { minutes_per_order: oe?.minutes_per_order ?? 5, hourly_usd: oe?.hourly_usd ?? "" }, go: "Add a statement, bills and software" },
    { key: "rules", tag: "YOUR RULES", name: "Your rules", done: rulesDone, skipped: !rulesDone && Boolean(steps.rules_skipped_at),
      said: rulesDone ? `${Count(rules.length, "house rule")}, set. Hubris asks you before it goes past any of them.` : null,
      short: rulesDone ? `${Count(rules.length, "rule")} set` : null,
      ask: "Hubris works inside these. Change any number, then press Looks good.", rules,
      why: "Four limits Hubris already keeps. Change them if you like.", go: `Review the ${rules.length} rules` },
  ];
  const current = panels.find((p) => !p.done && !p.skipped)?.key ?? null;
  for (const p of panels) p.here = p.key === current;
  const built = rows.length ? builtFrom(rows, setup, business) : null;
  return {
    welcome: business ? `Welcome, ${business}${business.endsWith(".") ? "" : "."}` : "Welcome.",   // "Trinity Produce Co." ends its own sentence
    panels,
    current,
    canOpen: panels[0].done,
    // the outcome first: before the file what it turns into, after it what Hubris has read (no ordering page since
    // 2026-12-12: Hagen, "That's not what they're paying for")
    headline: !built ? "Your business, read from your own invoices."
      : `Hubris has read every order from ${built.customers === 1 ? "your customer" : `your ${count(built.customers, "customer")}`}.`,
    lead: !rows.length ? "Send your invoice export and Hubris builds the rest from it. It's the only file needed."
      // everything in, and still the one step left named, so nobody stops short of it
      : bankDone && rulesDone ? `Hubris has ${andList(["your sales", "your bank", ...(bills.length ? ["your supplier bills"] : []), "your rules"])}. One step left: open Today.`
      : "Your invoices are in. Here is what Hubris built from them.",
    // what the invoices already hold, once they are in: the payoff straight under them
    built,
    // the supplier bills, when they were sent: a line of their own, never under the sales
    // the supplier bills sent before the bank step was done: a line of their own; after it, in the bank's
    billsSaid: bills.length && !bankDone ? billsSaidOf(bills) : null,
    billsShort: bills.length && !bankDone ? count(bills.length, "bill line") : null,
    // what the statement and the bills turned up, counted from them, under what Hubris built
    found: rows.length ? foundFrom({ rows, bills, statement, setup }) : [],
    // before the file: the same card on the invented sample, so the owner sees what the file turns into
    sample: rows.length ? null : SAMPLE_BUILT,
    openNote: !panels[0].done ? "Then you see what Hubris built, and open Today." : null,
  };
}

/**
 * What Hubris built from the invoices, counted: the customers, each with their own rhythm, the items they buy, the
 * accounts gone quiet, the biggest of them by name with its rhythm and its last order.
 */
export function builtFrom(rows, setup = {}, business = "") {
  const tree = treeFrom({ rows, setup: { ...setup, business } });
  const quiet = tree.accounts.filter((a) => a.state === "slipping").sort((a, b) => (b.yearCents ?? 0) - (a.yearCents ?? 0));
  return {
    lines: rows.length,
    customers: new Set(rows.map((r) => r.who)).size,
    items: catalog(rows).products.length,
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
export function setupTree(setup = {}, inputs = null, business = "") {
  const v = setupView({ setup, inputs, business });
  const tree = treeFrom({ setup: { ...setup, business }, rows: [] });
  const U = { sales: 0.06, bank: 0.5, rules: 0.94 };
  const LABEL = { sales: "YOUR SALES", bank: "YOUR BANK", rules: "YOUR RULES" };
  tree.roots = v.panels.filter((p) => p.done).map((p) => ({ key: p.key, label: LABEL[p.key], money: false, u: U[p.key] }));
  tree.grey = [];
  return tree;
}
