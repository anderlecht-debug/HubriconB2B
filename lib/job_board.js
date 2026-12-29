/**
 * A shop's own job board, told from what stands on it (docs/build/ONTOLOGY.md, "Everything at once"): work for somebody, on its way to being done. It is never
 * sales, whatever prices stand on it, so nobody is asked for its invoice dates. Three things people do to such a sheet are put right before it is read.
 *
 *   isBoard({ heads, said, unheaded })   whether a list is the shop's jobs. said: what its file, its tab and the lines over it say
 *   withHeads(table)                a list with no headings: its first line is a line like the rest, and its columns go by their letters
 *   fromStages(table)               a column a stage ("To set", "On press", "Ready") or a weekday, and a job in every box: one line a job
 *   withYears(values)               "Aug 28" among days that all say 2026 is Aug 28, 2026. Where none says a year, or two are said, they stay as written
 * Pure.
 */
import { dayIn, fold } from "./ontology.js";

const plain = (h) => fold(String(h ?? "").replace(/([a-z])([A-Z])/g, "$1 $2")).replace(/#/g, " number ").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const FOR = /^(?:for|for who|for whom|who for|whose|who)$|\b(?:customer|cust|client|sold to|buyer)\b/, NAME = /^name$/, JOB = /^(?:the )?(?:jobs?|work orders?|wo|w o|job tickets?)(?: (?:number|no|id|name|ticket))?$/;
const WANTED = /\b(?:due|need(?:ed|s)?|wanted|promis\w*|deadline|ship(?:s|ping)?(?: (?:date|by|day|on))?|set by|finish by|out by|deliver by|ready by|in hands?|event)\b|^(?:sew|press|kiln|bend|run|cut|start|install|set|build|print|weld|paint|assembly) (?:date|day|by)$|^when$/;
const STEP = /\b(?:status|stage|step|progress|where it is|where it s at|action|operation|next|done|finished|started|hold|percent done|station)\b|^(?:state|at|where|how far|how far along)$/;
/** What a file, a tab or a line over it calls the shop's own work. */
const CALLED = /\b(?:jobs?|work ?orders?|wip|work in (?:progress|process)|board|work ?list|bench|floor|production|in (?:the )?shop|repairs?|builds?|build list|backlog|to (?:do|cut|sew|engrave|print|weld|build|finish|paint|set|press|run|make|polish|assemble))\b/;
/** Work that is another list of theirs, and what only an invoice, a bill or an offer says. */
const NOT_CALLED = /\b(?:quotes?|quoted|estimates?|bids?|invoices?|sales|bills?|route|delivery|deliveries|driver|rentals?|hire|samples?|returns?|warranty|calibration|maintenance|purchase|purchases|po|pos|supplier|vendor|stock|inventory|history|closed|price|cost|costing|skate|boarding)\b/;
const NOT_HEAD = /\b(?:invoice|inv|bill)(?: (?:number|no|id|date|day))?$|\b(?:supplier|vendor|expires|valid|return\w*|rma|warranty|rent\w*|truck|route|driver|stop)\b/;

export function isBoard({ heads, said, unheaded = false }) {
  const hs = heads.map(plain).filter(Boolean), words = plain(said), some = (rx) => hs.some((h) => rx.test(h)); if (some(NOT_HEAD)) return false;
  if (unheaded) return CALLED.test(words) && !NOT_CALLED.test(words);
  const known = CALLED.test(words) && !NOT_CALLED.test(words), who = some(FOR) || (known && some(NAME)), job = some(JOB), moving = some(WANTED) || some(STEP), called = known;
  return job ? (who || moving) && (called || (who && moving)) : who && moving && called;
}

const FIGURE = /^[-$€£(]*\d[\d,.]*%?\)?$/, letter = (i) => (i >= 26 ? letter(Math.floor(i / 26) - 1) : "") + String.fromCharCode(65 + (i % 26));
const day = (v) => !/^\d+(?:\.\d+)?$/.test(v) && Boolean(dayIn(v, null) || dayIn(v, "d"));
export function withHeads(t) {
  if (t.way || t.cols || t.under || t.units || t.body.length < 2) return t;
  const width = Math.max(t.heads.length, ...t.body.map((r) => r.cells.length)), under = (i) => t.body.map((r) => String(r.cells[i] ?? "").trim()).filter(Boolean), most = (vs, is) => vs.length > 1 && vs.filter(is).length >= vs.length * 0.8;
  const cols = Array.from({ length: width }, (_, i) => i), dated = cols.filter((i) => most(under(i), day)); let body = t.body;
  if (!t.bare) {
    // a day stands where the heading of a column of days would: that line is one of the lines
    const first = t.heads.map((h) => String(h ?? "").trim()); const again = cols.filter((i) => /\p{L}{2}/u.test(first[i] ?? "") && under(i).some((v) => fold(v) === fold(first[i])));
    // so it is where two of its words stand again under themselves ("not started", "Ray"), and not all of them, as where a page prints its headings twice
    if (!dated.some((i) => day(first[i] ?? "")) && !(again.length > 1 && again.length < first.filter(Boolean).length)) return t;
    if (!first.every((h, i) => !h || !dated.includes(i) || day(h)) || !first.every((h, i) => !h || !most(under(i), (v) => FIGURE.test(v)) || FIGURE.test(h))) return t;
    body = [{ line: t.head, cells: first }, ...t.body];
  } else {
    // nothing over it at all: only lines that all hold the same few things are a list
    const full = body.filter((r) => r.cells.filter(Boolean).length > 1); if (body.length < 3 || full.length < body.length || !dated.length || !cols.some((i) => most(under(i), (v) => /\p{L}{2}/u.test(v)))) return t;
  }
  const heads = cols.map((i) => (!body.some((r) => r.cells[i]) ? "" : dated.length === 1 && dated[0] === i ? "Day" : `Column ${letter(i)}`));
  return { ...t, bare: false, heads, head: body[0].line, body, unheaded: true };
}

const STAGE = /^(?:to \p{L}+|(?:on|in|at)(?: the)? \p{L}+(?: \p{L}+)?|\p{L}{2,}ing(?: \p{L}+)?|ready(?: \p{L}+){0,2}|done|finished|shipped|completed?|hold|new|backlog|(?:not )?started|waiting(?: \p{L}+){0,2}|next(?: up)?|today|this week|next week|later|queue)$/u, WEEKDAY = /^(?:mon|tues?|wed(?:nes)?|thu(?:rs?)?|fri|sat(?:ur)?|sun)(?:day)?$/;
export function fromStages(t) {
  if (t.way || t.bare || t.unheaded) return t; const at = t.heads.flatMap((h, i) => (h ? [i] : [])), hs = at.map((i) => plain(t.heads[i])), days = hs.every((h) => WEEKDAY.test(h));
  if (at.length < 3 || !(days || hs.every((h) => STAGE.test(h)))) return t;
  const boxes = t.body.flatMap((r) => at.flatMap((i) => { const v = String(r.cells[i] ?? "").trim(); return v ? [{ line: r.line, i, v }] : []; }));
  // a tick, an hour or a figure under each is how far a line has come, and no job
  if (boxes.length < 3 || boxes.some((b) => !/\p{L}{3}/u.test(b.v) || day(b.v)) || new Set(boxes.map((b) => fold(b.v))).size < boxes.length * 0.8 || t.body.some((r) => r.cells.some((c, i) => c && !t.heads[i]))) return t;
  return { ...t, heads: ["Job", days ? "Weekday" : "Stage"], raw: t, staged: true, body: boxes.sort((a, b) => a.i - b.i || a.line - b.line).map((b) => ({ line: b.line, cells: [b.v, t.heads[b.i]] })) };
}

const MONTH = /^(?:\p{L}{3,9}day,? |\p{L}{3},? )?(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.? \d{1,2}(?:st|nd|rd|th)?$/iu, SHORT = /^\d{1,2}\/\d{1,2}$/;
export function withYears(values) {
  const vs = values.map((v) => String(v ?? "").replace(/\s+/g, " ").trim()), bare = (v) => MONTH.test(v) || SHORT.test(v), full = vs.filter((v) => v && !bare(v)), years = new Set();
  if (!vs.some(bare) || !full.length) return null;
  for (const v of full) { if (/^\d+(?:\.\d+)?$/.test(v)) return null; const d = dayIn(v, null) ?? dayIn(v, "d"); if (!d) return null; years.add(d.slice(0, 4)); }
  if (years.size !== 1) return null; const [y] = years;
  return vs.map((v) => (SHORT.test(v) ? `${v}/${y}` : bare(v) ? `${v.replace(/(\d)(?:st|nd|rd|th)$/i, "$1")}, ${y}` : v));
}
/** Whether these are days, and none of them says its year. */
export const yearless = (vs) => vs.length > 1 && vs.every((v) => MONTH.test(v) || (SHORT.test(v) && Number(v.split("/")[0]) <= 31 && Number(v.split("/")[1]) <= 31)) && vs.some((v) => MONTH.test(v) || Number(v.split("/")[1]) > 12);
