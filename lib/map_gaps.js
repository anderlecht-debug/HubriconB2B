/**
 * Gaps on the map: where the owner's own business is losing something, what to do about each, and the software that
 * keeps it from happening again (docs/build/GAPS.md).
 *
 * Hagen, 2026-12-22: their files go down the pipe into the map, the map "points towards gaps in their business and then
 * we solve it"; "more than insight, they want results"; and "if it doesn't build something that is even remotely useful
 * to them, then what are they paying for?" So a gap here is never only something to read:
 *   - it stands on one thing on the map and names the other things it touches, each with its page;
 *   - it says what to do today, by when, and what is at stake, worked out from the lines it cites;
 *   - it carries a list Hubris can build, and that list is offered only when, worked out on these same files, it shows
 *     the very thing the gap is about (`proven`). One that misses it, shows nothing, or names half the business is never
 *     offered: the gap still stands, with what to do and no button.
 *
 *   gapsOf({ inputs, ont, asOf, kept, right })
 *     -> [{ id, kind, icon, on: { thing, key, title, href }, title, says, act, before, worth, stake, unit, touches,
 *           pic: [[name, said, size], ...] | null, build: { key, name, said, when, own, total } | null, built: name | null, answer: { key, yes } | null }]
 *        the most money first (a yearly figure counts a quarter), at most EACH of a kind and one call for any one customer
 *   proven(raw, about, inputs, asOf)   -> { own, total } when the list can be kept and shows it, else null
 *   handleGap(inputs, key)             -> the owner's "I've handled this", kept in setup.handled, or all of them back. A
 *        gap handled stays away for REST days, and comes back sooner when what it touches changes: a new late invoice, a
 *        new item. The rest are drawn without it, so the next one in line takes its place
 *   buildsOf(gaps)                     -> what Keep takes (lib/owner_route.js proposalsOf): one a list, however many gaps ask for it
 *
 * Every list is made of the shared parts (lib/tool.js) and drawn by the app's own screens, so what is built always looks
 * like the rest of Hubricon. Pure: no clock, no storage, no network.
 */
import { flowOf } from "./flow.js";
import { oddRows } from "./odd.js";
import { fold, ontologyOf } from "./ontology.js";
import { productSaid } from "./notes.js";
import { MAX_OWN, ownResult, ownSaid, readOwn, sameList } from "./own.js";
import { businessHref } from "./owner_business.js";
import { joinedRows } from "./resolve.js";
import { TooMuch, runTool } from "./tool.js";
import { recipe } from "./tool_recipes.js";

/** At most this many of one kind, and in all. A list that names more than CROWD of a kind points at nothing. */
export const REST = 28;
export const EACH = 3, MOST = 12, CROWD = 0.5;
const CALL = new Set(["unpaid", "quiet", "dropped"]);

const DAY = 86400000;
const plus = (iso, n) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const day = (iso) => `${MONTH[+iso.slice(5, 7) - 1]} ${+iso.slice(8, 10)}`;
const usd = (n) => `$${Math.round(n).toLocaleString("en-US")}`;
const each = (n) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const many = (n, one, more = `${one}s`) => `${Math.round(n).toLocaleString("en-US")} ${Math.round(n) === 1 ? one : more}`;
/** A supplier's name as people write it: bills print them in capitals. */
const named = (s) => (/[a-z]/.test(s) ? s : String(s).toLowerCase().replace(/(^|[\s&/-])([a-z])/g, (_, a, b) => a + b.toUpperCase()));


/** Every thing a tool's table shows, each with its own figures: { key, title, ...the properties shown }. */
function setOf(tool, ont) {
  try {
    const t = runTool(tool, ont, {}).blocks.find((b) => b.block === "table");
    return (t?.rows ?? []);
  } catch (err) { if (err instanceof TooMuch) return []; throw err; }
}

/**
 * A list tried on the owner's own files before it is offered: it can be kept, it shows what the gap is about, and it
 * names few enough to act on. about: { who } the row's name, or any of several.
 */
export function proven(raw, about, inputs, asOf) {
  const { own } = readOwn(raw, { rows: inputs.rows });
  if (!own) return null;
  const shown = ownResult(own, inputs, asOf, { max: 1000 }), names = shown.rows.map((r) => fold(r.who)), want = [about].flat().map(fold);
  if (!shown.total || !want.some((w) => names.some((n) => n === w || n.includes(w)))) return null;
  return { own, total: shown.total };
}

const cells = (row) => row.values;
const top = (xs, n = EACH) => xs.slice(0, n);
const touch = (thing, title, key) => ({ thing, title, href: businessHref({ thing, key }) });
/** When a customer's next order is due: its last one and its own usual days between, never a day already gone. */
function nextOrder(c, asOf) {
  if (!c?.last_order || c.usual_gap_days == null) return null;
  const d = plus(c.last_order, c.usual_gap_days);
  return d > asOf ? d : null;
}

/**
 * Each kind of gap: where on the map it is read, and the list that keeps it closed. `find` gives what is there today;
 * `list` is the raw list, tried in proven() on the same files.
 */
const KINDS = {
  unpaid: { icon: "payment", list: () => ({ name: "Who owes you past due", asked: "Who stopped paying, and how much is out?", recipe: "late_invoices", inputs: { by: "customer", days: "Monday" }, every: 1 }),
    find: ({ ont, asOf }) => (flowOf(ont).find((s) => s.step === "paid")?.stuck ?? []).filter((s) => s.known && s.worth).map((s) => {
      const c = ont.get("customer", s.who), next = nextOrder(c, asOf), open = c?.open_usd ?? s.worth;
      return { on: { thing: "customer", key: s.who, title: s.name }, title: `${s.name} is behind on paying you`, pic: s.usual ? [["Usually pays in", many(s.usual, "day"), s.usual], ["Waiting now", many(s.days, "day"), s.days]] : null,
        says: `${many(s.count, "invoice")} past when they usually pay. ${s.usual ? `They usually take ${many(s.usual, "day")}; the oldest has waited ${s.days}.` : `The oldest has waited ${many(s.days, "day")}.`}`,
        act: "Call them before anything else ships", before: next ? `Next order due about ${day(next)}` : null, worth: open, stake: "unpaid so far",
        touches: s.things.slice(0, 5).map((t) => touch("order", `Invoice ${t.no}`, t.key)) };
    }) },
  quiet: { icon: "customer", list: () => ({ name: "Hasn't ordered lately", asked: "Who has gone quiet and is still worth a call?", recipe: "gone_quiet", inputs: { days: 7 }, every: "day" }),
    find: ({ ont }) => setOf(recipe("gone_quiet", { days: 7 }).tool, ont).map((r) => {
      const c = ont.get("customer", r.key), [who, last, past, year] = cells(r);
      return { on: { thing: "customer", key: r.key, title: who }, title: `${who} has gone quiet`, pic: [["Usually every", many(c.usual_gap_days, "day"), c.usual_gap_days], ["This time", many(c.days_since_order, "day"), c.days_since_order]], says: `Last order ${day(last)}. They order about every ${many(c.usual_gap_days, "day")}, so they are ${many(past, "day")} past it.`,
        act: "Call and ask what changed", before: null, worth: year, stake: "bought in the last year", yearly: true, touches: ont.linked(c, "places").slice(-3).reverse().map((o) => touch("order", `Order ${o.order}`, o._key)) };
    }) },
  dropped: { icon: "item", list: () => ({ name: "Dropped an item", asked: "Who still orders from us but stopped buying something they used to?", reading: "dropped", every: 1 }),
    find: ({ ont, inputs, asOf, list }) => { const lines = joinedRows(inputs).rows, { own } = readOwn(list, { rows: inputs.rows }), id = (l) => l.code ?? l.what;
      // read once for all of them: a big business has a hundred thousand lines
      const of = Map.groupBy(lines, (l) => l.who), at = new Map(lines.map((l) => [l.line, l])), names = new Map(lines.map((l) => [l.what, id(l)])), alike = new Map();
      for (const [what, k] of names) { const s = productSaid(what); alike.set(s, (alike.get(s) ?? new Set()).add(k)); }
      return (own ? ownResult(own, inputs, asOf, { max: 1000 }).rows : []).map((r) => {
      // which item it is comes from the very lines the row cites: two of a maker's products can share their first words
      const m = /about every (\d+) days?, about \$([\d,]+) a year/.exec(r.says), c = m && ont.get("customer", fold(r.who)), one = (r.lines ?? []).map((n) => at.get(n)).find((l) => l && fold(l.who) === fold(r.who));
      if (!m || !c || !one) return null;
      const last = of.get(one.who).reduce((d, l) => (id(l) === id(one) && l.cents > 0 && l.when > d ? l.when : d), ""), since = Math.round((Date.parse(asOf) - Date.parse(last)) / DAY);
      if (!(since > +m[1])) return null;
      const short = productSaid(one.what), item = alike.get(short).size > 1 ? one.what.charAt(0).toLowerCase() + one.what.slice(1) : short;
      return { on: { thing: "customer", key: c._key, title: r.who }, title: `${r.who} stopped buying ${item} from you`, pic: [["Usually every", many(+m[1], "day"), +m[1]], ["This time", many(since, "day"), since]],
        says: `None since ${day(last)}, and they used to buy it about every ${many(+m[1], "day")}. They still order other things from you.`,
        act: "Ask who they buy it from now", before: null, worth: +m[2].replace(/,/g, ""), stake: "a year of that item", yearly: true, touches: [touch("item", one.what, fold(one.code ?? one.what))] };
    }).filter(Boolean); } },
  cost_up: { icon: "price", list: () => ({ name: "Cost went up, price didn't", asked: "Which costs went up that our prices never caught up with?", recipe: "cost_up_price_not", inputs: {}, every: 1 }),
    find: ({ ont }) => [...Map.groupBy(setOf(recipe("cost_up_price_not", {}).tool, ont), (r) => cells(r)[1])].filter(([s]) => s).map(([s, rows]) => {
      const worth = rows.reduce((t, r) => t + cells(r)[5], 0), [a] = rows, [, , then, now, price] = cells(a);
      const buyers = new Set(rows.flatMap((r) => ont.linked(ont.get("item", r.key), "line_item").filter((l) => l.account).map((l) => fold(l.account))));
      return { on: { thing: "supplier", key: fold(s), title: named(s) }, names: rows.map((r) => r.title), title: `${named(s)} went up, and your prices didn't`, pic: [["You paid", each(then), then], ["You pay now", each(now), now], ["You sell it at", each(price), price]],
        says: `${many(rows.length, "item")}. ${cells(a)[0].split(",")[0]} cost you ${each(then)} and now cost ${each(now)}. You sell at ${each(price)}.`,
        act: rows.length === 1 ? "Set a new price on it" : `Set new prices on these ${rows.length}`, before: buyers.size ? `${many(buyers.size, "customer")} buy ${rows.length === 1 ? "it" : "them"}` : null, worth, stake: "a year, if prices stay put", yearly: true,
        touches: rows.slice(0, 5).map((r) => touch("item", cells(r)[0], r.key)) };
    }) },
  not_arrived: { icon: "purchase_order", list: () => ({ name: "Ordered and never came", asked: "Which orders to suppliers never showed up?", recipe: "never_arrived", inputs: { days: 7 }, every: "day" }),
    find: ({ ont }) => [...Map.groupBy(setOf(recipe("never_arrived", { days: 7 }).tool, ont), (r) => `${cells(r)[0]}|${cells(r)[1]}`)].map(([, rows]) => {
      const [po, s, , , ordered, usual, over] = cells(rows[0]), lines = rows.map((r) => ont.get("purchase_order", r.key)).filter(Boolean);
      const worth = lines.reduce((t, l) => t + (l.qty ?? 0) * (ont.get("item", fold(l.code ?? l.item))?.last_cost_usd ?? 0), 0);
      const again = lines.filter((l) => ont.things("supplier_bill").some((b) => fold(b.code ?? b.item) === fold(l.code ?? l.item) && b.date > plus(ordered, (usual ?? 7) + 7))).length;
      return { on: { thing: "supplier", key: fold(s), title: named(s) }, names: rows.map((r) => (po ? `${po} · ${named(s)}` : r.title)), title: `${po ?? "An order"} from ${named(s)} never came`, pic: usual ? [["Usually takes", many(usual, "day"), usual], ["This one", many(usual + over, "day"), usual + over]] : null,
        says: `Ordered ${day(ordered)}. They usually take ${many(usual, "day")}, so it is ${many(over, "day")} over.${again ? ` You've been billed for ${again === lines.length && again > 1 ? "every item" : `${again} of its ${many(lines.length, "item")}`} on it again since.` : ""}`,
        act: again ? "Ask if it's still coming, or cancel it" : "Ask when it's coming", before: null, worth, stake: "still on order", touches: lines.slice(0, 5).map((l) => touch("item", l.item, fold(l.code ?? l.item))) };
    }) },
  billed_twice: { icon: "supplier_bill", odd: /^Billed twice/, list: () => ({ name: "Billed twice", asked: "Did a supplier bill us twice for the same thing?", recipe: "billed_twice", inputs: {}, every: "day" }),
    find: ({ odd }) => odd.filter((x) => KINDS.billed_twice.odd.test(x.label)).map((x) => ({ on: { thing: "supplier", key: fold(x.title), title: named(x.title) }, title: `${named(x.title)} may have billed you twice`, says: x.says.replace(/ If it is one.*$/, ""),
      act: "Check it before you pay it", before: null, worth: x.worth, stake: "paid twice if it's one delivery", touches: [], answer: { key: x.key, yes: x.yes } })) },
  far_off: { icon: "order", list: () => ({ name: "Charged far from their usual price", asked: "Did a wrong price go out on an invoice?", recipe: "price_slips", inputs: {}, every: "day" }),
    find: ({ odd, ont }) => odd.filter((x) => /^(Price|Quantity|Amount)/.test(x.label)).map((x) => {
      const c = ont.things("customer").find((k) => fold(x.title).endsWith(`, ${fold(k.account)}`)), what = c ? x.title.slice(0, -(c.account.length + 2)) : x.title;
      return { on: c ? { thing: "customer", key: c._key, title: c.account } : { thing: "order", key: "", title: x.title }, title: `${x.label === "Price" ? "A price" : x.label === "Quantity" ? "A quantity" : "An amount"} looks wrong${c ? ` for ${c.account}` : ""}`, says: `${what}, ${x.when}. ${x.says}`,
        act: "Check it with whoever typed it in", before: null, worth: x.worth, stake: "off on one invoice", touches: [], answer: { key: x.key, yes: x.yes } };
    }) },
};

const idOf = (kind, g) => [kind, g.on.key, g.answer?.key ?? g.touches.map((t) => t.title).sort().join(", ")].join("|").slice(0, 400);
const daysTo = (at, asOf) => Math.round((Date.parse(asOf) - Date.parse(at)) / DAY);
/** What the owner said they handled and the files have not yet had time to show, newest files first. */
export const restingOf = (setup, asOf) => (Array.isArray(setup?.handled) ? setup.handled : []).filter((h) => typeof h?.id === "string" && daysTo(h.at, asOf) < REST);

const ASKS = "gap|";
export const isGapKey = (key) => key.startsWith(ASKS);
export const HANDLED = (id) => ASKS + id;
export function handleGap(inputs, asked) {
  const id = String(asked).slice(ASKS.length), setup = inputs?.setup ?? {}, ont = ontologyOf(inputs), resting = restingOf(setup, ont.asOf);
  if (id === "again") return !resting.length ? { say: "There is nothing to show again." } : { setup: { ...setup, handled: [] }, log: { what: "gaps_again", detail: { gaps: resting.length } }, said: resting.length === 1 ? "It is back on Today." : `${resting.length} are back on Today.` };
  const g = gapsOf({ inputs, ont, kept: inputs.own ?? [], right: setup.right }).find((x) => x.id === id);
  if (!g) return { say: "That one isn't on Today any more." };
  // what they decided goes in the log with what was at stake, so what a call or a new price came to can be read later
  return { setup: { ...setup, handled: [...resting.filter((h) => h.id !== id), { id, at: ont.asOf }] }, log: { what: "gap_handled", detail: { kind: g.kind, on: g.on.title, act: g.act, worth: Math.round(g.worth) } }, said: `Put away. It comes back in ${REST / 7} weeks if nothing has changed, or sooner if something new happens.` };
}

export function gapsOf({ inputs = null, ont = null, asOf = null, kept = [], right = [] } = {}) {
  if (!inputs?.rows?.length) return [];
  ont ??= ontologyOf(inputs); asOf ??= ont.asOf;
  const had = Array.isArray(kept) ? kept : [], room = had.length < MAX_OWN, odd = oddRows(ont, {}, { href: businessHref, right }), all = [];
  const customers = ont.things("customer").length;
  const rest = new Set(restingOf(inputs.setup, asOf).map((h) => h.id)), called = new Map([...rest].map((id) => id.split("|")).filter(([k]) => CALL.has(k)).map(([k, who]) => [who, k]));
  for (const [kind, k] of Object.entries(KINDS)) {
    const list = k.list(), found = k.find({ ont, inputs, asOf, odd, list }).filter((g) => g.worth > 0).sort((a, b) => b.worth - a.worth);
    // a kind that names half the customers is how this business runs, not a gap in it
    if (found.filter((g) => g.on.thing === "customer").length > CROWD * customers) continue;
    const { own } = readOwn(list, { rows: inputs.rows }), same = own && had.find((o) => { try { return sameList(o, own) || fold(o.name) === fold(own.name); } catch { return false; } });
    // one handled is left out, and so is another reason to call a customer they just called
    const open = found.map((g) => ({ ...g, id: idOf(kind, g) })).filter((g) => !rest.has(g.id) && !(CALL.has(kind) && called.has(g.on.key) && called.get(g.on.key) !== kind));
    for (const { names, ...g } of top(open)) {
      const ok = proven(list, names ?? [g.on.title], inputs, asOf);
      all.push({ kind, icon: k.icon, answer: null, pic: null, ...g, on: { ...g.on, href: g.on.key ? businessHref({ thing: g.on.thing, key: g.on.key }) : "#business" },
        built: ok && same ? same.name : null, build: ok && !same && room ? { key: `m:${kind}`, name: ok.own.name, said: ownSaid(ok.own), own: ok.own, total: ok.total } : null });
    }
  }
  // money out today is set beside a quarter of what a year would lose: about what waiting for the next look would cost
  const weight = (g) => (g.yearly ? g.worth / 4 : g.worth), seen = new Set();
  // behind on paying, gone quiet and buying less are one call to one customer, so the heaviest speaks for all three
  return all.sort((a, b) => weight(b) - weight(a) || (a.id < b.id ? -1 : 1)).filter((g) => { if (!CALL.has(g.kind)) return true; if (seen.has(g.on.key)) return false; seen.add(g.on.key); return true; }).slice(0, MOST);
}

const WHEN = { day: "every morning", 1: "every Monday", 5: "every Friday" };
/** What Keep takes: each list once, however many gaps ask for it, in the shape every other suggestion has. */
export function buildsOf(gaps) {
  const by = new Map();
  for (const g of gaps) if (g.build && !by.has(g.build.key)) by.set(g.build.key, { key: g.build.key, from: "map", name: g.build.name, asked: g.build.own.asked, said: g.build.said, when: WHEN[g.build.own.every] ?? "every week", own: g.build.own, total: g.build.total });
  return [...by.values()];
}
