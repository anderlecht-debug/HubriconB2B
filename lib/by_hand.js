/**
 * The lists a business keeps by hand (docs/build/GAPS.md): each list of their own that came in on a spreadsheet and that no software of theirs keeps yet, as
 * one gap. It is about the work and never about a customer: what they keep by hand and in which file, then only what the sheet proves.
 *
 *   byHand({ inputs, ont, today, held })  -> [{ id, icon, title, brief, says, words, facts, about: { kind, title }, hits: [key], short: [{ keys, says } | { keys, p, date, day }], lines }],
 *                                 what was finished and never invoiced first, then the most lines that need somebody, then the longest list
 *        held: what their software that is on keeps (lib/built/on_map.js heldIn). A list one of those keeps is no gap any more
 *        brief: how many lines and what the sheet proves, short enough for a row: "40 lines, 8 under their own min"
 *        words: the whole of it for their LLM: the list, its columns and what the sheet says
 *        hits: the lines past their own day, under their own least, or finished and never invoiced; short: what is said on each of those
 *   worked(def, things, file)             -> whether people plainly work from it: it has a day, a state or a step. A list of customers, a price list or a phone list has none
 *
 * The readings are lib/sheet_gaps.js's own, joined: four of them on one sheet are one gap. Pure: no clock, no storage, no network.
 */
import { copiesOf } from "./built/held.js";
import { fold } from "./trade_words.js";
import { kindLook } from "./icons.js";
import { runsOut } from "./line_over.js";
import { sheetGaps } from "./sheet_gaps.js";
import { spelled } from "./spelled.js";

const said = (p) => spelled(p), n = (x) => x.toLocaleString("en-US"), many = (k, one) => `${n(k)} ${one}${k === 1 ? "" : "s"}`;
const andList = (xs) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);

/** A day that only says how things stand with whoever is on the line, or when the line was last looked over. */
const STANDING = /\b(?:since|birth\w*|born|dob|hired|joined|updated?|revised|as of|effective|added|created|opened|established|founded|price|prices|last (?:order(?:ed)?|sale|sold|bought|paid|purchase))\b/;
/** A list to look things up on. */
const LOOKED_UP = /\b(?:customers?|clients?|vendors?|suppliers?|contacts?|phones?|addresses|directory|employees?|staff|price ?list|prices|pricing|catalog(?:ue)?|products?|part numbers|items|terms|settings|codes)\b/;
/** What a bank or a set of books puts out, which no one keeps by hand. */
const PUT_OUT = /\b(?:statements?|bank|ledger|trial balance|transactions?|exports?|exported|reports?|payroll|remittance|aging|register|general journal|balance sheet|profit|p&l|chart of accounts)\b/;
/** A box ticked, or a day filled in, as a line moves on: "called customer", "deposit in". */
const STEP = /(?:^|\s)(?:called|told|emailed|sent|done|paid|in|out|back|ready|started|tested|checked|approved|signed|cut|built|packed|painted|welded|\p{L}{3,}ed)(?:\s|$)/u;

/** "9/17" down a column, the year left off. */
const daysIn = (things, p) => { const vs = things.map((x) => x[p]).filter((v) => v != null && v !== ""); return vs.length > 1 && vs.filter((v) => /^(?:0?[1-9]|1[0-2])[/-](?:0?[1-9]|[12]\d|3[01])(?:[/-]\d{2,4})?$/.test(String(v).trim())).length >= vs.length * 0.8; };

export function worked(def, things, files = []) {
  if (files.length && files.every((f) => PUT_OUT.test(fold(f).replace(/[_-]+/g, " ")))) return false;
  const fields = Object.entries(def.fields).filter(([p]) => p !== def.keyProp && !/_in_the_sheet$/.test(p) && things.some((x) => x[p] != null && x[p] !== ""));
  const looked = LOOKED_UP.test(fold(def.name)) || (files.length > 0 && files.every((f) => LOOKED_UP.test(fold(f).replace(/[_-]+/g, " ")) && /\b(?:list|directory|book|sheet|catalog(?:ue)?)\b/.test(fold(f).replace(/[_-]+/g, " "))));
  if (runsOut({ ...def, fields: Object.fromEntries(fields.filter(([p, f]) => !(said(p) === "state" && f.type === "text" && things.every((x) => String(x[p] ?? "").trim().length < 3 || !x[p])))) }) && !looked) return true;
  // a day on it that is no standing one is work whatever the list is called: "Cleaning plan customers", last cleaned. A day written with no year is read as words
  return fields.some(([p, f]) => (f.type === "date" && !STANDING.test(said(p))) || (!looked && f.type === "yes/no" && STEP.test(said(p))) || (f.type === "text" && STEP.test(said(p)) && daysIn(things, p)));
}

/** "Skids", from a kind's own name: what stands on each line, without the words that only tell two kinds apart. */
const nounOf = (def) => def.plural.replace(/ on your list$| list lines$/i, "").replace(/(\p{L}{3,}s) lines$/u, (x, w) => (/ss$|^(?:news|gas)$/i.test(w) ? x : w)).replace(/ log lines$/i, " log").replace(/ lines$/i, (x, at, all) => (/\b(?:sched(?:ule)?|board|history|calendar|plan(?:ner)?|diary|journal|track(?:er|ing)|timesheets?)$/i.test(all.slice(0, at)) ? "" : x));
/** Said of one: "Stock is", "Skids are". */
const isMany = (noun) => /(?:[^su]s|sses|people|men|women|children)$/i.test(noun);
/** A name that is a sentence of its own ("What we owe the mill") is not something that "is tracked". */
const LOOSE = /^(?:who|what|where|when|which|how)\b|\b(?:we|you|they|i|us)\b|,/i;
const titleOf = (def, files) => {
  const noun = nounOf(def), file = files.at(-1), on = files.length > 1 ? `${file} and ${many(files.length - 1, "other file")}` : file;
  return LOOSE.test(noun) ? `${noun}: kept by hand on ${on}` : `${noun} ${isMany(noun) ? "are" : "is"} tracked by hand on ${on}`;
};
/** What on the map its lines name: "It names 9 of your customers and 4 of your items." */
function touches(ont, kind, things) {
  const seen = new Map();
  for (const l of ont.linksOf(kind)) {
    if (l.back || l.to === kind || ont.hides?.(l.to)) continue;
    const at = seen.get(l.to) ?? seen.set(l.to, new Set()).get(l.to);
    for (const x of things) for (const y of ont.linked(x, l.link)) at.add(y._key);
  }
  return [...seen].filter(([, xs]) => xs.size).sort((a, b) => b[1].size - a[1].size).slice(0, 4).map(([to, xs]) => ({ to, n: xs.size, of: ont.kinds[to], one: xs.size === 1 }));
}
const low = (s) => (s === s.toUpperCase() ? s : s.charAt(0).toLowerCase() + s.slice(1));

/** "3 skids past the day under "Promised"" on the list of skids itself: "3 past the day under "Promised"". */
const short = (title, def) => { for (const w of [def.plural, def.name].map(low)) { const at = title.indexOf(` ${w} `); if (at > 0 && /^[\d,]+$/.test(title.slice(0, at))) return `${title.slice(0, at)} ${title.slice(at + w.length + 2)}`; } return title; };

/** As many of a sheet's own facts as its row on a screen carries: the rest stand in the panel beside it. */
const BRIEF = 3;

export function byHand({ inputs, ont, today = null, held = [] }) {
  if (!ont) return [];
  const piles = inputs?.setup?.pile ?? {}, found = Map.groupBy(sheetGaps({ inputs, ont, today: today ?? inputs?.today ?? null }), (g) => g.on.thing), kept = new Set(copiesOf(ont, held, { files: piles }).map((c) => c.kind));
  const out = [];
  for (const [kind, def] of Object.entries(ont.kinds)) {
    const files = piles[kind]?.files ?? [], things = def.own ? ont.things(kind) : [], reads = found.get(kind) ?? [];
    if (!files.length || !things.length || ont.hides?.(kind) || kept.has(kind) || (!reads.length && !worked(def, things, files))) continue;
    const on = touches(ont, kind, things), named = on.length ? ` It names ${andList(on.map((t) => `${n(t.n)} of your ${low(t.of.plural)}`))}.` : "", lines = `${many(things.length, "line")}.`;
    const says = [lines, ...reads.map((g) => `${short(g.title, def)}: ${g.says}`)].join(" ") + named, title = titleOf(def, files);
    const proved = reads.slice(0, BRIEF).map((g) => `${n(g.lines.length)} ${g.brief}`), brief = [lines.slice(0, -1), ...proved].join(", ") + (reads.length > BRIEF ? `, and ${n(reads.length - BRIEF)} more` : "");
    const columns = Object.keys(def.fields).filter((p) => p !== "entry" && !/_in_the_sheet$/.test(p)), heads = piles[kind].cols ?? [], head = (p) => heads.find((c) => c.p === p)?.heading ?? said(p);
    out.push({ id: `hand:${kind}`, icon: kindLook(kind)[0], title, brief, says, about: { kind, title: def.plural }, lines: things.length,
      hits: [...new Set(reads.flatMap((g) => g.lines))], short: reads.map((g) => { const p = g.id.split(":").at(-1); return { keys: new Set(g.lines), ...(g.unbilled ? { says: "Not invoiced" } : { p, date: ont.propertiesOf(kind)[p]?.type === "date", day: today ?? inputs?.today ?? null }) }; }),
      facts: [["Lines on it", n(things.length)], ...reads.map((g) => g.facts[0]), ...(on.length ? [["It names", andList(on.map((t) => `${n(t.n)} ${low(t.one ? t.of.name : t.of.plural)}`))]] : []), ["Kept on", files.length > 1 ? `${files.at(-1)} and ${n(files.length - 1)} more` : files[0]]],
      words: [`${title}.`, `Build software that keeps this list, so nobody works from the spreadsheet any more. On the map it is "${def.plural}" (${kind}).`, `Its columns: ${columns.map(head).join(", ")}.`, says], unbilled: reads.some((g) => g.unbilled) });
  }
  return out.sort((a, b) => Boolean(b.unbilled) - Boolean(a.unbilled) || b.hits.length - a.hits.length || b.lines - a.lines).map(({ unbilled: _, ...g }) => g);
}
