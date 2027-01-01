/**
 * What can be said of a piece's files without running them (docs/build/BUILDER.md, sections 1, 2 and 4).
 *
 *   checkFiles(files, { map, others, owned, was, marks })    { manifest, notes } or { say: [what to fix] }
 *       with figures: the money written into the files (lib/built/figures.js), and manifest.holds, the costs and prices of theirs among it
 *       owned: { [kind]: "the name of the piece that kept it" } for pieces taken out; was: this piece's manifest that was last on
 *   strays(rows, manifest, was)                       what already stands at a choice the new manifest no longer has, or signed under words it changes
 *   losesOf({ rows, was, manifest })                  what turning it on takes away, in words, for the owner to read first
 *   movedRows(entries, manifest), backRows(entries, from, to, save)    rows moved with a renamed choice, and moved back
 */
import { Script } from "node:vm";
import { fold } from "../ontology.js";
import { figuresIn } from "./figures.js";
import { FILES, MAX_FILES, asKept, askedFor, called, checkManifest, checksOf, closedSaid, numberName } from "./manifest.js";
import { posing } from "./posing.js";
import { closed } from "./signs.js";

/** Calls the frame has no way to make, and what to do instead: told at once, before anyone sees a blank screen. */
const CANT = [
  [/\b(fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon|importScripts)\s*\(/, "There is no network in here. Read with hub.read and keep with hub.save."],
  [/\b(localStorage|sessionStorage|indexedDB|document\.cookie)\b/, "Nothing can be kept in the browser. Keep it with hub.save, in a kind this piece adds."],
  [/(^|[^.\w])(alert|confirm|prompt)\s*\(/, "The browser's own boxes don't open in here. Say it on the page, or ask with kit.ask."],
  [/\bwindow\.(open|print)\s*\(|\btarget\s*=\s*["']_blank/, "No window can be opened from in here, and window.print() does nothing: hub.print puts the piece, or a part of it, on paper."],
  [/\bimport\s*\(|^\s*import\s[^;]*from\b/m, "Nothing can be imported. Everything is in app.js, with hub and kit already there."],
  [/\bnew\s+(Shared)?Worker\s*\(/, "There are no workers in here."],
  [/https?:\/\/(?!www\.w3\.org\/)/, "No address can be loaded. A picture is written in as data:, and type comes from the kit."],
];
const lineOf = (text, re) => { const m = re.exec(text); return m ? text.slice(0, m.index + m[0].search(/\S/)).split("\n").length : 0; };

export function checkFiles(files, { map, others = {}, owned = {}, was = null, hide_money = [], marks = {}, plain = null, spoken = "", shares = true }) {
  const say = [], notes = [];
  if (!files || typeof files !== "object" || Array.isArray(files)) return { say: ["files is { name: text }."] };
  for (const [n, t] of Object.entries(files)) { if (!FILES.includes(n)) say.push(`${n.slice(0, 60)} isn't one of a piece's files. They are ${FILES.join(", ")}.`); else if (typeof t !== "string") say.push(`${n} is text.`); }
  if (say.length) return { say };
  const size = Object.values(files).reduce((n, t) => n + t.length, 0);
  if (size > MAX_FILES) return { say: [`The files are ${size} characters together. ${MAX_FILES} is the most.`] };
  let raw = null, manifest = null;
  if (!files["manifest.json"]?.trim()) say.push("manifest.json is missing. build_guide says what it holds.");
  else try { raw = JSON.parse(files["manifest.json"]); } catch (err) { say.push(`manifest.json isn't JSON: ${err.message}`); }
  if (!files["app.js"]?.trim()) say.push("app.js is missing.");
  if (raw) {
    // what the owner said isn't money stays that, while the number says the same of itself
    const told = (was?.adds ?? []).flatMap((k) => Object.entries(k.properties).filter(([p, f]) => { const x = raw?.adds?.find?.((y) => y?.id === k.id)?.properties?.[p]; return f.plain && x && String(x.unit).trim() === f.unit && x.means === f.means; }).map(([p]) => `${k.id}.${p}`));
    const m = checkManifest(raw, { map, others, hide_money: Array.isArray(hide_money) ? hide_money : [], plain: plain ?? told, spoken });
    if (m.say) say.push(...m.say);
    else {
      manifest = m.manifest;
      for (const k of manifest.adds) if (Object.hasOwn(owned, k.id)) say.push(`adds: "${owned[k.id]}" kept ${k.id} before it was taken out, and what was entered in it is still there. Give yours another id.`);
      for (const k of was?.adds ?? []) { const now = manifest.adds.find((x) => x.id === k.id); for (const [p, f] of Object.entries(now?.properties ?? {})) if (k.properties[p] && k.properties[p].type !== f.type) say.push(`${k.id}.${p} was ${k.properties[p].type} in the version that is on, and what was entered is still that. Add a property with another id instead.`); if (now && now.key !== k.key) say.push(`${k.id}: its key was ${k.key} in the version that is on. Leave it.`); }
    }
  }
  for (const n of ["app.js", "checks.js"]) {
    if (!files[n]) continue;
    // compiled and never run: the server never runs a line of theirs
    try { new Script(`(async () => {\n${files[n]}\n})`, { filename: n, lineOffset: -1 }); } catch (err) { say.push(`${n} doesn't compile: ${err.message}${/:(\d+)\n/.exec(err.stack ?? "") ? `, line ${/:(\d+)\n/.exec(err.stack)[1]}` : ""}.`); }
  }
  if (/<\s*(script|iframe|frame|object|embed|link|base|meta|portal)\b/i.test(files["index.html"] ?? "")) say.push("index.html is markup only: no script, link, frame, meta or base. Code goes in app.js and styles in style.css.");
  if (/@import|url\(\s*["']?(?!data:|#)/i.test(files["style.css"] ?? "")) say.push("style.css can't load anything: no @import, and url() only with data:.");
  for (const n of ["index.html", "app.js", "checks.js"]) for (const [re, why] of CANT) if (re.test(files[n] ?? "")) notes.push(`${n}, line ${lineOf(files[n], re)}: ${why}`);
  say.push(...posing(files, raw));
  if (manifest && checksOf(manifest).length && !files["checks.js"]) say.push("The manifest names checks, and there is no checks.js.");
  let figures = [];
  if (manifest?.open_to.length) {
    // a figure in the code is on the screen of whoever opens it, whatever they may see
    figures = figuresIn(files, manifest, map); const of = [...new Set(figures.flatMap((f) => f.of))].sort(); if (of.length) manifest.holds = of;
    for (const f of figures.slice(0, 8)) notes.push(`${f.file}${f.line ? `, line ${f.line}` : ""}: "${f.words}" ${f.like ? "may be" : "is"} money written into it, and everybody who opens it is sent that.${f.like ? ` It may be ${f.like}, of something in the owner's books.` : f.same.length ? ` It is the ${f.same.join(" or the ")} of something in the owner's books, so this closes to whoever may not see that.` : ""} Read it with hub.read, or keep it in a kind. The owner is asked about each before it goes on.`);
  }
  if (shares) for (const k of manifest?.adds ?? []) for (const [p, f] of Object.entries(k.properties)) if (f.asks && !f.plain) { const word = askedFor(p, f); notes.push(`${k.id}.${p} is counted in "${f.unit}", ${word ? `and "${word}" in its name or what it means is why it may be money` : "which doesn't say what it counts, so it may be money"}. The owner is asked before it goes on, and until then it counts as money. If it is, give it a currency. If it isn't, ${word ? "say what it counts without leaning on that word, or leave it to the owner" : "give it the unit of what it counts"}.`); }
  for (const k of manifest?.adds ?? []) for (const s of Object.keys(k.signs ?? {})) if (raw.adds.find((x) => x?.id === k.id)?.signs?.[s]?.locks === undefined) notes.push(`${k.id}.signs.${s} says no locks, so signing closes nothing: what was signed can still be changed. If it mustn't be, give it locks: true, or a list of properties.`);
  // money a sheet brought into something the manifest doesn't call money counts as money too
  const stands = manifest && asKept(manifest, null, marks, { draft: true, was, plain });
  if (shares) for (const k of stands?.adds ?? []) for (const [p, f] of Object.entries(k.properties)) { if (f.cash && f.cash !== "show") notes.push(`A sheet brought money, or figures that may be, into ${k.id}.${p}, which nothing here says is money. The owner is asked at Turn it on, and until then it counts as money. If it is, make it a number with a currency for its unit; if words and money are mixed in one column, say so to the owner.`); if (f.cashw?.tags.some((t) => !(f.cashw.to && t <= f.cashw.to) && !f.cashw.ok.includes(t))) notes.push(`Words of a sheet kept beside ${k.id}.${p} have a figure of money in them, so whoever may not see costs and prices isn't given them.`); if (f.cashc?.tags.some((t) => !(f.cashc.to && t <= f.cashc.to) && !f.cashc.ok.includes(t))) notes.push(`A sheet brought money into some boxes of ${k.id}.${p}. Only those are kept from whoever may not see costs and prices; the rest of it is read and written as before. The owner is asked at Turn it on.`); }
  // what the owner said, or the roles that start out without the money typed in
  const hidden = !Array.isArray(hide_money) && manifest ? hide_money(stands) : hide_money, as_kept = manifest ? { ...stands, hide_money: hidden } : undefined;
  const shut = manifest && closedSaid(as_kept, map, Object.values(others)); if (shut) notes.push(shut);
  if (manifest && !checksOf(manifest).length) notes.push("There are no checks yet. Write at least one for what matters most, and name it in checks.");
  if (manifest?.changes.length && !/\bhub\.changed\s*\(/.test(files["app.js"])) notes.push("app.js never calls hub.changed(fn). Without it an Undo starts the whole piece again, and a check that saves sees the screen from before. Give it what reads and draws.");
  return say.length ? { say, notes } : { manifest, as_kept, notes, figures, hide_money: hidden };
}

export function strays(entries, manifest, was = null) {
  const out = [];
  // what somebody signed keeps what it said: the words of the sign-off, and what each figure under it counts
  for (const k of manifest.adds) {
    const old = was?.adds.find((x) => x.id === k.id), signed = old ? entries.filter((e) => e.kind === k.id && e.signed) : []; if (!signed.length) continue;
    for (const [s, x] of Object.entries(old.signs ?? {})) { const n = signed.filter((e) => e.signed[s]).length; if (n && k.signs?.[s] && k.signs[s].means !== x.means) out.push(`${n} of the ${k.plural.toLowerCase()} ${n === 1 ? "is" : "are"} signed "${s}", which said "${x.means}". What somebody signed keeps its words: leave them, or add another sign-off beside it.`); }
    for (const [p, f] of Object.entries(old.properties)) { const n = signed.filter((e) => e.row[p] != null && closed(e, p)).length; if (n && k.properties[p] && (f.unit ?? null) !== (k.properties[p].unit ?? null)) out.push(`${n} of the ${k.plural.toLowerCase()} ${n === 1 ? "is" : "are"} signed with ${p} counted in ${f.unit ?? "nothing"}. Leave the unit, or add a property with another id.`); }
  }
  // a sign-off somebody made is theirs: a version without it would leave a thing signed that nobody can open again
  for (const k of manifest.adds) { const at = new Map(); for (const e of entries) if (e.kind === k.id) for (const s of Object.keys(e.signed ?? {})) if (!Object.hasOwn(k.signs ?? {}, s)) at.set(s, (at.get(s) ?? 0) + 1); for (const [s, n] of at) out.push(`${n} of the ${k.plural.toLowerCase()} already entered ${n === 1 ? "is" : "are"} signed "${s}", and this version has no such sign-off. Leave ${s} in signs.`); }
  for (const k of manifest.adds) for (const [p, f] of Object.entries(k.properties)) if (f.choices) {
    const at = new Map(), signed = new Map();
    // what is signed stays as it was signed, so a choice it holds can't become another
    for (const e of entries) if (e.kind === k.id && closed(e, p) && e.row[p] != null && Object.hasOwn(f.renamed ?? {}, e.row[p])) signed.set(e.row[p], (signed.get(e.row[p]) ?? 0) + 1);
    for (const [v, n] of signed) out.push(`${n} of the ${k.plural.toLowerCase()} already entered ${n === 1 ? "is" : "are"} signed with ${p} "${v}", and what is signed doesn't change. Leave "${v}" in the choices and take it out of renamed.`);
    for (const e of entries) if (e.kind === k.id && e.row[p] != null && !f.choices.includes(e.row[p]) && !Object.hasOwn(f.renamed ?? {}, e.row[p])) at.set(e.row[p], (at.get(e.row[p]) ?? 0) + 1);
    for (const [v, n] of at) out.push(`${n} of the ${k.plural.toLowerCase()} already entered ${n === 1 ? "has" : "have"} ${p} "${v}", which isn't in its choices any more. Say what it became: "renamed": { "${v}": "..." } on ${p}, or leave "${v}" in.`);
  }
  return out;
}
export function losesOf({ rows, was, manifest }) {
  const out = [], of = (k) => rows.filter((e) => e.kind === k), many = (n, k) => `${n} ${(n === 1 ? k.name : k.plural).toLowerCase()}`, signs = (n) => (n ? `, ${n} of them signed` : "");
  for (const k of was?.adds ?? []) {
    const now = manifest.adds.find((x) => x.id === k.id), all = of(k.id), signed = all.filter((e) => e.signed).length;
    if (!now) { if (all.length) out.push(`It no longer has ${k.plural.toLowerCase()}. ${many(all.length, k)} ${all.length === 1 ? "is" : "are"} entered${signs(signed)}. They stay kept, and nobody can open them while this version is on.`); continue; }
    for (const [p, f] of Object.entries(k.properties)) {
      if (f.numbered && !now.properties[p]?.numbered) out.push(`Hubricon no longer gives each ${k.name.toLowerCase()} its ${numberName(k, p)}.${now.properties[p] ? " It is typed in by hand from then on, so one can be changed, and the same one given twice." : ""}`);
      else if (!now.properties[p]) { const n = all.filter((e) => e.row[p] != null).length, s = all.filter((e) => e.row[p] != null && e.signed).length; if (n) out.push(`It no longer shows ${called(k, p)} on ${k.plural.toLowerCase()}. ${n} of them ${n === 1 ? "has" : "have"} it filled in${signs(s)}. It stays kept, out of sight.`); }
    }
  }
  return out;
}
export function movedRows(entries, manifest) {
  const kinds = Object.fromEntries(manifest.adds.map((k) => [k.id, k]));
  return entries.map((e) => {
    let row = null;
    for (const [p, f] of Object.entries(kinds[e.kind]?.properties ?? {})) if (f.renamed && Object.hasOwn(f.renamed, e.row[p] ?? "")) row = { ...(row ?? e.row), [p]: f.renamed[e.row[p]] };
    return row ? { ...e, row, ...(row[kinds[e.kind].key] !== e.name ? { name: row[kinds[e.kind].key] } : {}) } : e;
  });
}
/** Back to how the version before says it. save: what turning the later one on moved, so each goes back to where it stood. */
export function backRows(entries, from, to, save = null) {
  const stood = new Map((save?.changes ?? []).map((c) => [`${c.kind}/${c.key}`, c]));
  return entries.map((e) => {
    const old = to.adds.find((k) => k.id === e.kind), now = from.adds.find((k) => k.id === e.kind);
    let row = null;
    for (const [p, f] of Object.entries(old?.properties ?? {})) {
      const v = e.row[p], c = stood.get(`${e.kind}/${e.key}`);
      if (!f.choices || v == null) continue;
      if (c?.before && c.after && c.after.row[p] === v && c.before.row[p] !== v) row = { ...(row ?? e.row), [p]: c.before.row[p] };
      else if (!f.choices.includes(v)) { const back = Object.entries(now?.properties[p]?.renamed ?? {}).find(([, b]) => fold(b) === fold(v))?.[0]; if (back && f.choices.includes(back)) row = { ...(row ?? e.row), [p]: back }; }
    }
    return row ? { ...e, row } : e;
  });
}
