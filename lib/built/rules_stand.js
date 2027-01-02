/**
 * Whether a rule can still hold what it says, once something it looks at has changed (docs/build/BUILDER.md, section 2), and what each one does in Hubricon's
 * own words. A rule may look at what another piece keeps, and that piece's next version may call a choice something else, or drop it, and the rule would be
 * quiet from then on with nobody told. So every version that goes on or comes back is set beside the rules of all that is on. Pure.
 *
 *   valueOdd(field, condition)          why no value of this property could ever meet it as it is written, or null
 *   rulesBeside({ map, next, now, others })    others: { [piece]: manifest } that are on. -> { carried: { [piece]: { rules, today } }, news, breaks, quiet }
 *        next: what goes on, now: what it takes the place of. A choice that is called something else is called that in the rule too (carried). breaks: a rule nothing
 *        could meet any more, which stops it going on. quiet: what another piece shows, or says on Today, that would be empty from then on
 *   ownRules({ map, next, others })     the rules of what comes back itself, carried and set beside what is on -> { rules, breaks }
 *   rulesOff({ map, manifest, others }) -> Map(say -> why) of its rules that can't hold as things stand
 *   ruleDoes(rule, { map, manifests })  "any cut where the test sheet of its coil is empty", from its conditions and from nothing its writer says
 */
import { dayIs, daySays } from "./day_said.js";
import { fold } from "../ontology.js";
import { STAMPS, builtKinds, called, isMoney, isTotal, signFields, theOne } from "./manifest.js";
import { inQuotes, valueSaid } from "./remind.js";
import { keptSaid } from "./amount.js";
import { dayOf } from "./where.js";

const own = (o, k) => typeof k === "string" && Object.hasOwn(o ?? {}, k), isObject = (x) => x !== null && typeof x === "object" && !Array.isArray(x);
const list = (xs, last = "and") => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} ${last} ${xs.at(-1)}` : xs[0] ?? ""), low = (s) => String(s).toLowerCase();

/** Every kind there is with these on: its fields, the stamps of a kept one too, and what its links lead to. */
function worldOf(map, manifests) {
  const built = builtKinds(manifests); return (k) => (own(built, k) ? { ...built[k], fields: { ...built[k].fields, ...STAMPS, ...signFields(built[k]) } } : own(map.kinds, k) ? { name: map.kinds[k].name, plural: map.kinds[k].plural, fields: map.propertiesOf(k), links: {} } : null);
}

export function valueOdd(f, c) {
  if (["empty", "filled"].includes(c.op) || isObject(c.value)) return null;
  const all = c.op === "in" ? c.value : [c.value], q = (v) => (typeof v === "string" ? JSON.stringify(v) : String(v)), odd = (v) => {
    if (f.type === "number") return typeof v === "number" ? null : `it is a number, and ${q(v)} isn't one`;
    if (f.type === "yes/no") return typeof v === "boolean" ? null : `it is yes or no, so its value is true or false, and not ${q(v)}`;
    if (f.type === "date") return c.op === "contains" || dayOf(v, "2026-01-01") ? null : `it is a day, and ${q(v)} isn't one`;
    if (f.type === "time") return typeof v === "string" ? null : `it is a time, and ${q(v)} isn't one`;
    if (typeof v !== "string") return `it is words, and ${q(v)} isn't`;
    if (!f.choices) return null;
    return (c.op === "contains" ? f.choices.some((x) => fold(x).includes(fold(v))) : f.choices.some((x) => fold(x) === fold(v))) ? null : `it can never be ${q(v)}: its choices are ${f.choices.map((x) => q(x)).join(", ")}`;
  };
  return all.map(odd).find(Boolean) ?? null;
}

/** Each condition of a rule with the kind and property it looks at: over a link, in a total, and in what a total is held against. */
function places(r, kindOf) {
  const out = [], one = (k, at, c = null) => { const [l, p] = String(at).split("."); if (p === undefined) out.push({ k, p: l, c }); else { const to = kindOf(k)?.links?.[l]; out.push({ k, p: l, c: null }); out.push({ k: to ?? null, p, c }); } };
  for (const c of r.never) if (isTotal(c)) { out.push({ k: c.kind, p: c.by, c: null }); if (c.sum) out.push({ k: c.kind, p: c.sum, c: null, sum: true }); for (const w of c.where ?? []) { one(c.kind, w.property, w); if (isObject(w.value)) one(c.kind, w.value.property); } if (isObject(c.value)) one(r.kind, c.value.property); } else { one(r.kind, c.property, c); if (isObject(c.value)) one(r.kind, c.value.property); }
  return out;
}
/** Why it can't hold: the first thing it looks at that isn't there, or can't be what it says. */
function offOf(r, kindOf, had = kindOf) {
  for (const { k, p, c, sum } of places(r, kindOf)) {
    const def = k && kindOf(k); if (!def) return { k, says: `it looks at ${k ? `${low(k.replace(/_/g, " "))}s` : "something"} that nothing keeps any more` };
    const f = own(def.fields, p) ? def.fields[p] : null, at = `${theOne(own(def.fields, p) ? def : had(k) ?? def, p)} of ${low(def.plural)}`; if (!f) return { k, p, says: `it looks at ${at}, which isn't kept any more` };
    if (sum && f.type !== "number") return { k, p, says: `it adds up ${at}, which isn't a number any more` };
    const s = c && valueOdd(f, c); if (s) return { k, p, choice: true, says: `it looks at ${at}, and ${s}` };
  }
  return null;
}
/** What a choice is called in `to` that was `v`: by what a version says it renamed, going on or coming back. */
function renamedTo(v, { next, now, kept = [] }, k, p) {
  const f = next?.[k]?.[p], g = now?.[k]?.[p]; if (!f?.choices || typeof v !== "string") return v; const has = (x) => f.choices.find((y) => fold(y) === fold(x)); if (has(v) !== undefined) return v;
  const on = Object.entries(f.renamed ?? {}).find(([a]) => fold(a) === fold(v)); if (on) return on[1];
  const was = kept.find((x) => x.at === `${k}.${p}` && fold(x.to) === fold(v) && has(x.from) !== undefined); if (was) return was.from;
  const back = Object.entries(g?.renamed ?? {}).filter(([a, b]) => fold(b) === fold(v) && has(a) !== undefined); return back.length === 1 ? back[0][0] : v;
}
const fieldsIn = (m) => Object.fromEntries((m?.adds ?? []).map((k) => [k.id, k.properties]));
/** The rules with every choice called what it is called now. moved: what was put where, which stays with the rule so it can find its way back. */
function carry(rules, turn, kindOf) {
  const moved = []; const out = rules.map((r) => {
    const mine = [], to = (k, c) => { if (!k || isObject(c.value) || ["empty", "filled", "contains"].includes(c.op)) return c; const p = c.property.split(".").at(-1), one = (v) => { const x = renamedTo(v, { ...turn, kept: r.carried ?? [] }, k, p); if (x !== v) mine.push({ at: `${k}.${p}`, from: v, to: x }); return x; }; const value = Array.isArray(c.value) ? c.value.map(one) : one(c.value); return { ...c, value }; };
    const linked = (k, at) => { const [l, p] = at.split("."); return p === undefined ? k : kindOf(k)?.links?.[l] ?? null; };
    const never = r.never.map((c) => (isTotal(c) ? { ...c, ...(c.where ? { where: c.where.map((w) => to(linked(c.kind, w.property), w)) } : {}) } : to(linked(r.kind, c.property), c)));
    if (!mine.length) return r; moved.push({ r, mine }); const { carried = [], ...rest } = r, left = carried.filter((x) => !mine.some((m) => m.at === x.at && fold(m.from) === fold(x.to) && fold(m.to) === fold(x.from))); const now_ = left.length < carried.length ? left : [...left, ...mine];
    return { ...rest, never, ...(now_.length ? { carried: now_ } : {}) };
  });
  return { rules: out, moved };
}

export function rulesBeside({ map, next, now = null, others }) {
  const kindOf = worldOf(map, [...Object.values(others), next]), had = worldOf(map, [...Object.values(others), ...(now ? [now] : [])]), turn = { next: fieldsIn(next), now: fieldsIn(now) }, mine = new Set([...next.adds, ...(now?.adds ?? [])].map((k) => k.id));
  const carried = {}, news = [], breaks = [], quiet = [], ruled = (pid, k, p) => (others[pid].rules ?? []).some((r) => places(r, had).some((x) => x.k === k && x.p === p));
  for (const [pid, m] of Object.entries(others)) {
    const touch = (m.rules ?? []).some((r) => places(r, had).some((x) => mine.has(x.k)) || places(r, kindOf).some((x) => mine.has(x.k)));
    if (touch) {
      const { rules, moved } = carry(m.rules, turn, kindOf);
      for (const r of rules) {
        const off = offOf(r, kindOf, had), was = off ? null : units(r, had, kindOf); if (off && (off.k === null || mine.has(off.k))) breaks.push(`${m.name} holds the rule ${inQuotes(r.say, 200)} With this on it could never hold: ${off.says}.${off.choice ? ` If a choice is only called something else now, say so in renamed.` : ""}`);
        else if (was) breaks.push(`${m.name} holds the rule ${inQuotes(r.say, 200)} It counts ${was[0]} in ${was[1]}, and this one counts them in ${was[2]}, so the same number would mean something else.`);
      }
      if (moved.length) { carried[pid] = { rules }; for (const x of moved) news.push(`The rule ${inQuotes(x.r.say, 200)} in ${m.name} looks for ${list([...new Set(x.mine.map((y) => `${inQuotes(y.to, 60)} where it looked for ${inQuotes(y.from, 60)}`))])}.`); }
    }
    for (const [k, ps] of Object.entries(m.reads ?? {})) if (mine.has(k)) { const a = had(k), b = kindOf(k), gone = ps.filter((p) => a?.fields[p] && !b?.fields[p] && !ruled(pid, k, p)); if (gone.length) quiet.push(`${m.name} shows the ${list(gone.map((p) => called(a, p)))} of ${low(a.plural)}, which this doesn't keep any more. That is empty there from then on. Ask your LLM to change ${m.name} too.`); }
    // a line on Today stops nothing, so it stops nothing here: a choice in it follows too, and one that goes quiet is said
    const lines = (m.today ?? []).map((t) => ({ kind: t.kind, never: t.when, t })), looks = lines.some((r) => places(r, had).some((x) => mine.has(x.k)));
    if (looks) {
      const { rules, moved } = carry(lines, turn, kindOf); if (moved.length) carried[pid] = { ...carried[pid], today: rules.map(({ never, t }) => ({ ...t, when: never })) };
      for (const r of rules) { const off = offOf(r, kindOf, had); if (off && mine.has(off.k)) quiet.push(`${m.name} has a line on Today that goes quiet with this: ${off.says}. Ask your LLM to change ${m.name} too.`); }
    }
  }
  return { carried, news, breaks, quiet: [...new Set(quiet)] };
}
/** A number a rule names is in the unit it was written for. -> [what, unit then, unit now] */
function units(r, had, kindOf) { for (const { k, p, c, sum } of places(r, kindOf)) { const a = k && had(k)?.fields[p], b = k && kindOf(k)?.fields[p]; if (a && b && a.type === "number" && (sum || typeof c?.value === "number" || Array.isArray(c?.value)) && (a.unit ?? "") !== (b.unit ?? "")) return [`${theOne(kindOf(k), p)} of ${low(kindOf(k).plural)}`, a.unit ?? "nothing", b.unit ?? "nothing"]; } return null; }

export function ownRules({ map, next, others }) {
  const kindOf = worldOf(map, [...others, next]); let rules = next.rules ?? [];
  for (const m of others) rules = carry(rules, { next: fieldsIn(m), now: null }, kindOf).rules;
  return { rules, breaks: rules.flatMap((r) => { const off = offOf(r, kindOf); return off ? [`Its rule ${inQuotes(r.say, 200)} could never hold as things are now: ${off.says}.`] : []; }) };
}
export function rulesOff({ map, manifest, others }) { const kindOf = worldOf(map, [...others, manifest]); return new Map((manifest.rules ?? []).flatMap((r) => { const off = offOf(r, kindOf); return off ? [[r.say, off.says]] : []; })); }

// ── what a rule does, in our words ──
const IS = { "=": "is", "!=": "isn't", "<": "is under", "<=": "is at most", ">": "is over", ">=": "is at least", in: "is one of", contains: "has in it" };
const dated = (f) => ["date", "time"].includes(f?.type);
export function ruleDoes(r, { map, manifests }) {
  const kindOf = worldOf(map, manifests), def = kindOf(r.kind); if (!def) return "";
  const at = (k, prop) => { const [l, p] = prop.split("."), d = kindOf(k), own_ = (y, q) => `its ${theOne(y, q).replace(/^the /, "")}`; if (p === undefined) return own_(d, l); const to = kindOf(d?.links?.[l]); return `${theOne(to, p)} of ${own_(d, l)}`; };
  const field = (k, prop) => { const [l, p] = prop.split("."), d = kindOf(k); return p === undefined ? d?.fields[l] : kindOf(d?.links?.[l])?.fields[p]; };
  const v_ = (f, v) => (Array.isArray(v) ? list(v.map((x) => v_(f, x)), "or") : typeof v === "string" && !["date", "time"].includes(f?.type) ? inQuotes(v, 60) : typeof v === "string" && /^\d{4}-/.test(v) ? v : typeof v === "string" && ["date", "time"].includes(f?.type) ? (v === "today" ? "that day" : `${Number(v.slice(1))} days ${v[0] === "+" ? "after" : "before"} that day`) : typeof v === "number" && f && !isMoney(f) && f.unit ? `${keptSaid(v)} ${f.unit}` : valueSaid(f ?? { type: "text" }, v));
  const say = (k, c) => { const p = at(k, c.property), f = field(k, c.property); return c.op === "empty" ? `${p} is empty` : c.op === "filled" ? `${p} is filled in` : `${p} ${dated(f) ? daySays(c.op, c.value, "that day") ?? `${dayIs(c.op) ?? IS[c.op]} ${isObject(c.value) ? at(k, c.value.property) : v_(f, c.value)}` : `${IS[c.op]} ${isObject(c.value) ? at(k, c.value.property) : v_(f, c.value)}`}`; };
  const total = (c) => { const d = kindOf(c.kind), f = c.sum ? d?.fields[c.sum] : null, only = (c.where ?? []).length ? `, counting only ${low(d?.plural ?? "")} where ${list(c.where.map((w) => say(c.kind, w)))},` : ""; return `${c.sum ? `${theOne(d, c.sum)} of all its ${low(d?.plural ?? "")}${only} added up` : `the number of its ${low(d?.plural ?? "")}${only}`} ${IS[c.op]} ${isObject(c.value) ? at(r.kind, c.value.property) : v_(f, c.value)}`; };
  return `any ${low(def.name)} where ${list(r.never.map((c) => (isTotal(c) ? total(c) : say(r.kind, c))), ", and").replace(/ , and /g, ", and ")}`;
}
