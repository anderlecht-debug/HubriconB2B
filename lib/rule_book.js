/**
 * The rules an owner sets (docs/build/RULE_BOOK.md): "when an order is over $5,000, give it to Maria". A rule is what it
 * watches (a kind of thing and conditions, or one of the lists they keep) and one thing it does: tell somebody on Today,
 * give the row to a person (lib/work.js), set what the app already lets be set by hand, or add a thing of one of the
 * business's own kinds. (lib/rules.js is something else: the thresholds Hubris's own finds rest on.)
 *
 *   runRules(inputs, { at, today, people })     every rule that is on, on these files: { setup, moved, logs, said }
 *   keepRules({ store, clientId, inputs, at })  the same, kept and logged: on every file, every hour (lib/agent.js) and
 *                                               after an entry in the app (lib/owner_route.js)
 *   ruleAnswer(inputs, asked, ctx)              what the owner asked: "look" { form, preview, say }, nothing kept; "keep",
 *                                               "on", "off", "drop" or "undo": { setup, own?, logs, said, id }, or { say }
 *   rulesView(inputs, ctx)                      Built's part and Today's: { all, told, stopped }, or null
 *   renameInRules(rules, kind, to)              a kind's properties under their new names (lib/own_kind.js)
 *   ctx: { at, today, me: { id, name }, seat, people }
 *
 * Kept in the business's setup as setup.rules. Each holds the things it has seen, so it acts on one thing once: what
 * stops matching and matches again later is new, and what is only missing (a file taken out) is not. What it can't do
 * as it was set (the person left, the list or the property is gone) it does not guess at: it stops and says why.
 * Nothing here sends or charges anything. Pure but for keepRules: the clock comes in, no storage, no network.
 */
import { NOT_YOURS, seatOf, veil } from "./access.js";
import { cutTool, saysFigure } from "./access_lists.js";
import { keepEdits, NO_ROOM } from "./bulk_edit.js";
import { asOfOf, cutAt } from "./model.js";
import { applyAction, checkAction, checkEntry, fold, mapShape, ontologyOf, roomOf, SHEETS } from "./ontology.js";
import { mapOf, namedLists, toolOf } from "./own.js";
export { renameInRules } from "./rule_rename.js";
import { sealOf } from "./own_sheet.js";
import { localNow } from "./local_time.js";
import { condSpec, condTidy, NO_VALUE, OPS, Say, shapeAnswer } from "./shape.js";
import { firstForm } from "./shape_first.js";
import { namedIn, quoted } from "./worked_out.js";
import { TooMuch, checkTool, propSaid, runTool } from "./tool.js";
import { called, homes, listRows, opensList, OWNER_ID, settle, whoseOf, workAnswer } from "./work.js";

/** The most rules, things one watches at once, acts on in one run, and lines of what it did that are kept. */
export const MAX_RULES = 20, MAX_MATCH = 3000, MAX_RUN = 200, MAX_DID = 200;
/** How long what a rule told stays on Today, and how far back the form looks. */
export const NEWS_DAYS = 7, LOOK_BACK = 90;
/** A thing done over this many times in a week is two rules undoing each other. */
const ROUND = 3;
export const DOES = ["tell", "give", "set", "add"];

const str = (v, max = 120) => (typeof v === "string" || typeof v === "number" ? String(v).replace(/\s+/g, " ").trim().slice(0, max) : "");
const n = (x) => Number(x).toLocaleString("en-US");
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const an = (w) => `${/^[aeiou]/i.test(w) ? "an" : "a"} ${w}`;
const count = (x, one, many) => `${n(x)} ${x === 1 ? one : many}`;
const DAY = 86400000;
const dayNo = (iso) => Math.floor(Date.parse(`${String(iso).slice(0, 10)}T00:00:00Z`) / DAY);
const plusDays = (iso, d) => new Date((dayNo(iso) + d) * DAY).toISOString().slice(0, 10);
const listOfRules = (setup) => (Array.isArray(setup?.rules) ? setup.rules.filter((r) => r && typeof r === "object" && r.id && r.do) : []);
const OWNER = seatOf({ role: "owner" });
const zone = (setup) => setup?.time_zone ?? setup?.timezone ?? "America/Chicago";
const say = (m) => { throw new Say(m); };

// ── what a rule watches ──
/** What may be set on a kind by hand, where the app has a box for it. */
export const settable = (map, kind) => (!map.kinds[kind] ? [] : map.kinds[kind].own ? map.editable(kind) : SHEETS[kind] ?? []);
const watchTool = (r) => ({ name: "Rule", of: r.of, where: r.where ?? [], blocks: [{ id: "rows", block: "table", show: [], limit: 1 }] });
const checked = (r, map) => { const t = watchTool(r); t.blocks[0].show = [Object.keys(map.propertiesOf(r.of))[0]]; return checkTool(t, map); };
/** What a list asks, whatever it is called and whenever it shows: changed, what was on it is not news. */
const asksOf = ({ name: _n, asked: _a, every: _e, made_at: _m, id: _i, versions: _v, proposed: _p, ai: _w, ...o }) => sealOf(o.tool ? { ...o, tool: { ...o.tool, name: "", words: "", blocks: (o.tool.blocks ?? []).filter((b) => b.block !== "check") } } : o);
/** The name of the list a rule watches, and the rule's own where it was made from that: quoted where their AI named the list. */
const listAs = (r, inputs) => namedIn([...(inputs?.own ?? []), ...(inputs?.setup?.turned_off ?? []).map((x) => x.own)], r.list.name);
export const nameAs = (r, inputs) => (r.list?.name && r.name?.endsWith(r.list.name) ? r.name.slice(0, -r.list.name.length) + listAs(r, inputs) : r.name);
const homeOf = (r, inputs) => homes(inputs?.own)({ list: r.list.name, made: r.list.made });

/** The kinds of thing a list's own tool reads. */
export const kindsOf = (tool) => [...JSON.stringify(tool ?? {}).matchAll(/"of":"([^"]+)"/g)].map((m) => m[1]);
/** The kinds one rule watches, itself or through the list it stands on. */
export const ruleReads = (inputs, id) => { const r = (inputs?.setup?.rules ?? []).find((x) => x?.id === id); return !r ? [] : r.list ? kindsOf(homeOf(r, inputs)?.tool) : [r.of].filter(Boolean); };

/**
 * A line of a file is known by its place in it, and a file sent again puts it somewhere else: so for a rule it is what it
 * says, and the second of two that say the same is the second.
 */
const SAID = { order_line: ["date", "account", "order", "item", "code", "qty", "amount_usd"], return: ["date", "account", "number", "item", "code", "qty", "amount_usd"], supplier_bill: ["date", "supplier", "bill", "item", "code", "qty", "amount_usd"], purchase_order: ["po", "supplier", "item", "code", "qty", "ordered"] };
const idsMade = new WeakMap();
function idsOf(kind, ont) {
  const had = idsMade.get(ont) ?? idsMade.set(ont, new Map()).get(ont);
  if (!had.has(kind)) {
    const seen = new Map(), out = new Map();
    for (const x of ont.things(kind)) { const s = SAID[kind].map((p) => fold(x[p])).join("|"), k = (seen.get(s) ?? 0) + 1; seen.set(s, k); out.set(x._key, `${kind} ${s}${k > 1 ? `|${k}` : ""}`); }
    had.set(kind, { byKey: out, all: new Set(out.values()) });
  }
  return had.get(kind);
}
const idOf = (kind, key, ont) => (Object.hasOwn(SAID, kind) ? idsOf(kind, ont).byKey.get(key) ?? `${kind} ${key}` : `${kind} ${key}`);
/** What a thing seen before is known by now, or null when it is nowhere in the business today. */
function nowOf(id, ont) {
  const at = id.indexOf(" "), kind = id.slice(0, at), key = id.slice(at + 1);
  if (!Object.hasOwn(ont.kinds, kind)) return null;
  if (Object.hasOwn(SAID, kind)) return idsOf(kind, ont).all.has(id) ? id : null;
  const x = ont.get(kind, key);
  return x ? `${kind} ${x._key}` : null;
}

/** Everything a rule matches on these files: { things: [{ id, kind, key, title, x }], ont }, or { wait } or { stop }: why not. */
export function matching(r, inputs, ont = null) {
  const asOf = asOfOf(inputs);
  if (!asOf) return { wait: "It starts once your files are in." };
  ont ??= mapOf(inputs, asOf);
  let rows;
  if (r.list) {
    const kept = homeOf(r, inputs), on = kept && listRows(kept, inputs);
    if (!on?.sure) return { wait: `${listAs(r, inputs)} can't be worked out on your latest files, so it waits.` };
    rows = on.rows;
  } else {
    const c = checked(r, ont);
    if (c.say) return { stop: whyNot(r, inputs, { map: ont }) ?? "What it watches can't be worked out any more." };
    try { rows = runTool({ ...c.tool, blocks: [{ ...c.tool.blocks[0], limit: Infinity }] }, ont).blocks[0].rows.map((x) => ({ kind: r.of, key: x.key, title: x.title })); } catch (e) {
      if (e instanceof TooMuch) return { stop: "It looks through too much of your files to work out. Take a condition off." };
      throw e;
    }
  }
  if (rows.length > MAX_MATCH) return { stop: `${n(rows.length)} match at once, and a rule watches ${n(MAX_MATCH)} at most. Add a condition, such as only the last 90 days.` };
  const things = rows.map(({ kind, key }) => { const x = ont.get(kind, key); return x && { id: idOf(kind, x._key, ont), kind, key: x._key, x, title: called(x._title, x[whoseOf(kind, ont)]) }; }).filter(Boolean);
  return { things: [...new Map(things.map((t) => [t.id, t])).values()], ont };
}

/** What is new since, and what counts as seen from now. What is nowhere in the files keeps its place: it has not stopped matching. */
function since(seen, m) {
  const now = new Set(m.things.map((t) => t.id)), had = new Set(), away = [];
  for (const id of seen ?? []) { const at = now.has(id) ? id : nowOf(id, m.ont); if (at == null) away.push(id); else if (now.has(at)) had.add(at); }
  return { news: m.things.filter((t) => !had.has(t.id)), seen: [...away.slice(-MAX_MATCH), ...now] };
}

// ── what stops one ──
const personOf = (id, people) => (id === OWNER_ID ? { id, name: "the owner", seat: OWNER } : (() => { const p = (people ?? []).find((x) => x.id === id); return p ? { id, name: p.name, seat: seatOf(p) } : null; })());
/** May this person read what a rule says and names? */
function maySee(r, inputs, seat, ont = null) {
  if (seat.costs && seat.prices) return true;
  if (r.list) { const kept = homeOf(r, inputs); return Boolean(kept && opensList(kept, inputs, seat)); }
  if (saysFigure(r.name)) return false;
  const map = ont ?? veil(mapOf(inputs, asOfOf(inputs)), seat), c = Object.hasOwn(map.kinds, r.of) ? checked(r, map) : { say: 1 };
  return !c.say && !map.hides?.(r.of) && r.where.every((w) => !map.hides?.(r.of, w.property)) && Boolean(cutTool({ ...c.tool, filters: [], blocks: [{ ...c.tool.blocks[0], show: [Object.keys(map.propertiesOf(r.of)).find((p) => !map.hides?.(r.of, p))] }] }, map, seat, inputs));
}
/** Why a rule can't go on as it was set, in plain words, or null. people undefined: not looked at. */
export function whyNot(r, inputs, { map = mapShape(inputs?.setup), people } = {}) {
  if (r.list) { if (!homeOf(r, inputs)) return `Your list ${listAs(r, inputs)} isn't in Hubris any more.`; }
  else if (!Object.hasOwn(map.kinds, r.of)) return `${r.called ?? "What it watched"} came off your map.`;
  else {
    const gone = r.where.find((w) => !Object.hasOwn(map.propertiesOf(r.of), w.property));
    if (gone) return `It reads ${propSaid(gone.property)}, which you don't keep on ${map.kinds[r.of].plural.toLowerCase()} any more.`;
    if (checked(r, map).say) return `What you keep on ${map.kinds[r.of].plural.toLowerCase()} changed, so its conditions don't fit any more.`;
  }
  const d = r.do;
  if ((d.what === "tell" || d.what === "give") && Array.isArray(people)) {
    const p = personOf(d.who, people);
    if (!p) return `${d.who_name ?? "The person it was for"} isn't on your people any more.`;
    if (!maySee(r, inputs, p.seat)) return `${cap(p.name)}'s role doesn't open what this rule reads.`;
  }
  if (d.what === "set" && !settable(map, r.of).includes(d.property)) return `${cap(propSaid(d.property))} can't be set by hand on ${(map.kinds[r.of]?.plural ?? "these").toLowerCase()} any more.`;
  if (d.what === "add") {
    const def = Object.hasOwn(map.kinds, d.kind) ? map.kinds[d.kind] : null;
    if (!def?.own) return `${d.called ?? "What it adds"} came off your map.`;
    const gone = Object.keys(d.fill).find((p) => !Object.hasOwn(def.fields, p));
    if (gone) return `It fills in ${propSaid(gone)}, which you don't keep on ${def.plural.toLowerCase()} any more.`;
    const reads = Object.values(d.fill).find((f) => f.from === "prop" && !Object.hasOwn(map.kinds[r.of] ? map.propertiesOf(r.of) : {}, f.p));
    if (reads) return `It copies ${propSaid(reads.p)}, which isn't there any more.`;
  }
  return null;
}

// ── what one does ──
const RULE_BY = (r) => `rule:${r.id}`;
const madeByRule = (x) => String(x?._cite?.by ?? "").startsWith("rule:");
const nameOf = (t, ont) => (ont.kinds[t.kind].own ? t.x[ont.kinds[t.kind].keyProp] : t.kind === "item" ? t.x.code ?? t.x.item : t.x._title);
/** A thing's own value as a box takes it. */
const asBox = (v) => (v == null ? "" : v === true ? "yes" : v === false ? "no" : String(v));

/** Each does its one thing to some things of one rule: { setup, lines } or { stop }. A line says what became of one thing. */
const ACT = {
  tell: (r, ts, { inputs }) => ({ setup: inputs.setup, lines: ts.map(() => ({ as: "told", who: r.do.who })) }),
  give(r, ts, { inputs, at, today, people, kept }) {
    const work = new Map(settle(inputs).work.filter((e) => fold(e.list) === fold(kept.name)).map((e) => [`${e.kind} ${e.key}`, e]));
    const due = r.do.days == null ? null : plusDays(today, r.do.days), rows = [], lines = [];
    for (const t of ts) {
      const e = work.get(`${t.kind} ${t.key}`);
      // whoever has it already, or a row marked done, is never moved by a rule
      if (e && !e.off && (e.who || e.state === "done")) { lines.push({ as: "left", why: e.who ? (e.who === r.do.who ? `was already with ${e.who_name}` : `stays with ${e.who_name}, who had it already`) : "was marked done already" }); continue; }
      rows.push({ kind: t.kind, key: t.key, at: e?.at ?? "" });
      lines.push({ as: "given", who: r.do.who, who_name: r.do.who_name, ...(due ? { due } : {}) });
    }
    if (!rows.length) return { setup: inputs.setup, lines };
    const w = workAnswer(inputs, { list: kept.name, rows, set: { who: r.do.who, ...(due ? { due } : {}) } }, { at, today, me: { id: RULE_BY(r), name: "A rule" }, seat: OWNER, people });
    return w.say ? { stop: w.say } : { setup: w.setup, lines };
  },
  set(r, ts, { inputs, ont, today }) {
    const { property, value } = r.do, own = ont.kinds[r.of].own, edits = [], lines = [], entered = own ? [...(inputs.setup?.entered?.[r.of] ?? [])] : null;
    const at = own ? new Map(entered.map((x, i) => [fold(x?.[ont.kinds[r.of].keyProp]), i])) : null;
    for (const t of ts) {
      if (t.kind !== r.of) { lines.push({ as: "left", why: "is not one of those" }); continue; }
      const c = checkAction("edit", { kind: t.kind, key: t.key }, { property, value }, ont);
      if (c.say) return { stop: `${cap(propSaid(property))} can't be set to “${value}” any more. ${cap(c.say.replace(/_/g, " "))}` };
      const w = applyAction(c.action, { day: today }), now = t.x[property] ?? null, to = c.action.args.value;
      if (now === to) { lines.push({ as: "left", why: `already says ${asBox(to)}` }); continue; }
      if (own) { const i = at.get(t.key); if (i == null) { lines.push({ as: "left", why: "is no longer kept" }); continue; } entered[i] = { ...entered[i], ...w.set.values }; }
      else edits.push(w.edit);
      lines.push({ as: "set", property, was: now, to, ...(t.x._edited && property in t.x._edited ? { mine: true } : {}) });
    }
    if (own) return { setup: { ...inputs.setup, entered: { ...inputs.setup.entered, [r.of]: entered } }, lines };
    const kept = edits.length ? keepEdits(inputs.setup?.edits, edits) : inputs.setup?.edits;
    return kept === null ? { stop: NO_ROOM } : { setup: { ...inputs.setup, ...(kept ? { edits: kept } : {}) }, lines };
  },
  add(r, ts, { inputs, ont, today }) {
    const { kind, fill } = r.do, def = ont.kinds[kind], added = [], lines = [], names = new Set(ont.things(kind).map((x) => x._key)), room = roomOf(ont);
    for (const t of ts) {
      // what a rule made never makes another, or two rules would go on for ever
      if (madeByRule(t.x)) { lines.push({ as: "left", why: "was made by a rule itself" }); continue; }
      const box = (f) => str(f.from === "name" ? nameOf(t, ont) : f.from === "both" ? `${f.v} ${nameOf(t, ont)}` : f.from === "prop" ? asBox(t.x[f.p]) : f.from === "days" ? plusDays(today, f.n) : f.v, 300);
      const given = Object.fromEntries(Object.entries(fill).map(([p, f]) => [p, box(f)]).filter(([, v]) => v));
      const first = given[def.keyProp] ?? "";
      for (let k = 2; first && names.has(fold(given[def.keyProp])); k++) given[def.keyProp] = `${first} (${k})`;
      if (added.length >= room) return { stop: "You have as many things of your own kept as Hubris holds. Write to us to keep more." };
      const c = checkEntry(kind, given, ont, { day: today });
      if (c.say) { lines.push({ as: "left", why: `couldn't be added: ${c.say.replace(/_/g, " ")}` }); continue; }
      const row = { ...c.entry.row, by: RULE_BY(r) }, key = fold(row[def.keyProp]);
      names.add(key); added.push(row);
      lines.push({ as: "added", kind2: kind, key2: key, name: row[def.keyProp], seal: sealOf(row) });
    }
    return { setup: { ...inputs.setup, entered: { ...(inputs.setup?.entered ?? {}), [kind]: [...(inputs.setup?.entered?.[kind] ?? []), ...added] } }, lines };
  },
};

/**
 * One rule, once, on these files: { rule, setup, lines, more, moved }. What it was set to do is done to each thing that is
 * new to it, at most MAX_RUN at a time; the rest stay new, and are done next time.
 */
function runRule(r, inputs, { at, today, people }) {
  const still = { rule: r, setup: inputs.setup, lines: [], more: r.more ?? 0, moved: false };
  const stop = (why) => ({ ...still, rule: { ...r, on: false, more: 0, stopped: { at, why } }, moved: true, stopped: why });
  // who is on the team can't be read just now: nothing is given or told on a guess
  if (["tell", "give"].includes(r.do.what) && r.do.who !== OWNER_ID && !Array.isArray(people)) return still;
  const why = whyNot(r, inputs, { people: Array.isArray(people) ? people : undefined });
  if (why) return stop(why);
  const m = matching(r, inputs);
  if (m.wait) return still;
  if (m.stop) return stop(m.stop);
  const kept = r.list ? homeOf(r, inputs) : null;
  if (kept && kept.name !== r.list.name) r = { ...r, list: { ...r.list, name: kept.name } };
  const s = since(r.seen, m);
  // the list asks something else now: who is on it moved with the list and not with the business
  if (kept && asksOf(kept) !== r.list.asks) return { ...still, rule: { ...r, list: { ...r.list, asks: asksOf(kept) }, seen: s.seen, more: 0, reset: at }, moved: true };
  const batch = s.news.slice(0, MAX_RUN), left = new Set(s.news.slice(MAX_RUN).map((t) => t.id));
  const same = s.seen.length === (r.seen ?? []).length && s.seen.every((id, i) => id === r.seen[i]);
  if (!batch.length) return { ...still, rule: same && !r.more ? r : { ...r, seen: s.seen, more: 0 }, more: 0, moved: !same || Boolean(r.more) };
  if (r.do.what === "set" || r.do.what === "add") {
    const again = new Map();
    for (const l of r.did ?? []) if ((l.as === "set" || l.as === "added") && !l.undone && dayNo(at) - dayNo(l.at) < 7) again.set(l.id, (again.get(l.id) ?? 0) + 1);
    const t = batch.find((x) => (again.get(x.id) ?? 0) >= ROUND);
    if (t) return stop(`It did the same thing to ${t.title} ${ROUND} times in a week, so it stopped before going round again. Another rule may be undoing it.`);
  }
  const d = ACT[r.do.what](r, batch, { inputs, ont: m.ont, at, today, people, kept });
  if (d.stop) return stop(d.stop);
  let no = r.no ?? 0;
  const lines = d.lines.map((l, i) => ({ no: ++no, at, id: batch[i].id, kind: batch[i].kind, key: batch[i].key, title: batch[i].title, ...l }));
  const did = lines.filter((l) => l.as !== "left").length;
  return { rule: { ...r, seen: s.seen.filter((id) => !left.has(id)), more: left.size, no, total: (r.total ?? 0) + did, did: [...(r.did ?? []), ...lines].slice(-MAX_DID) }, setup: d.setup, lines, more: left.size, moved: true };
}

/** What a run did, in a sentence, for whoever sees everything. */
function ranSaid(r, lines, more, inputs) {
  const did = lines.filter((l) => l.as !== "left"), what = did.length === 1 ? did[0].title : `${n(did.length)} things`;
  if (!did.length) return "";
  const done = { told: `${what} is on Today`, given: `${what} went to ${did[0].who_name}`, set: `${what} set`, added: did.length === 1 ? `${did[0].name} added` : `${n(did.length)} added` }[did[0].as];
  return `Your rule ${nameAs(r, inputs)}: ${did[0].as === "told" && did.length > 1 ? `${what} are on Today` : done}.${more ? ` ${n(more)} more follow within the hour.` : ""}`;
}
const keysOf = (lines) => lines.slice(0, 50).map((l) => ({ kind: l.kind, key: l.key }));

export function runRules(inputs, ctx) {
  const logs = [], said = [];
  let now = inputs, moved = false;
  for (const { id } of listOfRules(inputs?.setup)) {
    const r = listOfRules(now.setup).find((x) => x.id === id);
    if (!r?.on) continue;
    const d = runRule(r, now, ctx);
    if (!d.moved) continue;
    moved = true;
    now = { ...now, setup: { ...d.setup, rules: d.setup.rules.map((x) => (x.id === id ? d.rule : x)) } };
    if (d.stopped) logs.push({ what: "rule_stopped", detail: { rule: id, name: r.name, why: d.stopped } });
    else if (d.lines.length) { const did = d.lines.filter((l) => l.as !== "left"); logs.push({ what: "rule_ran", detail: { rule: id, name: r.name, does: r.do.what, did: did.length, left: d.lines.length - did.length, more: d.more, things: keysOf(did) } }); }
    const s = ranSaid(r, d.lines, d.more, inputs);
    if (s) said.push(s);
  }
  return { setup: now.setup, moved, logs, said: said.join(" ") };
}

export async function keepRules({ store, clientId, inputs, at, trigger = "catch_up" }) {
  let now = inputs;
  if (!listOfRules(now?.setup).some((r) => r.on)) return { inputs, said: "" };
  const people = await store.people?.(clientId) ?? null;
  for (let tries = 0; tries < 4; tries++) {
    const r = runRules(now, { at, today: localNow(new Date(at), zone(now.setup)).date, people });
    if (!r.moved) return { inputs: now, said: "" };
    // kept only on the setup it was worked out from: a thing acted on by another pass meanwhile is seen by then
    if (await store.swapInput(clientId, "setup", { rows: r.setup, at, was: now.setupAt })) {
      for (const l of r.logs) await store.log({ client_id: clientId, at, trigger, ...l });
      return { inputs: await store.inputs(clientId), said: r.said };
    }
    now = await store.inputs(clientId);
  }
  return { inputs: now, said: "" };
}

// ── in words ──
const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const dayShort = (iso) => `${MONTH[+iso.slice(5, 7) - 1]} ${+iso.slice(8, 10)}`;
export function valueSaid(v, f) {
  if (v == null || v === "") return "nothing";
  if (typeof v === "boolean") return v ? "yes" : "no";
  if (typeof v === "number") return f?.unit === "$" ? `$${v.toLocaleString("en-US", { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 })}` : `${v.toLocaleString("en-US")}${f?.unit === "%" ? "%" : ""}`;
  return /^\d{4}-\d{2}-\d{2}$/.test(v) ? `${dayShort(v)}, ${v.slice(0, 4)}` : String(v);
}
function condSaid(w, f) {
  if (f?.type === "yes/no" && w.op === "=") return `${propSaid(w.property)} is ${w.value ? "yes" : "no"}`;
  const op = (OPS[f?.type] ?? OPS.text).find(([k]) => k === w.op)?.[1] ?? w.op;
  return `${propSaid(w.property)} ${op}${NO_VALUE.has(w.op) ? "" : ` ${valueSaid(w.value, f)}`}`;
}
const condsSaid = (r, map) => r.where.map((w) => condSaid(w, map.propertiesOf(r.of)[w.property])).join(" and ");
/** The conditions of a list made for a rule, so the rule still says them in the owner's words, as the list stands now. */
export function plainly(r, inputs, map) {
  const t = r.list?.auto && homeOf(r, inputs)?.tool;
  return t && Object.hasOwn(map.kinds, t.of) && (t.where ?? []).every((w) => w.property && Object.hasOwn(map.propertiesOf(t.of), w.property) && (w.value === undefined || typeof w.value !== "object")) ? { ...r, of: t.of, where: t.where ?? [], list: null } : r.list ? { ...r, list: { ...r.list, said: listAs(r, inputs) } } : r;
}
/** A rule in one sentence, for the person looking. */
export function ruleSaid(r, map, me = null) {
  const def = Object.hasOwn(map.kinds, r.of ?? "") ? map.kinds[r.of] : null, d = r.do;
  const when = r.list ? `When something new comes onto ${r.list.said ?? r.list.name}` : !def ? "When something it watched came up" : r.where.length ? `When ${an(def.name.toLowerCase())}'s ${condsSaid(r, map)}` : `When there is a new ${def.name.toLowerCase()}`;
  const who = d.who === me?.id ? "you" : d.who_name ?? "the owner";
  const what = d.what === "tell" ? `tell ${who} on Today` : d.what === "give" ? `give it to ${who}${d.days == null ? "" : `, due ${d.days === 0 ? "that day" : `${count(d.days, "day", "days")} later`}`}`
    : d.what === "set" ? `set its ${propSaid(d.property)} to ${valueSaid(d.value, def?.fields?.[d.property])}` : `add ${an((map.kinds[d.kind]?.name ?? d.one ?? "thing").toLowerCase())}`;
  return `${when}, ${what}.`;
}

// ── the form ──
const EMPTY = { name: "", about: "", where: [], what: "tell", who: "", days: "", property: "", value: "", kind: "", fill: {}, now: false };
export const FROM = [["", "Leave empty"], ["both", "My words, then its name"], ["name", "Its name"], ["prop", "Copied from it"], ["days", "Days from then"], ["text", "What I type"]];
/** What may fill one property of an own kind: words take anything, a number a number, a day a day. */
export function fillsOf(map, kind, p, of) {
  const def = map.kinds[kind], f = def.fields[p], link = map.links[`${kind}__${p}`]?.to ?? null, theirs = of && map.kinds[of] ? Object.entries(map.propertiesOf(of)) : [];
  const like = theirs.filter(([, g]) => (f.type === "text" ? !link || g.type === "text" : g.type === f.type)).map(([q]) => q), choices = def.choices?.[p];
  const ways = f.type === "date" ? ["", "days", "prop", "text"] : f.type !== "text" || choices ? ["", "text", ...(like.length ? ["prop"] : [])] : link ? ["", ...(link === of ? ["name"] : []), "prop", "text"] : ["", "both", "name", "prop", "text"];
  return { ways: ways.filter((w) => !(p === def.keyProp && w === "") && (w !== "prop" || like.length)), like };
}
/** The kind of thing a list's rows are, or null where they are not one kind. */
function kindOfList(kept, inputs) {
  const t = toolOf(kept, inputs);
  if (t) return t.of;
  const ks = new Set((listRows(kept, inputs)?.rows ?? []).map((x) => x.kind));
  return ks.size === 1 ? [...ks][0] : null;
}
/** The lists a rule can sit on: those whose rows are things. */
export const listsFor = (inputs) => namedLists(inputs.own).filter((o) => { const on = listRows(o, inputs); return on != null; });

/** Whatever was sent, held to the shape of the form and to what this business has. */
export function tidyRule(asked, inputs, map, { people = null, me } = {}) {
  const a = asked && typeof asked === "object" ? asked : {}, about = str(a.about, 80), f = { ...EMPTY, name: str(a.name, 60), about: "", now: a.now === true };
  const kept = about.startsWith("l:") ? listsFor(inputs).find((o) => fold(o.name) === fold(about.slice(2))) ?? null : null;
  const of = kept ? kindOfList(kept, inputs) : about.startsWith("k:") && Object.hasOwn(map.kinds, about.slice(2)) ? about.slice(2) : null;
  if (kept) f.about = `l:${kept.name}`; else if (of) f.about = `k:${of}`;
  if (of && !kept) f.where = (Array.isArray(a.where) ? a.where : []).filter((c) => c && typeof c === "object").slice(0, 6).map((c) => condTidy(c, map.propertiesOf(of)));
  const sets = of ? settable(map, of) : [], kinds = Object.keys(map.kinds).filter((k) => map.kinds[k].own);
  f.can = DOES.filter((w) => (w === "set" ? sets.length : w === "add" ? kinds.length : true));
  f.what = f.can.includes(str(a.what)) ? str(a.what) : "tell";
  f.who = str(a.who, 80); if (f.who === "me" || !f.who) f.who = f.what === "tell" ? me?.id ?? OWNER_ID : "";
  if (f.who && f.who !== OWNER_ID && f.who !== me?.id && !(people ?? []).some((p) => p.id === f.who)) f.who = "";
  f.days = str(a.days, 6);
  f.property = sets.includes(str(a.property)) ? str(a.property) : "";
  f.value = f.property ? str(a.value, 120) : "";
  f.kind = kinds.includes(str(a.kind)) ? str(a.kind) : f.what === "add" && kinds.length === 1 ? kinds[0] : "";
  if (f.kind) for (const p of Object.keys(map.kinds[f.kind].fields)) {
    const { ways, like } = fillsOf(map, f.kind, p, of), g = a.fill && typeof a.fill === "object" && Object.hasOwn(a.fill, p) && a.fill[p] && typeof a.fill[p] === "object" ? a.fill[p] : null;
    const first = map.links[`${f.kind}__${p}`]?.to === of && of ? "name" : p === map.kinds[f.kind].keyProp ? (ways.includes("both") ? "both" : ways[0]) : ways.includes("") ? "" : ways[0];
    const from = g && ways.includes(str(g.from)) ? str(g.from) : first, was = g && str(g.from) === from;
    f.fill[p] = { from, v: from === "text" || from === "both" ? (g && (was || from === "text") ? str(g.v, 300) : from === "both" ? `${map.kinds[f.kind].name}:` : "") : from === "days" ? str(g?.v, 6) : from === "prop" && like.includes(str(g?.v)) ? str(g.v) : "" };
  }
  return { form: f, of, kept };
}
const wholeDays = (v, what) => { const x = Number(str(v)); return /^\d{1,3}$/.test(str(v)) && x <= 365 ? x : say(`${what} needs a whole number of days, up to 365.`); };

/** The boxes as a rule, and the lists with the one a gift needs: { rule, own, made } or a Say. */
function ruleOf({ form: f, of, kept }, inputs, map, { people, me, seat, at, was = null, keeps = false }) {
  if (!f.about) say("Choose what it watches first.");
  const props = of ? map.propertiesOf(of) : {}, def = of ? map.kinds[of] : null, where = kept ? [] : f.where.map((c) => condSpec(c, props));
  const many = kept ? kept.name : def.plural, d = { what: f.what };
  if (f.what === "tell" || f.what === "give") {
    const p = !f.who ? say(f.what === "give" ? "Choose who gets it." : "Choose who it tells.") : f.who === me.id ? { id: me.id, name: me.name ?? "you", seat } : personOf(f.who, people);
    Object.assign(d, { who: p.id, who_name: p.id === OWNER_ID ? (me.id === OWNER_ID && me.name) || "the owner" : p.name });
    if (f.what === "give" && f.days !== "") d.days = wholeDays(f.days, "When it is due");
  }
  if (f.what === "set") {
    if (!f.property) say("Choose what it sets.");
    if (!f.value) say(`Say what ${propSaid(f.property)} becomes.`);
    Object.assign(d, { property: f.property, value: f.value });
  }
  if (f.what === "add") {
    if (!f.kind) say("Choose what it adds.");
    const k = map.kinds[f.kind];
    Object.assign(d, { kind: f.kind, called: k.plural, one: k.name, fill: Object.fromEntries(Object.entries(f.fill).filter(([, x]) => x.from).map(([p, x]) => [p, x.from === "prop" ? { from: "prop", p: x.v || say(`Choose what ${propSaid(p)} is copied from.`) } : x.from === "days" ? { from: "days", n: wholeDays(x.v, cap(propSaid(p))) } : x.from === "name" ? { from: "name" } : { from: x.from, v: x.v || say(`Say what goes in ${propSaid(p)}, or leave it empty.`) }])) });
  }
  const rule = { id: was?.id ?? null, name: "", of, called: def?.plural ?? null, where, list: kept ? { name: kept.name, made: kept.made_at ?? null, asks: asksOf(kept) } : null, do: d };
  const auto = kept ? `${f.what === "give" ? `${d.who_name} gets` : "New on"} ${kept.name}` : f.what === "give" ? `${many} for ${d.who_name}` : f.what === "add" ? `${map.kinds[d.kind].name} for ${many.toLowerCase()}` : f.what === "set" ? `${many}: set ${propSaid(d.property)}` : where.length ? `${many} where ${condsSaid(rule, map)}` : `New ${many.toLowerCase()}`;
  const names = new Set(listOfRules(inputs.setup).filter((x) => x.id !== was?.id).map((x) => fold(x.name)));
  if (f.name && names.has(fold(f.name))) say(`You already have a rule called ${f.name}. Give this one another name.`);
  rule.name = f.name || auto.slice(0, 60).trim();
  for (let k = 2; names.has(fold(rule.name)); k++) rule.name = `${auto.slice(0, 56).trim()} ${k}`;
  if (f.what !== "give" || kept) return { rule, own: null };
  // a row is given on a list, so whoever gets it has one screen to open: one with these conditions, in Hubris
  const boxes = { ...firstForm(of, mapOf(inputs, asOfOf(inputs)), map), charts: [], asked: `${cap(condsSaid(rule, map) || many)}`.slice(0, 300), every: "0", where: f.where };
  for (let k = 1; k < 20; k++) {
    const name = k === 1 ? rule.name : `${rule.name.slice(0, 56)} ${k}`, twin = namedLists(inputs.own).find((o) => fold(o.name) === fold(name));
    const s = shapeAnswer({ ...inputs, own: (inputs.own ?? []).filter((o) => o !== twin) }, { do: "keep", form: { ...boxes, name } }, { at, seat });
    if (s.say) say(s.say);
    const list = s.list.find((o) => o.name === s.name);
    if (twin && asksOf(twin) !== asksOf(list)) { if (f.name && keeps) say(`You already have a list called ${quoted(twin)}. Give this rule another name.`); continue; }
    const at_ = twin ?? list;
    rule.name = name;
    rule.where = [];
    rule.list = { name: at_.name, made: at_.made_at ?? null, asks: asksOf(at_), auto: true };
        return { rule, own: { list: twin ? null : s.list, log: s.log, where } };
  }
  return say("Give it a name of its own.");
}

/** A kept rule's boxes, as the form opens with them. */
export function formOfRule(r, condForm, map) {
  const d = r.do, props = map.kinds[r.of] ? map.propertiesOf(r.of) : {};
  return { ...EMPTY, name: r.name, about: r.list ? `l:${r.list.name}` : `k:${r.of}`, where: r.where.map((w) => condForm(w, props)).filter(Boolean), what: d.what, who: d.who ?? "", days: d.days == null ? "" : String(d.days), property: d.property ?? "", value: asBox(d.value), kind: d.kind ?? "",
    fill: Object.fromEntries(Object.keys(map.kinds[d.kind]?.fields ?? {}).map((p) => { const f = d.fill?.[p]; return [p, f ? { from: f.from, v: f.from === "prop" ? f.p : f.from === "days" ? String(f.n) : f.v ?? "" } : { from: "", v: "" }]; })) };
}

/**
 * How often it would have acted: the files as they stood at the end of each week of the last 90 days, one after another.
 * { days, weeks: [{ to, n }], total } or { none } (why it can't be told).
 */
export function lookBack(r, inputs, map) {
  const asOf = asOfOf(inputs), kept = r.list ? homeOf(r, inputs) : null, of = r.of;
  const kindSaid = of && map.kinds[of] ? map.kinds[of].plural.toLowerCase() : "these";
  if (of && map.kinds[of]?.entered) return { none: `What you enter on ${kindSaid} carries no dates of when it changed, so I can't say how often this would have happened.` };
  const first = [...(inputs.rows ?? []).map((x) => x.when), ...(inputs.bills ?? []).map((x) => x.when), ...(inputs.pos ?? []).map((x) => x.ordered)].reduce((m, d) => (d && (!m || d < m) ? d : m), "");
  if (!first || dayNo(asOf) - dayNo(first) < 14) return { none: "Your files cover too few days yet to say how often this would have happened." };
  const lines = (inputs.rows?.length ?? 0) + (inputs.bills?.length ?? 0), step = lines > 120000 ? 30 : lines > 40000 ? 14 : 7;
  const from = Math.max(dayNo(asOf) - LOOK_BACK, dayNo(first)), days = [], isoOf = (d) => new Date(d * DAY).toISOString().slice(0, 10);
  for (let d = dayNo(asOf); d > from; d -= step) days.unshift(isoOf(d));
  const at = (day) => { const then = day === asOf ? inputs : { ...cutAt(inputs, day) }; return kept ? matching(r, then) : matching(r, then, day === asOf ? null : ontologyOf(inputs, day)); };
  let seen = [];
  const start = at(isoOf(from));
  if (start.things) seen = start.things.map((t) => t.id);
  const weeks = [];
  for (const day of days) {
    const m = at(day);
    if (!m.things) { weeks.push({ to: day, n: 0 }); continue; }
    const s = since(seen, m);
    seen = s.seen; weeks.push({ to: day, n: s.news.length });
  }
  return { days: dayNo(asOf) - from, step, weeks, total: weeks.reduce((t, w) => t + w.n, 0) };
}

// ── what the owner asks ──
const LOST = "That rule isn't here any more.";
export function ruleAnswer(inputs, asked, ctx) {
  const { at, today, me, seat, people = null, draw = null, soft = null } = ctx;
  if (!seat?.full) return { say: NOT_YOURS };
  if (!asOfOf(inputs)) return { say: "Send your invoices first." };
  const setup = inputs.setup ?? {}, map = mapShape(setup), rules = listOfRules(setup), what = str(asked?.do), id = str(asked?.id, 40);
  const was = id ? rules.find((r) => r.id === id) ?? null : null;
  if (id && !was) return { say: LOST };
  const put = (r, s = setup) => ({ ...s, rules: listOfRules(s).map((x) => (x.id === r.id ? r : x)) });
  if (what === "look" || what === "keep") {
    // what it did since does not matter; what it says does
    if (was && asked.seal !== ruleSeal(was)) return { say: `${nameAs(was, inputs)} was changed since you opened this. Open it again to see it as it is now.` };
    const t = tidyRule(asked.form, inputs, map, { people, me }), drawn = (more) => (draw ? { form: draw.form(t, { map, inputs, people, me, was, soft, ...more }) } : { tidy: t });
    try {
      const { rule, own } = ruleOf(t, inputs, map, { people, me, seat, at, was, keeps: what === "keep" }), on = own?.list ? { ...inputs, own: own.list } : inputs;
      const why = whyNot(rule, on, { people: people ?? [] });
      if (why) say(rule.do.who && saysFigure(rule.name) && /role doesn't open/.test(why) ? `${why} A name with a figure in it is hidden from them too: call it something like ${map.kinds[rule.of]?.plural ?? "These"} for ${rule.do.who_name}.` : why);
      const m = matching(rule, on);
      if (m.stop) say(m.stop);
      // what it would do to all that match now, worked out by the same code that will do it
      const all = m.things ? runRule({ ...rule, on: true, seen: [], did: [], no: 0 }, on, { at, today, people: people ?? [] }) : null;
      if (all?.stopped) say(all.stopped);
      if (what === "look") return { ...drawn({ matches: m.things?.length ?? 0 }), rule, own: Boolean(own?.list), now: { things: m.things ?? [], wait: m.wait ?? null, lines: all?.lines ?? [], more: all?.more ?? 0 }, ...(draw ? { preview: draw.preview({ rule: plainly(rule, { ...on, setup: { ...on.setup } }, map), map, m, all, own, back: lookBack(rule, on, map), me, ont: m.ont }) } : { back: lookBack(rule, on, map) }) };
      if (!was && rules.length >= MAX_RULES) say(`You have ${MAX_RULES} rules, which is as many as Hubris keeps. Take one out first.`);
      const same = was && ruleAsks(was) === ruleAsks(rule);
      const seen = t.form.now ? [] : same ? was.seen : (m.things ?? []).map((x) => x.id);
      const next = { ...rule, id: was?.id ?? `r${1 + rules.reduce((k, r) => Math.max(k, Number(/^r(\d+)$/.exec(r.id)?.[1] ?? 0)), setup.rules_no ?? 0)}`, on: true, made_at: was?.made_at ?? at, by: me.id, seen, more: 0, no: was?.no ?? 0, total: was?.total ?? 0, did: was?.did ?? [] };
      let after = { ...setup, rules_no: Math.max(setup.rules_no ?? 0, Number(next.id.slice(1))), rules: was ? rules.map((r) => (r.id === id ? next : r)) : [...rules, next] };
      const logs = [{ what: "rule_kept", detail: { rule: next.id, name: next.name, does: next.do.what, changed: Boolean(was) } }];
      let ran = "";
      if (t.form.now) { const d = runRule(next, { ...on, setup: after }, { at, today, people: people ?? [] }); if (d.stopped) say(d.stopped); after = put(d.rule, d.setup); ran = ranSaid(next, d.lines, d.more, on); if (d.lines.length) logs.push({ what: "rule_ran", detail: { rule: next.id, name: next.name, does: next.do.what, did: d.lines.filter((l) => l.as !== "left").length, more: d.more, things: keysOf(d.lines) } }); }
      return { setup: after, ...(own?.list ? { own: own.list, ownLog: own.log } : {}), logs, id: next.id, said: `${nameAs(next, on)} is on.${ran ? ` ${ran}` : ` It starts with the next new one.`}` };
    } catch (e) {
      if (!(e instanceof Say) && !(e instanceof TooMuch)) throw e;
      return what === "keep" ? { say: e.message } : { ...drawn({}), say: e.message };
    }
  }
  if (!was) return { say: LOST };
  const done = (r, said, log) => ({ setup: put(r), logs: [log], id, said });
  if (what === "off") return was.on ? done({ ...was, on: false, more: 0 }, `${nameAs(was, inputs)} is off. What it did stays.`, { what: "rule_switched", detail: { rule: id, name: was.name, on: false } }) : { say: "It is off already." };
  if (what === "on") {
    if (was.on) return { say: "It is on already." };
    const why = whyNot(was, inputs, { people: people ?? [] }), m = why ? null : matching(was, inputs);
    if (why || m.stop) return { say: `${why ?? m.stop} Change the rule first.` };
    const { stopped: _s, ...rest } = was, kept = was.list ? homeOf(was, inputs) : null;
    const r = { ...rest, on: true, more: 0, seen: (m.things ?? []).map((t) => t.id), ...(kept ? { list: { name: kept.name, made: kept.made_at ?? null, asks: asksOf(kept) } } : {}) };
    return done(r, `${nameAs(was, inputs)} is on. ${m.things?.length ? `The ${n(m.things.length)} that match now count as seen.` : "Nothing matches now."}`, { what: "rule_switched", detail: { rule: id, name: was.name, on: true } });
  }
  if (what === "drop") return { setup: { ...setup, rules: rules.filter((r) => r.id !== id) }, logs: [{ what: "rule_dropped", detail: { rule: id, name: was.name, does: was.do.what } }], id: null, said: `Taken out: ${nameAs(was, inputs)}. What it did stays.` };
  if (what === "undo") return undo(was, inputs, asked, ctx);
  return { say: "Not here." };
}
const ruleAsks = (r) => sealOf([r.of, r.where, r.list ? [r.list.name, r.list.asks] : null]);
export const ruleSeal = (r) => sealOf([r.name, r.of, r.where, r.list, r.do]);

/** One line of what it did, or everything of one run, put back where nothing was changed since. */
function undo(r, inputs, asked, { at, today, me, seat, people }) {
  const want = (r.did ?? []).filter((l) => canUndo(l) && (Number.isInteger(asked.no) ? l.no === asked.no : typeof asked.run === "string" && l.at === asked.run));
  if (!want.length) return { say: "There is nothing left to undo there." };
  const done = new Set(), stays = [], keep = (l, why) => stays.push(`${l.title} ${why}`);
  let setup = inputs.setup;
  const ont = mapOf(inputs, asOfOf(inputs)), kept = r.list ? homeOf(r, inputs) : null;
  const given = want.filter((l) => l.as === "given");
  for (const l of want) if (l.as === "told") done.add(l.no);
  if (given.length) {
    const on = new Set((kept ? listRows(kept, inputs)?.rows ?? [] : []).map((x) => `${x.kind} ${x.key}`)), work = settle(inputs).work, rows = [], theirs = [];
    for (const l of given) {
      const e = kept && work.find((x) => fold(x.list) === fold(kept.name) && x.kind === l.kind && x.key === l.key);
      if (!e || !on.has(`${l.kind} ${l.key}`)) keep(l, "has left the list since"); else if (e.at !== l.at) keep(l, "was changed since, so it stays as it is"); else { rows.push({ kind: l.kind, key: l.key, at: e.at }); theirs.push(l); }
    }
    if (rows.length) {
      const w = workAnswer(inputs, { list: kept.name, rows, set: { who: "", due: "" } }, { at, today, me, seat, people });
      if (w.say) return { say: w.say };
      setup = w.setup; for (const l of theirs) done.add(l.no);
    }
  }
  for (const l of want.filter((x) => x.as === "set")) {
    const x = Object.hasOwn(ont.kinds, l.kind) ? ont.get(l.kind, l.key) : null, own = ont.kinds[l.kind]?.own;
    if (!x) { keep(l, "isn't in the business any more"); continue; }
    if ((x[l.property] ?? null) !== l.to) { keep(l, "was changed since, so it stays as it is"); continue; }
    if (own) setup = { ...setup, entered: { ...setup.entered, [l.kind]: setup.entered[l.kind].map((row) => { if (fold(row?.[ont.kinds[l.kind].keyProp]) !== x._key) return row; const { [l.property]: _v, ...rest } = row; return l.was == null ? rest : { ...rest, [l.property]: l.was }; }) } };
    else { const left = (setup.edits ?? []).filter((e) => !(e?.kind === l.kind && fold(e.key) === fold(x._key) && e.property === l.property)); setup = { ...setup, edits: l.mine && l.was != null ? [...left, { kind: l.kind, key: x._key, property: l.property, value: l.was, day: today }] : left }; }
    done.add(l.no);
  }
  for (const l of want.filter((x) => x.as === "added")) {
    const key = ont.kinds[l.kind2]?.keyProp, list = setup.entered?.[l.kind2] ?? [], row = key && list.find((x) => fold(x?.[key]) === l.key2);
    if (!row) { keep(l, `: ${l.name} is gone already`); continue; }
    if (sealOf(row) !== l.seal) { keep(l, `: ${l.name} was changed since, so it stays`); continue; }
    setup = { ...setup, entered: { ...setup.entered, [l.kind2]: list.filter((x) => x !== row) } };
    done.add(l.no);
  }
  if (!done.size) return { say: `Nothing was undone. ${stays.slice(0, 3).join(". ").replace(/ :/g, ":")}.` };
  // what was undone stays seen, so the rule does not do it straight over again
  const ids = want.filter((l) => done.has(l.no)).map((l) => l.id), next = { ...r, seen: [...new Set([...(r.seen ?? []), ...ids])], did: r.did.map((l) => (done.has(l.no) ? { ...l, undone: at } : l)) };
  return { setup: { ...setup, rules: listOfRules(setup).map((x) => (x.id === r.id ? next : x)) }, id: r.id, logs: [{ what: "rule_undone", detail: { rule: r.id, name: r.name, did: done.size, things: keysOf(want.filter((l) => done.has(l.no))) } }],
    said: `Undone: ${done.size === 1 ? want.find((l) => done.has(l.no)).title : `${n(done.size)} of them`}.${stays.length ? ` ${stays.slice(0, 3).join(". ").replace(/ :/g, ":")}.` : ""}` };
}
export const canUndo = (l) => l.as !== "left" && !l.undone;

// ── what people see of it ──
const ruleHref = (id) => `#business?rule=${encodeURIComponent(id)}`;
const thingHref = (kind, key) => `#business?${new URLSearchParams({ thing: kind, key })}`;

/** Built's part (the owner's and a full manager's) and Today's: what a rule told this person in the last week, and what stopped. */
export function rulesView(inputs, { me, seat, today, ont = null }) {
  const rules = listOfRules(inputs?.setup);
  if (!rules.length || !asOfOf(inputs)) return null;
  const map = mapShape(inputs.setup), whole = seat.costs && seat.prices, tz = zone(inputs.setup), dayOf = (iso) => localNow(new Date(iso), tz).date, recent = (iso) => dayNo(today) - dayNo(dayOf(iso)) < NEWS_DAYS;
  const mine = rules.map((r) => ({ r, lines: (r.did ?? []).filter((l) => l.as === "told" && !l.undone && l.who === me.id && recent(l.at)) })).filter((x) => x.lines.length);
  const eyes = mine.length ? ont ?? veil(mapOf(inputs, asOfOf(inputs)), seat) : null, told = [];
  for (const { r, lines } of mine) {
    // the list or the property may be gone since: whoever sees everything still reads what it told
    if (!whole && (whyNot(r, inputs, { map }) || !maySee(r, inputs, seat, eyes))) continue;
    const rows = [...lines].reverse().map((l) => {
      const x = Object.hasOwn(eyes.kinds, l.kind) ? eyes.get(l.kind, l.key) : null, title = x ? called(x._title, x[whoseOf(l.kind, eyes)]) : whole ? l.title : "One that is no longer in the files";
      // a line of a file may be another line by now: what was told keeps its words, and leads nowhere
      const moved = x && whole && title !== l.title && Object.hasOwn(SAID, l.kind);
      const w = x && !moved ? r.where.find((c) => !eyes.hides?.(l.kind, c.property, x) && x[c.property] != null && typeof x[c.property] !== "boolean") : null;
      return { no: l.no, kind: l.kind, title: moved ? l.title : title, day: dayShort(dayOf(l.at)), at: dayOf(l.at), href: x && !moved ? thingHref(l.kind, x._key) : null, fact: w ? `${cap(propSaid(w.property))}: ${valueSaid(x[w.property], eyes.propertiesOf(l.kind)[w.property])}` : "" };
    });
    told.push({ id: r.id, name: nameAs(r, inputs), href: seat.full ? ruleHref(r.id) : null, total: rows.length, rows: rows.slice(0, 6) });
  }
  if (!seat.full) return told.length ? { all: [], told, stopped: [] } : null;
  const all = rules.map((r) => { const why = r.stopped?.why ?? (r.on ? whyNot(r, inputs, { map }) : null), last = (r.did ?? []).filter((l) => l.as !== "left").at(-1); return { id: r.id, name: nameAs(r, inputs), href: ruleHref(r.id), said: ruleSaid(plainly(r, inputs, map), map, me), on: Boolean(r.on) && !why, why: why ?? null, total: r.total ?? 0, last: last ? dayShort(dayOf(last.at)) : null, more: r.more ?? 0 }; });
  return { all, told, stopped: rules.filter((r) => r.stopped && recent(r.stopped.at)).map((r) => ({ name: nameAs(r, inputs), why: r.stopped.why, href: ruleHref(r.id) })) };
}
/** One rule, with the lines of what it did newest first, by run. */
export function ruleNow(inputs, id, { me, today, people }) {
  const r = listOfRules(inputs?.setup).find((x) => x.id === id);
  if (!r) return null;
  const map = mapShape(inputs.setup), tz = zone(inputs.setup), why = r.stopped?.why ?? (r.on ? whyNot(r, inputs, { map, people: people ?? undefined }) : null), m = why ? null : matching(r, inputs);
  const runs = new Map();
  for (const l of [...(r.did ?? [])].reverse()) (runs.get(l.at) ?? runs.set(l.at, []).get(l.at)).push(l);
  return { r, name: nameAs(r, inputs), list: r.list ? listAs(r, inputs) : null, map, today, why, said: ruleSaid(plainly(r, inputs, map), map, me), waits: m?.wait ?? null, stops: m?.stop ?? null, matches: m?.things?.length ?? null, runs: [...runs].map(([at, lines]) => ({ at, day: dayShort(localNow(new Date(at), tz).date), lines })) };
}
