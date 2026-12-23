/**
 * What one piece of built software stands on: which of the owner's files, which things on their map, and where it shows
 * (docs/build/BUILD.md). It is read out of the build itself, never written by hand, so the drawing cannot say a build is
 * tied into something it does not use.
 *
 * Hagen, 2026-12-22: "it needs to be seamlessly integrated with their business as we want to be the foundation."
 *
 *   standsOn(own, inputs, map)      the kinds of thing a kept or ready list reads, the one it is about first
 *   wiringOf(own, { inputs, ont, shows, state, today, wants })
 *        -> { files, kinds, built, shows, wires, more }     what lib/build_page.js draws. files and kinds each say whether they are in (have);
 *           shows is what the caller knows (Today's day, who has rows, pages, the report); more: live kinds it does not use
 *   wholeWiring(kept, { inputs, ont, most })   every kept piece on one drawing: kept is [{ own, today, state }]
 *   wantsOf(needs)                  the file a list says it waits on (lib/own.js `needs`), as { from, says }, or null
 *   softWiring(spec, { inputs, ont, name, on })   the same for a whole piece of software (lib/compose.js): what it links to on their map, the
 *           kinds it keeps, and its own screens, each "#sw:<screen>" for lib/build_soft.js to open
 *   planNow(plan, ont)                  a bigger ask with its first step put where the thing is done, and what we don't do said
 *   planWiring(plan, { inputs, ont })   the same for a bigger ask nothing is built from yet (lib/takes.js)
 *
 * Pure: no clock, no storage, no network.
 */
import { MEASURES, toolOf } from "./own.js";
import { aiSaid } from "./worked_out.js";
import { SHARED, THINGS } from "./ontology.js";

/** Each source a kind can come from, in the words on the drawing, how many lines of it are in, and what a person must see to be told how many. */
export const FILES = {
  invoices: { name: "Invoices", icon: "order", rows: (i) => i.rows, file: "invoices", needs: "prices" },
  "paid dates": { name: "Invoices", icon: "order", rows: (i) => i.rows, file: "invoices", needs: "prices", as: "invoices" },
  bills: { name: "Supplier bills", icon: "supplier_bill", rows: (i) => i.bills, file: "bills", needs: "costs" },
  "purchase orders": { name: "Purchase orders", icon: "purchase_order", rows: (i) => i.pos, file: "pos", needs: "costs" },
  "stock count": { name: "Stock count", icon: "stock", rows: (i) => i.sheet, file: "sheet", needs: "costs" },
  entered: { name: "What you enter", icon: "edit" },
};
/** A reading is code, not a spec, so what each one reads is named here; lib/build_map.test.mjs fails when one is missing. */
export const READS = {
  slipping: ["customer", "order"], dropped: ["customer", "item", "order_line"], lapsed: ["customer", "order"],
  stale_prices: ["customer", "price", "item", "supplier_bill"], slow_payers: ["customer", "payment", "order"],
  supplier_rises: ["supplier", "supplier_bill", "item"], running_low: ["item", "stock", "order_line"],
};
/** What each bigger ask would stand on (lib/takes.js PLANS), the thing it is about first. */
export const PLAN_ON = {
  schedule: ["job", "item", "order"], job_cost: ["job", "material", "supplier_bill"], quote: ["quote", "customer", "item", "price"], machine: ["job"],
  deliveries: ["order", "customer"], retype: ["order", "supplier_bill"], know_how: ["customer", "item"], send: ["customer", "order", "payment"],
};
/** And what it is called until it is built. */
export const PLAN_NAME = {
  schedule: "Jobs in order, by machine", job_cost: "What each job made or lost", quote: "Quotes, written from the request", machine: "Machines, as they stop",
  deliveries: "Deliveries, signed for", retype: "Typed in once", know_how: "What only one person knows", send: "Messages, written for you to send",
};
const TABLE_KIND = Object.fromEntries(Object.entries(THINGS).filter(([, d]) => d.table).map(([k, d]) => [d.table, k]));

export function standsOn(own, inputs, map = SHARED) {
  const spec = toolOf(own, inputs), on = new Set();
  if (spec) {
    on.add(spec.of);
    const walk = (x, of) => {
      if (Array.isArray(x)) return x.forEach((y) => walk(y, of));
      if (!x || typeof x !== "object") return undefined;
      if (Array.isArray(x.path)) { let k = of; for (const l of x.path) { k = map.linksOf(k).find((y) => y.link === l)?.to; if (!k) break; on.add(k); } }
      return Object.values(x).forEach((y) => walk(y, of));
    };
    for (const b of spec.blocks) walk(b, b.of ?? spec.of);
    // a supplier the list shows or filters by is on the map too
    if (on.has("item") && JSON.stringify(spec).includes('"supplier"')) on.add("supplier");
  } else if (own.reading) (READS[own.reading] ?? []).forEach((k) => on.add(k));
  else if (own.measure) (MEASURES[own.measure]?.of === "item" ? ["item", "order_line"] : ["customer", "order"]).forEach((k) => on.add(k));
  else if (own.query) on.add(TABLE_KIND[own.query.table] ?? "order_line");
  return [...on].filter((k) => map.kinds[k]);
}

const upper = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const nameOf = (inputs, key) => { const f = inputs.files?.[key]; return typeof f === "string" ? f : Array.isArray(f) ? (f.length === 1 ? f[0] : `${f.length} files`) : null; };

/** The kinds of thing on the map with something in them that this person may see. */
const live = (ont, but = []) => Object.keys(ont.kinds).filter((k) => !but.includes(k) && !ont.hides?.(k) && ont.things(k).length).map((k) => ont.kinds[k].plural);

/**
 * The files and the kinds of thing under a build. ont is the map of whoever looks (lib/access.js veil): a kind hidden from them is
 * left off, and a file with a figure in it they may not see says only that it is in, never its name or how long it is.
 * wants: { from, says }, the file a build still waits on and what it must hold.
 */
function drawn(on, { inputs, ont, wants = null }, whose) {
  const kinds = on.filter((k) => !ont.hides?.(k)).map((k) => ({ kind: k, name: ont.kinds[k].plural, n: ont.things(k).length, from: FILES[ont.kinds[k].from] ? FILES[ont.kinds[k].from].as ?? ont.kinds[k].from : "entered" }))
    .map((k) => ({ ...k, have: k.n > 0 }));
  const order = Object.keys(FILES), from = new Set(kinds.map((k) => k.from));
  if (wants) from.add(wants.from);
  const files = [...from].sort((a, b) => order.indexOf(a) - order.indexOf(b)).map((id) => {
    const f = FILES[id], rows = f.rows?.(inputs), shut = f.needs && ont.seat && !ont.seat[f.needs], waits = wants?.from === id;
    const have = !waits && (f.rows ? Boolean(rows?.length) : kinds.some((k) => k.from === id && k.have));
    return { id, name: f.name, icon: f.icon, have, ...(waits ? { says: wants.says } : shut && have ? { says: "In Hubris" } : { n: rows?.length ?? null, file: f.file ? nameOf(inputs, f.file) : null }) };
  });
  // by the file each comes from, so the lines between them cross as little as they can; what it is about leads its own
  kinds.sort((a, b) => files.findIndex((f) => f.id === a.from) - files.findIndex((f) => f.id === b.from) || on.indexOf(a.kind) - on.indexOf(b.kind));
  const has = (id) => files.find((f) => f.id === id)?.have;
  return { files, kinds, wires: [...kinds.map((k) => [`f:${k.from}`, `k:${k.kind}`, k.have && has(k.from)]), ...kinds.map((k) => [`k:${k.kind}`, "b", k.have && whose])] };
}

export function wantsOf(needs) {
  const s = String(needs ?? "");
  if (!s || /\.$/.test(s)) return null;   // a whole sentence is a reason, not a file (lib/own.js TOO_MUCH)
  const from = /\bstock count\b/.test(s) ? "stock count" : /\bsupplier bills\b/.test(s) ? "bills" : /\bpurchase orders\b/.test(s) ? "purchase orders" : /\binvoice/.test(s) ? "invoices" : "entered";
  const which = s.match(/\binvoice export (with .+)$|^invoices (that .+|with .+)$/), rest = which?.[1] ?? which?.[2];
  if (/\bfor the items you sell\b/.test(s)) return { from, says: "Needs ones for what you sell" };
  return { from, says: rest ? `Needs one ${rest.replace(/^that go /, "that goes ")}` : from === "entered" ? "Nothing entered yet" : "Not in yet" };
}

/** state: "on" kept and running, "ready" to turn on, "waits" on a file, "stuck" where it cannot be worked out today. */
export function wiringOf(own, { inputs, ont, shows = [], state = "ready", today = null, wants = null }) {
  const on = standsOn(own, inputs, ont), d = drawn(on, { inputs, ont, wants }, !["waits", "stuck"].includes(state));
  return { ...d, more: live(ont, on), built: { name: own.name, ...(aiSaid(own) ? { ai: true } : {}), state, today }, shows, wires: [...d.wires, ...shows.map((s, i) => ["b", `s:${i}`, s.on !== false && state === "on"])] };
}

/** Everything kept, on one drawing: each file once, each kind once, each piece of software with what it reads. At most `most` pieces, the rest counted. */
export function wholeWiring(kept, { inputs, ont, most = 8 }) {
  const shown = kept.slice(0, most), on = shown.map((k) => standsOn(k.own, inputs, ont));
  const d = drawn([...new Set(on.flat())], { inputs, ont }, true);
  const wires = [...d.wires.filter(([, to]) => to !== "b"), ...on.flatMap((ks, i) => ks.map((k) => [`k:${k}`, `b:${i}`, (shown[i].state ?? "on") === "on" && d.kinds.some((x) => x.kind === k && x.have)]))];
  return { ...d, builds: shown.map((k) => ({ name: k.own.name, ...(aiSaid(k.own) ? { ai: true } : {}), state: k.state ?? "on", today: k.today ?? null })), shows: [], wires, left: kept.length - shown.length };
}

const DRAWS = { lanes: "calendar", board: "tasks", calendar: "calendar", places: "thing" };
export function softWiring(spec, { inputs, ont, name, on = false }) {
  const own = spec.kinds.map((k) => k.id), filled = spec.fill?.from && ont.kinds[spec.fill.from] ? [spec.fill.from] : [];
  const known = [...new Set([...spec.kinds.flatMap((k) => (k.def?.links ?? []).map((l) => l.to)), ...filled])].filter((k) => !own.includes(k) && ont.kinds[k]);
  const d = drawn(known, { inputs, ont }, true), mine = spec.kinds.filter((k) => ont.kinds[k.id]).map((k) => { const n = ont.things(k.id).length; return { kind: k.id, name: ont.kinds[k.id].plural, n, from: "entered", have: true, says: n && on ? `${n.toLocaleString("en-US")} on your map` : "New on your map" }; });
  const files = [...d.files.filter((f) => f.id !== "entered"), { id: "entered", name: "What you enter", icon: "edit", have: true, says: "Typed or pressed here" }];
  const shows = [...spec.screens.slice(0, 5).map((s) => ({ icon: DRAWS[s.draws] ?? "list", name: s.name, says: "A screen of it", href: `#sw:${s.id}` })), ...(spec.needs.length ? [{ icon: "calendar", name: "Today", says: "What needs somebody", on }] : [])];
  return { files, kinds: [...d.kinds, ...mine], built: { name, state: on ? "on" : "ready", today: null }, shows, more: live(ont, [...known, ...own]),
    wires: [...d.wires, ...mine.flatMap((k) => [["f:entered", `k:${k.kind}`, true], [`k:${k.kind}`, "b", true]]), ...shows.map((s, i) => ["b", `s:${i}`, s.on !== false])] };
}

/** A bigger ask with what is true of it said, and a first step that lands where the thing is done: on the customer who ordered last. */
export function planNow(plan, ont) {
  const last = ont.kinds.customer ? ont.things("customer").reduce((a, x) => (x.last_order && (!a || x.last_order > a.last_order) ? x : a), null) : null, at = (more) => `#business?${new URLSearchParams({ thing: "customer", key: last._key, ...more })}`;
  const start = plan.id === "machine" ? { say: "Set up your machines and note each stop by hand", href: "#business?define=1&name=machine" }
    : !last ? plan.start
      : plan.id === "quote" ? { say: `Write a quote for ${last.account} now`, href: at({ doc: "write_quote" }) }
        : plan.id === "know_how" ? { say: `Write down what you know about ${last.account}`, href: at({ act: "add_note" }) }
          : plan.id === "send" ? { say: `Write a note to ${last.account}, for you to send`, href: at({ act: "add_note" }) } : plan.start;
  return { ...plan, start, ...(plan.id === "retype" ? { would: `${plan.would} It is kept here, ready to copy. Hubris doesn't write into QuickBooks or any other program of yours.` } : {}) };
}

export function planWiring(plan, { inputs, ont }) {
  const d = drawn((PLAN_ON[plan.id] ?? ["customer"]).filter((k) => ont.kinds[k]), { inputs, ont }, false);
  const shows = plan.start ? [{ icon: "list", name: plan.start.say, says: "You can start on this today", href: plan.start.href, on: false }] : [];
  return { ...d, built: { name: PLAN_NAME[plan.id] ?? upper(plan.would.split(",")[0]), state: "plan", today: null }, shows, wires: [...d.wires, ...shows.map((s, i) => ["b", `s:${i}`, false])] };
}
