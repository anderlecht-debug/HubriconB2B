/**
 * Files that wait on the owner's answer (docs/build/TOGETHER.md, "A file that waits"). A file Hubris had to ask about is not kept
 * until they answer, so what stands is what the files before it say, and nothing may read as if it were the newest. What is
 * remembered is that it came, in setup: waiting: [{ id, kind, name, from, to, lines, at, n, heads, print }]. print is a short mark of up
 * to 100 of its lines, so that it is known when they are in: never a name or an amount that could be read back. The file itself is not
 * kept: it is sent again. A place for it needs a table's rule changed, which waits (docs/build/TOGETHER.md).
 *
 *   waitMark({ kind, name, text, rows, at, n, heads })   one file asked about. n: how many answers it waits on; heads: the
 *                                        columns that might be its number, so an answer given since is known
 *   withWait(setup, mark), withoutWait(setup, { id, kind, text, rows, all })   the setup with it, or without those whose lines are in now that
 *                                        a file is kept (rows: its lines, all: every line kept of that kind), or those of a list of ids
 *   waitingView(setup, inputs)           { line, help, press, files: [{ id, name }], reach } for the page, or null
 *   filesWait(setup)                     "2 files wait on your answer, and nothing in them is counted yet: a.csv and b.csv.", or ""
 *   reachSaid(inputs)                    "Your invoices reach May 14, 2026. week 2.csv is waiting on an answer.", or ""
 *   billsSaid(inputs), waitsSaid(inputs, costs)   the same of supplier bills, and both in one, for a file or a note that leaves the screen
 * away: true on one that was not added, since it has no numbers and only some of its days' sales (lib/file_picture.js awaySaid): it is
 * said until a file covers those days, or they let it go.
 * Pure.
 */
import { businessKey, norm } from "./importer.js";
import { salesSaid } from "./one_sale.js";

const MOST = 60;
const DAY_OF = { invoices: "when", bills: "when", purchase_orders: "ordered" };
const CALLED = { invoices: "invoices", bills: "supplier bills", purchase_orders: "purchase orders", receivables: "open invoices" };
const M = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const day = (iso, year = false) => `${M[+iso.slice(5, 7) - 1]} ${+iso.slice(8, 10)}${year ? `, ${iso.slice(0, 4)}` : ""}`;
const listed = (xs) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);
const n$ = (n) => n.toLocaleString("en-US");

function span(kind, rows) {
  let from = null, to = null;
  for (const r of rows ?? []) { const d = r?.[DAY_OF[kind]]; if (!d) continue; if (!from || d < from) from = d; if (!to || d > to) to = d; }
  return from ? { from, to } : {};
}
/** The same words of a file, the same id: it only tells one file from another. */
export function idOf(text) {
  let a = 0x811c9dc5, b = 0x1000193;
  for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193); b = Math.imul(b ^ c, 0x5bd1e995); }
  return `${text.length.toString(36)}-${(a >>> 0).toString(36)}${(b >>> 0).toString(36)}`;
}

const hash = (s) => { let a = 0x811c9dc5; for (let i = 0; i < s.length; i++) a = Math.imul(a ^ s.charCodeAt(i), 0x01000193); return (a >>> 0).toString(36); };
const fold = (s) => String(s ?? "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
/** A line as who, which day and what, and with its amount: by its words, or by its code where a file has only that. */
const lineOf = (kind, r, what) => { const key = [businessKey(r.who ?? r.supplier ?? ""), r[DAY_OF[kind]] ?? "", fold(what)].join("|"); return [hash(key), hash(`${key}|${r.cents ?? r.qty ?? ""}`)]; };
const counted = (xs) => { const by = new Map(); for (const x of xs) by.set(x, (by.get(x) ?? 0) + 1); return by; };
const some = (xs) => (xs.length <= 100 ? xs : Array.from({ length: 100 }, (_, i) => xs[Math.floor((i * xs.length) / 100)]));
/** The lines of a file nobody could read yet, as they are written, under its headings. */
const written = (text) => String(text ?? "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean).slice(1).map(hash);
const dated = (kind, rows) => Boolean(DAY_OF[kind] && rows?.length);
const printOf = (kind, rows, text) => some([...counted(dated(kind, rows) ? rows.map((r) => lineOf(kind, r, r.what || r.code).join(".")) : written(text))].map(([k, n]) => (n > 1 ? `${k}*${n}` : k)));

export const waitMark = ({ kind = null, name, text, rows = [], at, n = 1, heads = [] }) => ({ id: idOf(text), kind, name: String(name || "your file").slice(0, 200), ...span(kind, rows), lines: rows.length, at, n, print: printOf(kind, rows, text), ...(heads.length ? { heads: heads.map(norm) } : {}) });
const marks = (setup) => (Array.isArray(setup?.waiting) ? setup.waiting : []).filter((w) => w?.id && w.name);

/** Every line that is in, whatever it is called there, and those a newer line took the place of. */
function linesIn(got) {
  const all = [], say = (r) => { const by = [...new Set([r.what || r.code, r.code || r.what])]; for (const w of by) all.push(lineOf(got.kind, r, w)[1]); if (r.over) say(r.over.row); for (const o of r.out ?? []) say(o); };
  for (const r of got.all ?? got.rows ?? []) say(r);
  return { all: counted(all), here: new Set((got.rows ?? []).flatMap((r) => [r.what || r.code, r.code || r.what].map((w) => lineOf(got.kind, r, w)[0]))), text: counted(written(got.text)) };
}
/** Settled where its lines are in: the same file, or each of its lines kept, or said again at a newer figure by the file just kept. */
function settles(got, w, lines) {
  if (got.id === w.id) return true;
  if (w.away && w.kind === got.kind && w.from) { const has = span(got.kind, got.rows); if (has.from && has.from <= w.from && has.to >= w.to) return true; }
  if (!w.print?.length) return false;
  return w.print.every((p) => {
    const [mark, n = "1"] = p.split("*"), [key, whole] = mark.split(".");
    return whole ? w.kind === got.kind && ((lines.all.get(whole) ?? 0) >= +n || lines.here.has(key)) : (lines.text.get(mark) ?? 0) >= +n;
  });
}
const put = (setup, waiting) => { const { waiting: _was, ...rest } = setup ?? {}; return waiting.length ? { ...rest, waiting } : rest; };
export const withWait = (setup, mark) => put(setup, [...marks(setup).filter((w) => w.id !== mark.id && !(w.name === mark.name && w.kind === mark.kind && w.from === mark.from && w.to === mark.to)), mark].slice(-MOST));
export function withoutWait(setup, got) {
  const lines = Array.isArray(got) || !marks(setup).length ? null : linesIn(got);
  return put(setup, marks(setup).filter((w) => (Array.isArray(got) ? !got.includes(w.id) : !settles(got, w, lines))));
}

/** Answered since, by what they said of another file: it only has to be sent again. */
const known = (setup, w) => Boolean(w.heads?.length) && w.heads.every((h) => Object.hasOwn(setup?.numbers?.[w.kind] ?? {}, h));
const days = (ws) => { const f = ws.map((w) => w.from).sort()[0], t = ws.map((w) => w.to).sort().at(-1); return f === t ? `from ${day(f)}` : `from ${day(f)} to ${day(t)}`; };
function whose(ws) {
  const dated = Object.keys(CALLED).map((k) => [k, ws.filter((w) => w.kind === k && w.from)]).filter(([, xs]) => xs.length), rest = ws.filter((w) => !dated.some(([, xs]) => xs.includes(w)));
  return listed([...dated.map(([k, xs]) => `your ${CALLED[k]} ${days(xs)}`), ...(rest.length > 2 ? [`${n$(rest.length)} files you sent`] : rest.map((w) => w.name))]);
}
/** Several files that wait on the same column wait on one answer. */
const answers = (ws) => new Set(ws.filter((w) => w.heads).map((w) => `${w.kind}|${w.heads.join("|")}`)).size + ws.filter((w) => !w.heads).reduce((t, w) => t + (w.n ?? 1), 0);
/** A sentence starts with a capital, a file with its own name. */
const up = (s) => s.replace(/^your /, "Your ");

/** Files that were not added, in one line: which, why, and the one export that settles them all. */
function awayLine(ws) {
  const names = [...new Set(ws.map((w) => w.name))], bills = ws.every((w) => w.kind === "bills"), one = bills ? "bill" : "sale";
  return { line: `${names.length > 4 ? `${n$(names.length)} files` : listed(names)} ${names.length === 1 ? "wasn't" : "weren't"} added.`,
    help: `Without ${bills ? "bill" : "invoice"} numbers, we can't tell a new ${one} from a changed one. Export every ${one} ${days(ws)} and drop it in.` };
}
export function waitingView(setup, inputs = null) {
  const every = marks(setup).sort((a, b) => String(a.from ?? a.at).localeCompare(String(b.from ?? b.at))), all = every.filter((w) => !w.away), gone = every.filter((w) => w.away);
  if (!every.length) return null;
  const away = gone.length ? awayLine(gone) : null, ids = every.map(({ id, name }) => ({ id, name })), reach = reachSaid({ ...inputs, setup });
  if (!all.length) return { ...away, press: "Send that export", out: "Let it go", files: ids, reach };
  const open = all.filter((w) => !known(setup, w)), ws = open.length ? open : all, one = ws.length === 1 && !ws[0].from, a = answers(ws), names = [...new Set(all.map((w) => w.name))];
  const files = names.length > 4 ? `the ${n$(names.length)} files (${listed(names)})` : listed(names), them = all.length === 1 ? "it" : "them";
  return {
    line: `${up(whose(ws))} ${one ? "is" : "are"} ${open.length ? `waiting on ${a === 1 ? "one answer" : `${n$(a)} answers`}` : "ready to go in"}.`,
    help: (open.length ? `Nothing in ${them} is counted yet. Send ${files} again and answer there.` : `You've answered what I asked. Send ${files} again and ${all.length === 1 ? "it goes" : "they go"} in.`) + (away ? ` ${away.line} ${away.help}` : ""),
    press: all.length === 1 ? "Send it again" : "Send them again",
    files: ids, reach,
  };
}

const reach = (inputs, kinds, rows, kind, what) => {
  const ws = marks(inputs?.setup).filter((w) => kinds.includes(w.kind)), { to } = span(kind, rows);
  if (!ws.length || !to) return "";
  if (ws.every((w) => w.away)) return `Your ${what} reach ${day(to, true)}. ${ws.length === 1 ? `${ws[0].name} wasn't` : `${n$(ws.length)} more files weren't`} added.`;
  const on = ws.every((w) => known(inputs.setup, w)) ? "waiting to be sent again" : "waiting on an answer";
  return `Your ${what} reach ${day(to, true)}. ${ws.length === 1 ? `${ws[0].name} is` : `${n$(ws.length)} more files are`} ${on}.`;
};
/** How many files wait, and which, for the page of what came in. */
export function filesWait(setup) {
  const names = [...new Set(marks(setup).filter((w) => !w.away).map((w) => w.name))];
  return names.length ? `${names.length === 1 ? "One file waits" : `${n$(names.length)} files wait`} on your answer, and nothing in ${names.length === 1 ? "it" : "them"} is counted yet: ${listed(names)}.` : "";
}
/** Said wherever money owed is said, while a file that may hold newer invoices or payments waits. A bill or an order waiting changes nothing of it. */
const both = (...xs) => xs.filter(Boolean).join(" ");
/** With it, how many sales may be counted twice until they say (lib/one_sale.js). */
export const reachSaid = (inputs) => both(reach(inputs, [null, "invoices", "receivables"], inputs?.rows, "invoices", "invoices"), salesSaid(inputs?.rows, inputs?.setup?.sales, "invoices"));
/** And wherever what they buy is said, while a file of supplier bills waits. */
export const billsSaid = (inputs) => both(reach(inputs, ["bills"], inputs?.bills, "bills", "supplier bills"), salesSaid(inputs?.bills, inputs?.setup?.sales, "bills"));
/** Both, for what leaves the screen: a download, a morning note. costs: may this person see what things cost? */
export const waitsSaid = (inputs, costs = true) => [reachSaid(inputs), costs ? billsSaid(inputs) : ""].filter(Boolean).join(" ");
