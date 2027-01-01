/**
 * What the reader of a pile made of a shop, set beside what is true (./book.mjs). A table is right, asked about, or wrong without saying: a wrong figure or
 * day, a line lost or made up, a name that isn't its own, a link to the wrong thing, or sales that aren't sales.
 *   readShop(shop)          -> { reading, ms }
 *   judge(shop, reading)    -> { rows: [{ table, got: "right" | "asked" | "wrong", why, figure }], links: { said, found, odd } }
 */
import { readFile } from "../../../lib/formats.js";
import { readAnyFile } from "../../../lib/owner_route.js";
import { ontologyOf } from "../../../lib/ontology.js";
import { ownFrom, sortPile } from "../../../lib/pile.js";
import { bytesOf } from "./book.mjs";

const fold = (s) => String(s ?? "").toLowerCase().replace(/\s+/g, " ").trim();
const inputOf = { invoices: "rows", bills: "bills", statement: "statement", stock_count: "sheet", purchase_orders: "pos", receivables: "owed" };
export async function filesOf(shop) {
  const out = []; for (const f of shop.files.map(bytesOf)) { const got = await readFile(f.bytes, { apart: true, clocks: "gaps" }).catch((e) => ({ ask: e.message })); out.push({ name: f.name, at: f.at, ...(got.ask ? { ask: got.ask } : { sheets: got.sheets ?? [{ name: "", text: got.text }] }) }); }
  return out;
}
export async function readShop(shop, answers = {}) {
  const files = await filesOf(shop), t = performance.now(), sorted = sortPile(files, { read: readAnyFile, answers }), inputs = { setup: {} };
  for (const k of sorted.known) inputs[inputOf[k.kind]] = [...(inputs[inputOf[k.kind]] ?? []), ...k.rows];
  const own = ownFrom(sorted.tables, { ont: ontologyOf(inputs), answers });
  return { tables: sorted.tables, known: sorted.known, kinds: own.kinds, asks: [...sorted.asks, ...own.asks], ms: performance.now() - t };
}
const num = (v) => { const s = String(v).replace(/[$,%\s]/g, "").replace(/^\((.*)\)$/, "-$1"), x = Number(s); return s !== "" && Number.isFinite(x) ? x : null; };
/** "4 in" kept word for word says the 4 its column is in, and a 4 kept in ft says the "4 ft" on the sheet: nothing is lost either way. */
const bare = (v) => { const m = /^([\d,.]+) ?(?:in|ft|mm|cm|cs|bu|lbs?|oz|gal|yd|ea|ncm|nm|hrs?|")$/i.exec(String(v)); return m ? num(m[1]) : null; };
const same = (kept, is) => { if (typeof is === "number" && typeof kept === "string" && bare(kept) != null) return bare(kept) === is; if (typeof kept === "number" && typeof is === "string" && bare(is) != null) return bare(is) === kept; if (typeof is === "boolean") return kept === is || (is ? /^(?:y|yes|x|true|✓)$/i : /^(?:n|no|false)$/i).test(String(kept)); if (typeof is === "number") return num(kept) != null && Math.abs(num(kept) - is) < 0.006; return fold(kept) === fold(is) || (num(kept) != null && num(is) != null && num(kept) === num(is)) || fold(kept).replace(/[^\p{L}\p{N}]/gu, "") === fold(is).replace(/[^\p{L}\p{N}]/gu, ""); };
const coSaid = (s) => fold(s).replace(/&/g, "and").replace(/\b(?:inc|llc|ltd|co|corp|company)\b\.?/g, "").trim();
const headKey = (h) => fold(h).replace(/[^\p{L}\p{N}#%$]+/gu, "");

// a word over several columns may be left off their names, where it is said beside the list
const colFor = (k, h) => k.cols.find((y) => headKey(y.said) === headKey(h)) ?? k.cols.find((y) => headKey(h).endsWith(headKey(y.said)) && k.notes.some((s) => s.startsWith("Above the headings") && headKey(s).includes(headKey(h).slice(0, -headKey(y.said).length))));
export function judge(shop, got) {
  const rows = [], links = { said: 0, found: 0, odd: [], missed: [] }, tabOf = (t, x) => t.file === x.file && (t.tab == null || (x.sheet ?? x.tab) == null || t.tab === (x.sheet ?? x.tab));
  for (const T of shop.truth) {
    const here = got.tables.filter((t) => tabOf(T, t)), ids = new Set(here.map((t) => t.id)), asked = got.asks.filter((a) => a.ids.some((id) => ids.has(id))), put = (g, why = "", figure = false) => rows.push({ table: `${T.file} / ${T.tab ?? ""}`, what: T.what, got: g, why, figure, truth: T });
    const others = shop.truth.filter((x) => x.file === T.file && x.tab === T.tab), own = got.kinds.flatMap((k) => k.rows.filter((r) => ids.has(r.from.id)).map((r) => ({ k, r })));
    if (T.what === "nothing") { const bad = own.filter((x) => !others.some((o) => o.lines)); if (bad.length || here.some((t) => t.is === "known")) put("wrong", `kept as ${bad[0]?.k.spec.name ?? here.find((t) => t.is === "known").kind}`); else put("right"); continue; }
    if (T.what === "copy") { const main = got.tables.filter((t) => t.file === T.of), one = got.kinds.find((k) => k.ids.some((i) => ids.has(i)) && k.ids.some((i) => main.some((m) => m.id === i))); if (here.every((t) => ["copy", "nothing"].includes(t.is))) put("right"); else if (asked.length || here.some((t) => t.is === "asked")) put("asked"); else if (one) put("right", "joined"); else if (here.some((t) => t.is === "known" && ["invoices", "bills", "purchase_orders", "receivables"].includes(t.kind))) put("right", "its importer counts a line once"); else put("wrong", `kept beside its original as ${got.kinds.find((k) => k.ids.some((i) => ids.has(i)))?.spec.name ?? here.map((t) => t.is)}`); continue; }
    if (T.what !== "own") {
      const k = got.known.find((x) => x.ids.some((i) => ids.has(i))); const listed = own.length && here.some((t) => t.unread); if (!k) { put(asked.length || listed ? "asked" : "wrong", asked.length ? asked[0].q : listed ? "kept as a list" : `not read as ${T.what}: ${here.map((t) => `${t.is} ${t.say ?? ""} ${t.unread ?? ""}`)}`); continue; }
      if (k.kind !== T.what) { put("wrong", `read as ${k.kind}`, true); continue; }
      const alone = shop.truth.filter((x) => x.what === T.what && k.ids.some((i) => got.tables.find((t) => t.id === i && tabOf(x, t)))), want = alone.reduce((s, x) => s + (x.lines_n ?? 0), 0);
      put(k.lines === want ? "right" : k.lines < want && here.some((t) => t.short) ? "asked" : "wrong", k.lines === want ? "" : `${k.lines} lines read, ${want} are there`, k.lines > want); continue;
    }
    // ── a list of their own ──
    const why = []; let figure = false; const fail = (w, f = false) => { why.push(w); if (f) figure = true; };
    if (!own.length) { put(here.some((t) => t.is === "asked" || /hidden tab/.test(t.say ?? "")) ? "asked" : "wrong", `nothing of it kept: ${here.map((t) => `${t.is} ${t.say ?? ""}`)}`); continue; }
    if (T.grid) {
      for (const l of T.lines) { const c = l.cells, hit = own.some(({ k, r }) => { const vs = Object.values(r.row); return r.from.line === l.at && vs.some((v) => same(v, c.side)) && ((vs.some((v) => same(v, c.top)) && (c.box?.unread ? k.notes.some((s) => s.includes(c.box.unread)) || vs.some((v) => same(v, c.box.unread)) : vs.some((v) => same(v, c.box)))) || k.cols.some((y) => headKey(y.said) === headKey(c.top) && (c.box?.unread ? true : same(r.row[y.p], c.box)))); }); if (!hit) fail(`${c.side} at ${c.top}: ${JSON.stringify(c.box)} isn't there`, true); }
      put(why.length ? "wrong" : asked.length ? "asked" : "right", why.slice(0, 3).join("; "), figure); continue;
    }
    const kinds = new Set();
    for (const l of T.lines) {
      const mine = own.filter((x) => x.r.from.line === l.at && Object.keys(l.cells).filter((h) => colFor(x.k, h)).length * 2 >= Object.keys(l.cells).length).map((x) => [x, Object.keys(l.cells).filter((h) => colFor(x.k, h)).length]).sort((a, b) => b[1] - a[1]).map(([x]) => x), x = mine[0];
      if (!x) { if (!own.some((y) => y.k.notes.some((s) => /twice, word for word|differ/.test(s)))) fail(`line ${l.at} is lost`); continue; } kinds.add(x.k);
      for (const [h, is] of Object.entries(l.cells)) {
        const c = colFor(x.k, h), told = () => x.k.notes.some((s) => s.startsWith(`${c?.said ?? h}:`) || /differ/.test(s)) || asked.length > 0;
        if (!c) { if (is != null && !told() && !T.lines.every((m, i) => i === 0 || num(m.cells[h]) === num(T.lines[i - 1].cells[h]) + 1)) fail(`no ${h}`); continue; }
        const kept = x.r.row[c.p];
        if (is == null) { if (kept != null && kept !== false && !/^No /.test(String(kept)) && !told()) fail(`line ${l.at} ${h}: ${JSON.stringify(kept)} where there is nothing`, typeof kept !== "string"); continue; }
        if (is.unread) { if (kept != null && !same(kept, is.unread)) fail(`line ${l.at} ${h}: ${kept} for "${is.unread}"`, true); else if (kept == null && !told()) fail(`line ${l.at} ${h}: "${is.unread}" unsaid`); continue; }
        if (is.either) { if (kept != null && is.either.includes(kept)) fail(`line ${l.at} ${h}: took ${kept}, which nobody can tell`, true); else if (kept == null && !told()) fail(`${h}: left empty unsaid`); continue; }
        if (kept == null) { if (!told()) fail(`line ${l.at} ${h}: ${JSON.stringify(is)} is left empty unsaid`); continue; }
        const joined = x.k.spec.links?.some((y) => y.by === c.p) && same(coSaid(kept), coSaid(is)); if (!same(kept, is) && !joined && !told() && !(c.p === x.k.spec.key && fold(kept).startsWith(fold(is)))) fail(`line ${l.at} ${h}: ${JSON.stringify(kept)} for ${JSON.stringify(is)}`, typeof is === "number" || /^\d{4}-\d\d-\d\d$/.test(is));
      }
    }
    const extra = own.filter((x) => !others.some((o) => o.lines?.some((l) => l.at === x.r.from.line))); const alone = extra.filter((x) => !x.k.notes.some((s) => /by itself|by themselves/.test(s))); if (alone.length) fail(`${extra.length} made-up lines, such as line ${extra[0].r.from.line} ${JSON.stringify(Object.values(extra[0].r.row).slice(0, 3))}`);
    for (const k of kinds) { const name = fold(`${k.spec.name} ${k.spec.plural}`).replace(/[_-]/g, " "); const theirs = fold(`${T.file} ${T.tab ?? ""} ${others[0] === T ? "" : (T.headings ?? []).join(" ")}`).replace(/[_-]/g, " "); if (T.noun?.length && !T.noun.some((w) => name.includes(fold(w).replace(/s$/, ""))) && !(fold(k.spec.name).replace(/[_-]/g, " ").replace(/ lines?$| on your list$/, "").split(" ").every((w) => theirs.includes(w.slice(0, 5))))) fail(`called ${k.spec.name}`); }
    if (kinds.size > 1) fail(`split in ${kinds.size}`);
    for (const [h, to] of Object.entries(T.links ?? {})) for (const k of kinds) {
      const c = colFor(k, h), l = c && k.spec.links?.find((x) => x.by === c.p); if (["customer", "item", "supplier"].includes(to) && !got.known.some((x) => x.kind === (to === "supplier" ? "bills" : "invoices"))) continue; links.said += 1;
      if (!l) { links.missed.push(`${T.file}: ${h} -> ${to}`); continue; } const at = got.kinds.find((x) => x.id === l.to), of = at && shop.truth.filter((x) => at.rows.some((r) => r.from.file === x.file && (x.tab == null || r.from.tab == null || r.from.tab === x.tab))); if (l.to === to || of?.some((x) => x.noun?.some((w) => fold(to).includes(fold(w).replace(/s$/, "")) || fold(w).includes(fold(to)))) || at?.spec.links?.some((x) => x.to === to) || (at && fold(`${at.spec.name} ${at.spec.plural}`).includes(fold(to).split(" ")[0].replace(/s$/, "")))) links.found += 1; else fail(`${h} goes to ${l.to}, not ${to}`);
    }
    for (const k of kinds) for (const l of k.spec.links ?? []) { const c = k.cols.find((y) => y.p === l.by); if (!Object.keys(T.links ?? {}).some((h) => headKey(h) === headKey(c.said))) links.odd.push(`${T.file} ${T.tab ?? ""}: ${c.said} -> ${l.to}`); }
    put(why.length ? "wrong" : asked.length ? "asked" : "right", why.slice(0, 3).join("; "), figure);
  }
  return { rows, links };
}
