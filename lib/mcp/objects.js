/**
 * Hermes, the connector, reading the owner's map (Poneglyph, lib/ontology.js; docs/build/SYSTEMS.md):
 *
 *   map       every kind of thing on the owner's map with its count, properties, links and actions, and the
 *             interfaces (shapes several kinds share)
 *   objects   things of one kind, or of every kind an interface covers: found by key or by name, filtered on their
 *             properties, walked along links, sorted; one thing in full with its links and the lines of the owner's
 *             own file it rests on
 *   act       an action checked against the map, as the owner app would check it, with the page in the app where
 *             the owner takes it. Nothing is written from here: the owner takes the action in the signed-in app.
 *
 * Every figure is worked out from the owner's own files, which the database hands over for the key's own client only.
 */
import { ACTIONS, INTERFACES, LINKS, THINGS, asInterface, checkAction, linksOf, ontologyOf, propertiesOf } from "../ontology.js";
import { hubrisOf } from "./data.js";
import { ToolError } from "./protocol.js";
import { day, join, table } from "./report.js";

export const MAX_OBJECTS = 50;
export const OBJECT_OPS = ["=", "!=", ">", ">=", "<", "<=", "contains"];
export const APP = "https://www.hubricon.com/app";

const cell = (v) => (v == null || v === "" ? "" : typeof v === "boolean" ? (v ? "yes" : "no") : typeof v === "number" ? v.toLocaleString("en-US") : String(v));
const plain = (x) => Object.fromEntries(Object.entries(x).filter(([k]) => !k.startsWith("_")));
const pageOf = (kind, key) => `${APP}#business?thing=${kind}&key=${encodeURIComponent(key)}`;

async function mapOf(ctx) {
  const h = await hubrisOf(ctx);
  return { h, ont: ontologyOf(h.inputs, h.asOf) };
}

// ===================================================================== map --
export async function map(ctx) {
  const { h, ont } = await mapOf(ctx);
  const d = ont.describe();
  const kinds = d.kinds.map((k) => [THINGS[k.kind].name, k.kind, String(k.count), k.state, k.links.join("; "), k.actions.join(", ")]);
  const text = join(
    `## The map of ${h.business}, as of ${day(d.as_of)}`,
    "Each kind of thing, how many the owner's files hold, what it links to and the actions on it. objects reads them; act checks an action.",
    table(["Kind", "Key", "Count", "State", "Links", "Actions"], kinds),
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

export async function objects(ctx, args = {}) {
  const kindOrFace = String(args.kind ?? "");
  const face = INTERFACES[kindOrFace] ? kindOrFace : null;
  if (!face && !THINGS[kindOrFace]) throw new ToolError(`kind is a kind of thing (${Object.keys(THINGS).join(", ")}) or an interface (${Object.keys(INTERFACES).join(", ")}).`);
  const kinds = face ? Object.keys(INTERFACES[face].implements) : [kindOrFace];
  const { h, ont } = await mapOf(ctx);
  const walk = Array.isArray(args.walk) ? args.walk.map(String) : [];
  if (walk.length && face) throw new ToolError("walk starts from one kind of thing, not an interface.");
  let kind = face ? null : kindOrFace;
  for (const l of walk) {
    const link = LINKS[l];
    if (!link || (link.from !== kind && link.to !== kind)) throw new ToolError(`From ${kind}, walk takes one of: ${linksOf(kind).map((x) => x.link).join(", ")}.`);
    kind = link.from === kind ? link.to : link.from;
  }
  const props = face ? INTERFACES[face].properties : propertiesOf(kind);
  const where = Array.isArray(args.where) ? args.where : [];
  for (const w of where) {
    if (!w || !(w.property in props)) throw new ToolError(`where.property is one of ${Object.keys(props).join(", ")}.`);
    if (!OBJECT_OPS.includes(w.op)) throw new ToolError(`where.op is one of ${OBJECT_OPS.join(" ")}.`);
  }
  if (args.sort && !(args.sort.by in props)) throw new ToolError(`sort.by is one of ${Object.keys(props).join(", ")}.`);

  // the start: one thing by key, things whose name holds q, or every thing of the kind(s)
  let start;
  if (args.key != null && !face) {
    const one = ont.get(kindOrFace, String(args.key));
    if (!one) throw new ToolError(`No ${THINGS[kindOrFace].name.toLowerCase()} on the map has the key "${args.key}". Find it with q first.`);
    start = [one];
  } else start = kinds.flatMap((k) => ont.things(k));
  if (args.q) { const q = String(args.q).toLowerCase(); start = start.filter((x) => String(x._title).toLowerCase().includes(q) || String(x._key).includes(q)); }
  let here = walk.length ? ont.walk({ kind: kindOrFace, keys: start.map((x) => x._key) }, walk) : start;
  const view = (x) => (face ? asInterface(face, x) : { kind: x._kind, key: x._key, title: x._title, ...plain(x) });
  let rows = here.map(view).filter((r) => where.every((w) => test(r[w.property], w.op, w.value)));
  if (args.sort) {
    const dir = args.sort.dir === "asc" ? 1 : -1, by = args.sort.by;
    rows.sort((a, b) => (a[by] == null ? 1 : b[by] == null ? -1 : a[by] > b[by] ? dir : a[by] < b[by] ? -dir : 0));
  }
  const limit = Math.min(MAX_OBJECTS, Math.max(1, Number(args.limit) || 20));
  const total = rows.length;
  rows = rows.slice(0, limit);

  const title = face ? `every ${face} (${kinds.join(", ")})` : walk.length ? `${THINGS[kind].plural.toLowerCase()} reached by ${walk.join(" then ")}` : THINGS[kind].plural.toLowerCase();
  const cols = Object.keys(props).slice(0, 6);
  let detail = null;
  if (total === 1 && !face) {
    const x = here.find((t) => t._key === rows[0].key) ?? here[0];
    const links = linksOf(x._kind).map((l) => ({ link: l.link, says: l.says, to: l.to, count: ont.linked(x, l.link).length })).filter((l) => l.count);
    const source = ont.source(x);
    const actions = Object.entries(ACTIONS).filter(([, a]) => a.on === x._kind || a.on === "*").map(([n]) => n);
    detail = { links, source, actions, page: pageOf(x._kind, x._key) };
  }
  const text = join(
    `## ${total.toLocaleString("en-US")} ${title} at ${h.business}${total > limit ? `, the first ${limit} shown` : ""}`,
    table(["Key", ...(face ? ["Kind"] : []), ...cols], rows.map((r) => [r.key, ...(face ? [r.kind] : []), ...cols.map((c) => cell(r[c]))])),
    detail ? join(
      `### Linked\n${detail.links.map((l) => `- ${l.says} ${l.count} ${THINGS[l.to].plural.toLowerCase()} (walk: ${l.link})`).join("\n") || "Nothing linked yet."}`,
      `### Where it comes from\n${detail.source.file ?? "the owner's files"}${linesSaid(detail.source.lines)}.`,
      `### Actions\n${detail.actions.join(", ")}. The owner takes them on its page: ${detail.page}`,
    ) : "",
  );
  return { text, data: { kind: kindOrFace, walk, total, objects: rows, ...(detail ? { detail } : {}) } };
}

/** ", lines 3, 4" of the owner's file, or ": jan.csv, line 3; feb.csv, line 9" where a connection brought them. */
function linesSaid(lines = []) {
  const all = lines.map((l) => l.line).filter((n) => n != null);
  return !all.length ? "" : all.some((l) => typeof l === "string") ? `: ${all.join("; ")}` : `, lines ${all.join(", ")}`;
}

// ===================================================================== act --
export async function act(ctx, args = {}) {
  const name = String(args.action ?? "");
  if (!ACTIONS[name]) throw new ToolError(`action is one of ${Object.keys(ACTIONS).join(", ")}.`);
  const target = args.target ?? {};
  if (!THINGS[target.kind]) throw new ToolError(`target.kind is one of ${Object.keys(THINGS).join(", ")}.`);
  const { ont } = await mapOf(ctx);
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
