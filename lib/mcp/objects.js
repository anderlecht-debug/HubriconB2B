/**
 * Hermes, the connector, reading the owner's map (Poneglyph, lib/ontology.js; docs/build/SYSTEMS.md):
 *
 *   map       every kind of thing on the owner's map with its count, properties, links and actions, and the
 *             interfaces (shapes several kinds share)
 *   objects   things of one kind, or of every kind an interface covers: found by key or by name, filtered on their
 *             properties, walked along links, sorted, a page at a time; one thing in full with its links and the
 *             lines of the owner's own file it rests on; the nearest names where a key or a name matches nothing
 *   act       an action checked against the map, as the owner app would check it, with the page in the app where
 *             the owner takes it. Nothing is written from here: the owner takes the action in the signed-in app.
 *
 * Every figure is worked out from the owner's own files, which the database hands over for the key's own client only.
 */
import { ACTIONS, INTERFACES, asInterface, checkAction, fold, ontologyOf } from "../ontology.js";
import { dayValue } from "../model.js";
import { leftOf, openPapers } from "../past_due.js";
import { ON_KIND } from "../get_out.js";
import { doubtNotes } from "../line_names.js";
import { businessNow } from "./data.js";
import { ToolError } from "./protocol.js";
import { localNow } from "../local_time.js";
import { zoneOf } from "../built/remind_run.js";
import { mapNow } from "../built/now_on.js";
import { seatOf } from "../access.js";
import { withTime, wordsIn } from "../day_time.js";
import { day, join, table } from "./report.js";

export const MAX_OBJECTS = 50;
export const OBJECT_OPS = ["=", "!=", ">", ">=", "<", "<=", "contains"];
export const APP = "https://www.hubricon.com/app";

const cell = (v) => (v == null || v === "" ? "" : typeof v === "boolean" ? (v ? "yes" : "no") : typeof v === "number" ? v.toLocaleString("en-US") : String(v));
const plain = (x) => Object.fromEntries(Object.entries(x).filter(([k]) => !k.startsWith("_")));
const pageOf = (kind, key) => `${APP}#business?thing=${kind}&key=${encodeURIComponent(key)}`;

async function mapOf(ctx) {
  const h = await businessNow(ctx, { filled: true });
  const ont = ontologyOf(h.inputs, h.asOf);
  // what their software keeps now is read there: an older file never answers for it
  return { h, ont: ctx.built ? await mapNow({ store: ctx.built, clientId: ctx.client.client_id, map: ont, piles: h.inputs?.setup?.pile ?? {}, seat: seatOf({ role: "owner" }), day: ctx.now ? localNow(ctx.now(), zoneOf(h.inputs?.setup ?? {})).date : null }) : ont };
}

// ===================================================================== map --
export async function map(ctx) {
  const { h, ont } = await mapOf(ctx);
  const d = ont.describe();
  const kinds = d.kinds.map((k) => [k.name, k.kind, String(k.count), k.state, k.links.join("; "), k.actions.join(", ")]);
  const text = join(
    `## The map of ${h.business}${d.as_of ? `, as of ${day(d.as_of)}` : ""}`,
    "Each kind of thing, how many the owner's files hold, what it links to and the actions on it. objects reads them; act checks an action.",
    table(["Kind", "Key", "Count", "State", "Links", "Actions"], kinds),
    ont.built?.length ? `### Kept in the owner's own software\nobjects reads these too, by their key. They are changed in the software itself.\n${ont.built.map((k) => `- ${k.def.plural} (${k.id}), ${k.rows.length.toLocaleString("en-US")} in ${k.name}`).join("\n")}` : "",
    "### Actions, and the args each takes (* needed)",
    Object.entries(ACTIONS).map(([n, a]) => `- ${n}: ${Object.entries(a.inputs).map(([k, i]) => `${k}${i.required ? "*" : ""}`).join(", ") || "none"}`).join("\n"),
    "### Interfaces",
    Object.entries(INTERFACES).map(([n, i]) => `- ${n}: ${i.means} Kinds: ${Object.keys(i.implements).join(", ")}. Properties: ${Object.keys(i.properties).join(", ")}.`).join("\n"),
  );
  return { text, data: { as_of: d.as_of, kinds: d.kinds, links: d.links, interfaces: Object.fromEntries(Object.entries(INTERFACES).map(([n, i]) => [n, { means: i.means, kinds: Object.keys(i.implements), properties: i.properties }])) } };
}

// ================================================================= objects --
function test(v, op, want) {
  if (op === "contains") return v != null && String(v).toLowerCase().includes(String(want).toLowerCase());
  if (op === "=") return String(v ?? "").toLowerCase() === String(want).toLowerCase() || v === want;
  if (op === "!=") return !(String(v ?? "").toLowerCase() === String(want).toLowerCase() || v === want);
  if (v == null || v === "") return false;
  const a = typeof want === "number" ? Number(v) : String(v), b = typeof want === "number" ? want : String(want);
  return op === ">" ? a > b : op === ">=" ? a >= b : op === "<" ? a < b : a <= b;
}

/** A where value on a date, as the day it is: "today", "90 days ago" and "in 14 days" count from the kind's day (ont.dayOf). */
function dayIn(w, asOf) {
  const v = String(w.value ?? "").trim(), at = dayValue(v.toLowerCase(), asOf), d = new Date(`${at}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(at) || Number.isNaN(+d) || d.toISOString().slice(0, 10) !== at) throw new ToolError(`${w.property} is a date: give YYYY-MM-DD, "today", "90 days ago" or "in 14 days", counted from ${asOf}. Not "${v.slice(0, 40)}".`);
  return at;
}

const pairs = (s) => { const t = ` ${s} `; return new Set(Array.from({ length: t.length - 1 }, (_, i) => t.slice(i, i + 2))); };
const alike = (a, b) => { let n = 0; for (const x of a) if (b.has(x)) n++; return (2 * n) / (a.size + b.size || 1); };
/** Up to three things whose name or key is spelled nearest to what was asked: a misspelled name costs one call, not three. */
function nearest(said, things) {
  const words = (s) => fold(s).replace(/['’.]/g, "").split(/[^a-z0-9]+/).filter(Boolean).map(pairs), want = words(said);
  if (!want.length) return [];
  // each word asked against the word most like it, so a short part of a long name still finds it
  const score = (s) => { const has = words(s); return want.reduce((t, w) => t + Math.max(0, ...has.map((x) => alike(w, x))), 0) / want.length; };
  return things.map((x) => ({ x, s: Math.max(score(x._title), score(x._key)) })).filter((n) => n.s >= 0.5)
    .sort((a, b) => b.s - a.s || String(a.x._title).localeCompare(String(b.x._title))).slice(0, 3).map(({ x }) => ({ kind: x._kind, key: x._key, title: x._title }));
}
const nearSaid = (near) => (near.length ? ` Nearest: ${near.map((n) => `${n.title} (key ${n.key})`).join("; ")}.` : "");

export async function objects(ctx, args = {}) {
  const kindOrFace = String(args.kind ?? "");
  // the kinds are this business's: every map's, and any of its own (lib/ontology.js ownKindsOf)
  const { h, ont } = await mapOf(ctx), { kinds: KINDS, linksOf, propertiesOf } = ont;
  const face = Object.hasOwn(INTERFACES, kindOrFace) ? kindOrFace : null;
  if (!face && !Object.hasOwn(KINDS, kindOrFace)) throw new ToolError(`kind is a kind of thing (${Object.keys(KINDS).join(", ")}) or an interface (${Object.keys(INTERFACES).join(", ")}).`);
  const kinds = face ? Object.keys(INTERFACES[face].implements) : [kindOrFace];
  const walk = Array.isArray(args.walk) ? args.walk.map(String) : [];
  if (walk.length && face) throw new ToolError("walk starts from one kind of thing, not an interface.");
  let kind = face ? null : kindOrFace;
  for (const l of walk) {
    const link = Object.hasOwn(ont.links, l) ? ont.links[l] : null;
    if (!link || (link.from !== kind && link.to !== kind)) throw new ToolError(`From ${kind}, walk takes one of: ${linksOf(kind).map((x) => x.link).join(", ")}.`);
    kind = link.from === kind ? link.to : link.from;
  }
  const props = face ? INTERFACES[face].properties : propertiesOf(kind);
  // an interface's property is of the type it has on the kinds that implement it
  const isDate = (p) => (face ? kinds.some((k) => propertiesOf(k)[INTERFACES[face].implements[k][p]]?.type === "date") : props[p].type === "date");
  const where = (Array.isArray(args.where) ? args.where : []).map((w) => ({ ...w }));
  for (const w of where) {
    if (!w || !Object.hasOwn(props, String(w.property))) throw new ToolError(`where.property is one of ${Object.keys(props).join(", ")}.`);
    if (!OBJECT_OPS.includes(w.op)) throw new ToolError(`where.op is one of ${OBJECT_OPS.join(" ")}.`);
    if (w.op !== "contains" && isDate(w.property)) w.value = dayIn(w, ont.dayOf(kind));
  }
  if (args.sort && !Object.hasOwn(props, String(args.sort.by))) throw new ToolError(`sort.by is one of ${Object.keys(props).join(", ")}.`);

  // the start: one thing by key, things whose name holds q, or every thing of the kind(s)
  const all = () => kinds.flatMap((k) => ont.things(k));
  let start, near = [];
  if (args.key != null) {
    start = kinds.map((k) => ont.get(k, String(args.key))).filter(Boolean);
    if (!start.length) throw new ToolError(`No ${face ?? KINDS[kindOrFace].name.toLowerCase()} on the map has the key "${args.key}".${nearSaid(nearest(args.key, all())) || " Find it with q first."}`);
  } else start = all();
  if (args.q) {
    const q = String(args.q).toLowerCase();
    start = start.filter((x) => String(x._title).toLowerCase().includes(q) || String(x._key).includes(q));
    if (!start.length) near = nearest(args.q, all());
  }
  let here = walk.length ? ont.walk({ kind: kindOrFace, keys: start.map((x) => x._key) }, walk) : start;
  const view = (x) => (face ? asInterface(face, x) : { kind: x._kind, key: x._key, title: x._title, ...plain(x) });
  let rows = here.map(view).filter((r) => where.every((w) => test(r[w.property], w.op, w.value)));
  if (args.sort) {
    const dir = args.sort.dir === "asc" ? 1 : -1, by = args.sort.by;
    rows.sort((a, b) => (a[by] == null ? 1 : b[by] == null ? -1 : a[by] > b[by] ? dir : a[by] < b[by] ? -dir : 0));
  }
  const limit = Math.min(MAX_OBJECTS, Math.max(1, Number(args.limit) || 20));
  const total = rows.length, pages = Math.max(1, Math.ceil(total / limit)), page = Math.max(1, Number(args.page) || 1);
  if (page > pages) throw new ToolError(`There ${pages === 1 ? "is 1 page" : `are ${pages} pages`} of ${limit} here: ${total.toLocaleString("en-US")} in all.`);
  const from = (page - 1) * limit;
  rows = rows.slice(from, from + limit);
  const more = total - from - rows.length;
  // "ASAP" under a day: no day, and said as their sheet wrote it; and a day that had a time with it, with its time
  const wrote = new Map(face ? [] : here.filter((x) => x._wrote).map((x) => [x._key, x._wrote])), inBox = (r, c) => { const x = { [c]: r[c], _wrote: wrote.get(r.key) }, w = wordsIn(x, c); return w ? `"${w}", as written` : cell(withTime(x, c)); };

  const title = face ? `every ${face} (${kinds.join(", ")})` : walk.length ? `${KINDS[kind].plural.toLowerCase()} reached by ${walk.join(" then ")}` : KINDS[kind].plural.toLowerCase();
  // a list of the owner's own is read whole: with a column left out, their AI opens every line of it to find the rest, or never knows of it
  const named = (Array.isArray(args.show) ? args.show : []).map(String), odd = named.filter((p) => !Object.hasOwn(props, p));
  if (odd.length) throw new ToolError(`show takes properties of it: ${Object.keys(props).join(", ")}.`);
  const every = Object.keys(props), cols = named.length ? named : !face && KINDS[kind].own ? every.filter((p) => total < 2 || p !== KINDS[kind].keyProp).slice(0, total === 1 ? 6 : 24) : every.slice(0, 6);
  const rest = total === 1 && !face ? [] : every.filter((p) => !cols.includes(p) && !(p === KINDS[kind]?.keyProp && KINDS[kind].own));
  let detail = null, unpaid = null;
  if (total === 1 && !face) {
    const x = here.find((t) => t._key === rows[0].key) ?? here[0];
    const links = linksOf(x._kind).map((l) => ({ link: l.link, says: l.says, to: l.to, count: ont.linked(x, l.link).length })).filter((l) => l.count);
    const source = ont.source(x);
    const actions = ont.actionsOf(x._kind).map((a) => a.action);
    detail = { links, source, actions, page: pageOf(x._kind, x._key) };
    // what they owe, paper by paper: a bill for a fee alone and a credit not used yet are no orders, so no walk finds them
    if (x._kind === "customer" && x.open_usd != null) unpaid = openPapers(ont, x).map((o) => ({ number: o.order, key: o._key, is: { credit: "credit", fee: "charge" }[o._is] ?? "order", date: o.date, due: o.due, left_usd: leftOf(o), days_past_due: o.days_past_due }));
  }
  // figures that rest on what a name on an invoice is, which the owner has not said yet: their AI passes it on with them
  const on = !face && ON_KIND[kind], doubts = on ? doubtNotes(ont, { ...on, ...(total === 1 && kind === "customer" ? { who: [rows[0].key] } : total === 1 && kind === "item" ? { items: new Set([rows[0].key]) } : {}) }).map((x) => x.text) : [];
  const text = join(
    `## ${total.toLocaleString("en-US")} ${title} at ${h.business}${total > limit ? (page === 1 ? `, the first ${limit} shown` : `, ${from + 1} to ${from + rows.length} shown`) : ""}`,
    table(["Key", ...(face ? ["Kind"] : []), ...cols], rows.map((r) => [r.key, ...(face ? [r.kind] : []), ...cols.map((c) => inBox(r, c))])),
    !face ? ont.said?.(kind) ?? "" : "",
    doubts.length ? `Not sure yet, so say it with these figures: ${doubts.join(" ")} The owner can say what it is in the app, on Today.` : "",
    rest.length ? `Each has more, not shown: ${rest.join(", ")}. Name the ones you want in show.` : "",
    more ? `${more.toLocaleString("en-US")} more: ask again with page ${page + 1}, or narrow it with where.` : "",
    args.q && !start.length ? `No name here holds "${args.q}".${nearSaid(near)}` : "",
    detail ? join(
      // the first six are in the row above: one thing asked for alone gives the rest of what the map holds of it too
      every.filter((c) => !cols.includes(c) && inBox(rows[0], c) !== "").map((c) => `- ${c}: ${inBox(rows[0], c)}`).join("\n"),
      unpaid?.length ? `### Not paid yet, ${unpaid.length} in all\n${table(["Number", "What it is", "Date", "Due", "Left to pay, $", "Days past due"], unpaid.map((o) => [o.number, o.is, o.date, cell(o.due), cell(o.left_usd), cell(o.days_past_due)]))}` : "",
      `### Linked\n${detail.links.map((l) => `- ${l.says} ${l.count} ${KINDS[l.to].plural.toLowerCase()} (walk: ${l.link})`).join("\n") || "Nothing linked yet."}`,
      `### Where it comes from\n${sourceSaid(detail.source)}.`,
      detail.actions.length ? `### Actions\n${detail.actions.join(", ")}. The owner takes them on its page: ${detail.page}` : "",
    ) : "",
  );
  return { text, data: { kind: kindOrFace, walk, total, ...(pages > 1 ? { page, more } : {}), objects: rows, ...(near.length ? { near } : {}), ...(doubts.length ? { doubts } : {}), ...(detail ? { detail } : {}), ...(unpaid ? { unpaid } : {}) } };
}

/** "sales.csv, lines 3, 4", or each line under its own file where a connection brought any (lib/ontology.js source). */
function sourceSaid({ file, lines = [] }) {
  const all = lines.map((l) => l.line).filter((n) => n != null);
  return all.some((l) => typeof l === "string") ? all.join("; ") : `${file ?? "the owner's files"}${all.length ? `, lines ${all.join(", ")}` : ""}`;
}

// ===================================================================== act --
export async function act(ctx, args = {}) {
  const name = String(args.action ?? "");
  if (!Object.hasOwn(ACTIONS, name)) throw new ToolError(`action is one of ${Object.keys(ACTIONS).join(", ")}.`);
  const target = args.target ?? {};
  const { ont } = await mapOf(ctx);
  if (!Object.hasOwn(ont.kinds, String(target.kind))) throw new ToolError(`target.kind is one of ${Object.keys(ont.kinds).join(", ")}.`);
  const soft = ont.now?.get(String(target.kind)) ?? ont.built?.find((k) => k.id === String(target.kind)); if (soft) throw new ToolError(`${ont.kinds[target.kind].plural} are kept in ${soft.name}, software of the owner's. They change it there.`);
  const got = checkAction(name, { kind: target.kind, key: String(target.key ?? "") }, args.args ?? {}, ont);
  if (got.say) throw new ToolError(`Not ready: ${got.say}`);
  const a = got.action, page = pageOf(a.target.kind, a.target.key);
  const text = join(
    `## ${name} on ${a.target.title}: checked against the map`,
    ACTIONS[name].means,
    table(["Input", "Value"], Object.entries(a.args).map(([k, v]) => [k, cell(v)])),
    `Nothing was written from here. The owner takes it on ${a.target.title}'s page in the signed-in app, where it is kept and logged: ${page}`,
  );
  return { text, data: { action: name, target: a.target, args: a.args, checked: true, written: false, page } };
}
