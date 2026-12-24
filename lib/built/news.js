/**
 * What another version changes, in sentences the owner reads before the press (docs/build/BUILDER.md, section 5): what is new in a later one before it
 * goes on, and what comes and goes when the one before is put back.
 *
 *   newsOf({ was, now, map, others })   ["It reads the last cost of items now."]. was, now: { manifest, files }. never empty
 *   leftOf({ rows, to })                      ["2 jobs are at \"Boxed\" ..."]: what stands in the later one and has no place in the earlier one
 * Pure.
 */
import { fold } from "../trade_words.js";
import { GIVEN, ROLES } from "../access.js";
import { ruleSaid as heldHow } from "./rules.js";
import { ruleDoes } from "./rules_stand.js";
import { called, numberName, theOne } from "./manifest.js";
import { inQuotes, ruleSaid, rulesOf } from "./remind.js";

const list = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}` : xs[0] ?? ""), cap = (s) => s.charAt(0).toUpperCase() + s.slice(1), low = (s) => s.toLowerCase(), an = (s) => `${/^[aeiou]/i.test(s) ? "an" : "a"} ${low(s)}`;
const DOES = { add: "add", edit: "change", remove: "remove" }, ALL = ["owner", ...GIVEN], who = (rs) => cap(list(rs.map((r) => (r === "owner" ? "you" : ROLES[r].name))));
const text = (x) => JSON.stringify(x ?? null), less = (a, b) => a.filter((x) => !b.includes(x));

/** Which of a kind each role may do that to: null for not at all, "all", or the properties. */
const reach = (m, role, kind, op) => {
  const of = m.changes.filter((c) => c.kind === kind && c.may.includes(op) && (role === "owner" || c.roles.includes(role))); if (!of.length) return null;
  return op !== "edit" || of.some((c) => !c.only) ? "all" : [...new Set(of.flatMap((c) => c.only))].sort();
};
export function newsOf({ was, now, map, others = [] }) {
  const a = was.manifest, b = now.manifest, out = [], kinds = (m) => Object.fromEntries([...others.flatMap((o) => o.adds), ...m.adds].map((k) => [k.id, k])), old = kinds(a), next = kinds(b);
  const def = (k) => next[k] ?? old[k] ?? null, many = (k) => low(def(k)?.plural ?? map.kinds[k]?.plural ?? k.replace(/_/g, " ")), one = (k) => low(def(k)?.name ?? map.kinds[k]?.name ?? k.replace(/_/g, " ")), names = (k, ps) => list(ps.map((p) => theOne(def(k), p)));
  if (a.name !== b.name) out.push(`It is called ${b.name}. It was ${a.name}.`);
  for (const r of [[less(b.open_to, a.open_to), "can open it now"], [less(a.open_to, b.open_to), "can't open it any more"]]) if (r[0].length) out.push(`${who(r[0])} ${r[1]}.`);
  // what it reads: from the files, and what other software keeps
  for (const k of new Set([...Object.keys(a.reads), ...Object.keys(b.reads)])) {
    const more = less(b.reads[k] ?? [], a.reads[k] ?? []), gone = less(a.reads[k] ?? [], b.reads[k] ?? []);
    if (more.length) out.push(`It reads ${names(k, more)} of ${many(k)} now.`); if (gone.length) out.push(`It no longer reads ${b.reads[k] ? `${names(k, gone)} of ` : ""}${many(k)}.`);
  }
  // what it keeps
  for (const k of less(b.adds.map((x) => x.id), a.adds.map((x) => x.id))) out.push(`It keeps ${many(k)} now: ${list(Object.keys(next[k].properties).map((p) => called(next[k], p)))}.`);
  for (const k of less(a.adds.map((x) => x.id), b.adds.map((x) => x.id))) out.push(`It no longer keeps ${many(k)}.`);
  for (const y of b.adds) {
    const x = a.adds.find((z) => z.id === y.id); if (!x) continue;
    if (x.name !== y.name || x.plural !== y.plural) out.push(`${x.plural} are called ${low(y.plural)} now.`);
    const more = less(Object.keys(y.properties), Object.keys(x.properties)), gone = less(Object.keys(x.properties), Object.keys(y.properties));
    if (more.length) out.push(`Each ${low(y.name)} has ${list(more.map((p) => { const w = theOne(y, p); return w.startsWith("the ") ? an(w.slice(4)) : w; }))} now.`);
    if (gone.length) out.push(`${an(y.name).replace(/^a/, "A")} no longer has ${list(gone.map((p) => theOne(x, p)))}.`);
    for (const [p, f] of Object.entries(y.properties)) {
      const g = x.properties[p]; if (!g) continue; const it = `${cap(theOne(y, p))} of ${an(y.name)}`;
      if (g.type !== f.type) out.push(`${it} is ${{ "yes/no": "yes or no", text: "words" }[f.type] ?? `a ${f.type}`} now.`);
      if ((g.unit ?? "") !== (f.unit ?? "") && f.unit) out.push(`${it} is counted in ${f.unit} now, and was in ${g.unit ?? "nothing"}.`);
      if (text(g.numbered) !== text(f.numbered)) out.push(f.numbered ? `Hubricon gives each ${low(y.name)} its ${numberName(y, p)} now, from ${f.numbered.before ?? ""}${f.numbered.from} up.` : `Hubricon no longer gives each ${low(y.name)} its ${numberName(y, p)}.`);
      if (text(g.choices) !== text(f.choices)) {
        const named = Object.entries(f.renamed ?? {}).filter(([v]) => g.choices?.includes(v)), plus = less(f.choices ?? [], [...(g.choices ?? []), ...named.map(([, v]) => v)]), minus = less(g.choices ?? [], [...(f.choices ?? []), ...named.map(([v]) => v)]);
        for (const [v, to] of named) out.push(`On ${low(y.plural)}, "${v}" is called "${to}" now.`);
        if (!f.choices) out.push(`${it} is typed in now, and not chosen from a list.`); else if (!g.choices) out.push(`${it} is chosen from a list now: ${list(f.choices)}.`);
        else { if (plus.length) out.push(`${it} can be ${list(plus.map((v) => `"${v}"`)).replace(/ and (?="[^"]*"$)/, " or ")} now.`); if (minus.length) out.push(`${it} can't be ${list(minus.map((v) => `"${v}"`)).replace(/ and (?="[^"]*"$)/, " or ")} any more.`); if (!plus.length && !minus.length && !named.length) out.push(`The choices for ${theOne(y, p)} of ${an(y.name)} stand in another order.`); }
      }
    }
    for (const s of new Set([...Object.keys(x.signs ?? {}), ...Object.keys(y.signs ?? {})])) {
      const g = x.signs?.[s], f = y.signs?.[s]; if (text(g) === text(f)) continue;
      out.push(!f ? `${an(y.name).replace(/^a/, "A")} can no longer be signed off as "${g.means}".` : `${an(y.name).replace(/^a/, "A")} can be signed off as "${f.means}"${g ? " in another way than before" : " now"}, by ${low(who(["owner"]))}${f.roles.length ? ` and ${list(f.roles.map((r) => ROLES[r].name))}` : ""}.${g && f.locks === false && g.locks !== false ? " Signing no longer closes anything." : ""}`);
    }
  }
  // who may do what
  for (const k of new Set([...a.changes, ...b.changes].map((c) => c.kind))) {
    if (!b.changes.some((c) => c.kind === k) && !def(k)) continue;
    const got = new Map(), lost = new Map(), add = (m, words, r) => m.set(words, [...(m.get(words) ?? []), r]);
    for (const op of Object.keys(DOES)) for (const r of ALL) {
      const x = reach(a, r, k, op), y = reach(b, r, k, op); if (text(x) === text(y)) continue;
      if (y === null) { if (next[k]) add(lost, `${DOES[op]} ${many(k)}`, r); } else if (x === null || y === "all") add(got, y === "all" ? `${DOES[op]} ${many(k)}` : `change ${names(k, y)} of ${many(k)}`, r);
      else if (x === "all") add(lost, `change anything but ${names(k, y)} of ${many(k)}`, r);
      else { const more = less(y, x), gone = less(x, y); if (more.length) add(got, `change ${names(k, more)} of ${many(k)}`, r); if (gone.length) add(lost, `change ${names(k, gone)} of ${many(k)}`, r); }
    }
    for (const [m, can] of [[got, "can"], [lost, "can't"]]) { const by = new Map(); for (const [words, rs] of m) by.set(rs.join(), [...(by.get(rs.join()) ?? []), words]); for (const [rs, words] of by) out.push(`${who(rs.split(","))} ${can} ${can === "can" ? list(words) : list(words).replace(/ and /, " or ")} ${can === "can" ? "now" : "any more"}.`); }
  }
  if (text(a.today) !== text(b.today)) out.push(!a.today.length ? "It puts things on Today now." : !b.today.length ? "It no longer puts anything on Today." : "What it puts on Today is different.");
  // what Hubricon holds for it: a rule is the same one while it says the same
  const held = (m) => new Map((m.rules ?? []).map((r) => [r.say, r])), rulesWas = held(a), rulesNow = held(b), does = (r, m) => `${r.ask ? `asked first, and only ${heldHow(r, ROLES).replace(/^.*and only /, "")}` : "refused"}, ${ruleDoes(r, { map, manifests: [...others, m] })}`;
  for (const [say, r] of rulesNow) { const x = rulesWas.get(say); if (!x) out.push(`A new rule: ${does(r, b)}. Your Claude calls it ${inQuotes(say, 200)}`); else if (text([x.kind, x.never, x.ask]) !== text([r.kind, r.never, r.ask])) out.push(`The rule your Claude calls ${inQuotes(say, 200)} is another one now. It was: ${does(x, a)}. It is now: ${does(r, b)}.`); }
  for (const say of rulesWas.keys()) if (!rulesNow.has(say)) { const x = rulesWas.get(say); out.push(`It no longer holds the rule ${inQuotes(say, 200)} That was: ${does(x, a)}.`); }
  // whom it reminds of what: a rule is the same one while its key is, and its words may differ
  const before = new Map(rulesOf(a).map((x) => [x.key, x])), after = new Map(rulesOf(b).map((x) => [x.key, x])), rule = (x) => { const s = ruleSaid(x); return `${s.charAt(0).toLowerCase()}${s.slice(1)}${x.r.says ? ` Its words: ${inQuotes(x.r.says, 160)}` : ""}`; };
  for (const [k, x] of after) if (!before.has(k)) out.push(`It reminds people now: ${rule(x)}`); else if (ruleSaid(before.get(k)) !== ruleSaid(x)) out.push(`A reminder is different: ${rule(x)}`); else if (text(before.get(k).r.says) !== text(x.r.says)) out.push(`The words with a reminder are different: ${rule(x)}`);
  // who it is for: said by itself, for the rule may be the same. Whom the owner chose stands over it
  const for_ = (x) => [...(x.r.to ?? [])].sort((p, q) => ALL.indexOf(p) - ALL.indexOf(q)), hear = (rs) => (rs.length ? list(rs.map((r) => (r === "owner" ? "you" : ROLES[r]?.name ?? r))) : "nobody");
  for (const [k, x] of after) if (before.has(k) && text(for_(before.get(k))) !== text(for_(x))) out.push(`A reminder is for ${hear(for_(x))} now, and was for ${hear(for_(before.get(k)))}, unless you chose who hears it: ${rule(x)}`);
  for (const [k, x] of before) if (!after.has(k)) out.push(`It no longer reminds anybody: ${rule(x)}`);
  const code = ["index.html", "style.css", "app.js"].some((f) => (was.files?.[f] ?? "") !== (now.files?.[f] ?? ""));
  if (code) out.push(out.length ? "How it looks and works is changed too." : "What it reads, keeps and lets people change is the same. How it looks or works is different.");
  return out.length ? out : ["Nothing you would see: it reads, keeps and does the same."];
}
/** to: the one before, which may have no such choice. rows: as they stand once it is back. */
export function leftOf({ rows, to }) {
  const out = [];
  for (const k of to.adds) for (const [p, f] of Object.entries(k.properties)) {
    if (!f.choices) continue; const at = new Map();
    for (const e of rows) if (e.kind === k.id && !e.gone && e.row[p] != null && !f.choices.some((c) => fold(c) === fold(e.row[p]))) at.set(e.row[p], (at.get(e.row[p]) ?? 0) + 1);
    for (const [v, n] of at) out.push(`${n} ${low(n === 1 ? k.name : k.plural)} ${n === 1 ? "is" : "are"} at "${v}", which the version before doesn't have. ${n === 1 ? "It stays as it is, and may not show until it is given" : "They stay as they are, and may not show until each is given"} another ${called(k, p)}.`);
  }
  return out;
}
