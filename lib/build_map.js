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
 *
 *   fileMap({ inputs, ont, seat })   every file that is in and every kind of thing it fills: { files: [{ id, name, icon, n, says, kinds, rows, sort }], kinds }, for the
 *           Files screen (lib/files_page.js). A seat that is not a full one is told what sort of file is in, and never a file's name
 *
 * Pure: no clock, no storage, no network.
 */
import { MEASURES, toolOf } from "./own.js";
import { aiSaid } from "./worked_out.js";
import { SHARED, THINGS } from "./ontology.js";
import { KIND_FROM, filesOf } from "./built/sources.js";
import { filesIn } from "./files_sent.js";

/** Each source a kind can come from, in the words on the drawing, how many lines of it are in, and what a person must see to be told how many. */
export const FILES = {
  invoices: { name: "Invoices", icon: "order", rows: (i) => i.rows, file: "invoices", needs: "prices" },
  "paid dates": { name: "Invoices", icon: "order", rows: (i) => i.rows, file: "invoices", needs: "prices", as: "invoices" },
  bills: { name: "Supplier bills", icon: "supplier_bill", rows: (i) => i.bills, file: "bills", needs: "costs" },
  "purchase orders": { name: "Purchase orders", icon: "purchase_order", rows: (i) => i.pos, file: "pos", needs: "costs" },
  "stock count": { name: "Stock count", icon: "stock", rows: (i) => i.sheet, file: "sheet", needs: "costs" },
  entered: { name: "What you enter", icon: "edit" },
};
/** Where a kind stands on the drawing: one of FILES, or "sheet:Jobs.csv" for a list of their own that came in a file (./built/sources.js). */
export function fromOf(ont, kind) {
  const f = ont.kinds[kind].from; if (FILES[f] && f !== "entered") return FILES[f].as ?? f;
  const sheet = filesOf(ont, kind)[0]; return sheet ? `sheet:${sheet}` : "entered";
}
/** What stands at that place, a file of their own by its name. */
export const fileAt = (id) => FILES[id] ?? { name: id.slice(6), icon: "list" };
const ORDER = Object.keys(FILES), rankOf = (id) => (id === "entered" ? 99 : FILES[id] ? ORDER.indexOf(id) : 50);
export const byFile = (a, b) => rankOf(a) - rankOf(b) || a.localeCompare(b);
/** A reading is code, not a spec, so what each one reads is named here; lib/build_map.test.mjs fails when one is missing. */
export const READS = {
  slipping: ["customer", "order"], dropped: ["customer", "item", "order_line"], lapsed: ["customer", "order"],
  stale_prices: ["customer", "price", "item", "supplier_bill"], slow_payers: ["customer", "payment", "order"],
  supplier_rises: ["supplier", "supplier_bill", "item"], running_low: ["item", "stock", "order_line"],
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
  const kinds = on.filter((k) => !ont.hides?.(k)).map((k) => ({ kind: k, name: ont.kinds[k].plural, n: ont.things(k).length, from: fromOf(ont, k) }))
    .map((k) => ({ ...k, have: k.n > 0 }));
  const from = new Set(kinds.map((k) => k.from));
  if (wants) from.add(wants.from);
  const files = [...from].sort(byFile).map((id) => {
    const f = fileAt(id), rows = f.rows?.(inputs), shut = f.needs && ont.seat && !ont.seat[f.needs], waits = wants?.from === id;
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


/** What a file's own word for what it became (lib/files_sent.js) is called here. */
const SENT_AS = { invoices: "invoices", bills: "bills", purchase_orders: "purchase orders", stock_count: "stock count", receivables: "receivables" };
/** What each file fills past the kinds that are named for it: a bill names its supplier and its item, and a purchase order its supplier. */
const FILLS = { bills: ["supplier", "item"], "purchase orders": ["supplier"], receivables: ["order", "payment"] };
export function fileMap({ inputs, ont, seat = null }) {
  const on = Object.keys(ont.kinds).filter((k) => !ont.hides?.(k) && !ont.kinds[k].piece && ont.things(k).length), d = drawn(on, { inputs, ont }, true);
  const fills = (sort) => on.filter((k) => (KIND_FROM[k] || !ont.kinds[k].own ? fromOf(ont, k) === sort : false) || FILLS[sort]?.includes(k));
  const sent = seat && !seat.full ? [] : filesIn(inputs?.setup), files = [];
  for (const f of d.files) {
    if (f.id === "entered" || f.id.startsWith("sheet:")) { files.push({ ...f, sort: f.id, kinds: d.kinds.filter((k) => k.from === f.id).map((k) => k.kind) }); continue; }
    const mine = sent.map((s) => ({ s, rows: (s.rows ?? []).filter((r) => SENT_AS[r.to ?? r.kind] === f.id) })).filter((x) => x.rows.length), one = { ...f, sort: f.id, kinds: fills(f.id) };
    if (mine.length) files.push(...mine.map(({ s, rows }) => ({ ...one, id: `sent:${s.at}:${s.name}`, name: s.name, file: s.name, n: rows.reduce((t, r) => t + (r.lines ?? 0), 0), alone: mine.length === 1 })));
    else files.push({ ...one, name: f.file ?? f.name, alone: true });
  }
  for (const s of sent) { const rows = (s.rows ?? []).filter((r) => (r.to ?? r.kind) === "receivables"); if (rows.length) files.push({ id: `sent:${s.at}:${s.name}`, name: s.name, icon: "payment", have: true, n: rows.reduce((t, r) => t + (r.lines ?? 0), 0), sort: "receivables", kinds: on.filter((k) => FILLS.receivables.includes(k)) }); }
  // a bank statement is in and kept, and no kind on the map is made of it: it stands there with no line from it
  if (inputs?.statement?.length && (!seat || seat.full)) { const mine = sent.filter((s) => (s.rows ?? []).some((r) => (r.to ?? r.kind) === "statement")); files.push({ id: "bank", name: mine.length === 1 ? mine[0].name : "Bank statement", icon: "payment", have: true, n: inputs.statement.length, sort: "statement", kinds: [], alone: true }); }
  // a newer copy under another name, or a sheet for their software alone, began no list on the map: it is in all the same, beside the list its lines went to
  const there = new Set(files.map((f) => f.name.toLowerCase()));
  for (const s of sent) if (!there.has(s.name.toLowerCase()) && s.rows?.some((r) => (r.to ?? r.kind) && (r.to ?? r.kind) !== "statement")) { const ks = [...new Set(s.rows.map((r) => r.to ?? r.kind))].filter((k) => on.includes(k)); files.push({ id: `sent:${s.at}:${s.name}`, name: s.name, icon: "list", have: true, n: s.rows.reduce((t, r) => t + (r.lines ?? 0), 0), sort: "sent", kinds: ks }); }
  const ids = new Set(); files.forEach((f, i) => { if (ids.has(f.id)) f.id += `:${i}`; ids.add(f.id); });
  return { files, kinds: on.map((kind) => ({ kind, name: ont.kinds[kind].plural, n: ont.things(kind).length })) };
}
