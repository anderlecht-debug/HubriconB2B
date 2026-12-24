/**
 * Files that wait on the owner's answer (docs/build/TOGETHER.md, "A file that waits"). A file Hubris had to ask about is not kept
 * until they answer, so what stands is what the files before it say, and nothing may read as if it were the newest. What is
 * remembered is that it came, in setup: waiting: [{ id, kind, name, from, to, lines, at, n, heads }]. The file itself is not
 * kept: it is sent again. A place for it needs a table's rule changed, which waits (docs/build/TOGETHER.md).
 *
 *   waitMark({ kind, name, text, rows, at, n, heads })   one file asked about. n: how many answers it waits on; heads: the
 *                                        columns that might be its number, so an answer given since is known
 *   withWait(setup, mark), withoutWait(setup, { id, kind, name, rows })   the setup with it, or without those a kept file settles, or those of a list of ids
 *   waitingView(setup, inputs)           { line, help, press, files: [{ id, name }], reach } for the page, or null
 *   reachSaid(inputs)                    "Your invoices reach May 14, 2026. week 2.csv is waiting on an answer.", or ""
 * Pure.
 */
import { norm } from "./importer.js";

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

export const waitMark = ({ kind = null, name, text, rows = [], at, n = 1, heads = [] }) => ({ id: idOf(text), kind, name: String(name || "your file").slice(0, 200), ...span(kind, rows), lines: rows.length, at, n, ...(heads.length ? { heads: heads.map(norm) } : {}) });
const marks = (setup) => (Array.isArray(setup?.waiting) ? setup.waiting : []).filter((w) => w?.id && w.name);

/** A kept file settles a waiting one that is the same file, put right or not, or whose days and lines it holds. */
function settles(got, w) {
  if (got.id === w.id) return true;
  if (w.kind && w.kind !== got.kind) return false;
  if (!w.from) return got.name === w.name;
  const at = span(got.kind, got.rows);
  return Boolean(at.from) && at.from <= w.from && at.to >= w.to && (got.name === w.name || (got.rows?.length ?? 0) >= w.lines);
}
const put = (setup, waiting) => { const { waiting: _was, ...rest } = setup ?? {}; return waiting.length ? { ...rest, waiting } : rest; };
export const withWait = (setup, mark) => put(setup, [...marks(setup).filter((w) => w.id !== mark.id && !(w.name === mark.name && w.kind === mark.kind && w.from === mark.from && w.to === mark.to)), mark].slice(-MOST));
export const withoutWait = (setup, got) => put(setup, marks(setup).filter((w) => (Array.isArray(got) ? !got.includes(w.id) : !settles(got, w))));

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

export function waitingView(setup, inputs = null) {
  const all = marks(setup).sort((a, b) => String(a.from ?? a.at).localeCompare(String(b.from ?? b.at)));
  if (!all.length) return null;
  const open = all.filter((w) => !known(setup, w)), ws = open.length ? open : all, one = ws.length === 1 && !ws[0].from, a = answers(ws), names = [...new Set(all.map((w) => w.name))];
  const files = names.length > 4 ? `the ${n$(all.length)} files` : listed(names), them = all.length === 1 ? "it" : "them";
  return {
    line: `${up(whose(ws))} ${one ? "is" : "are"} ${open.length ? `waiting on ${a === 1 ? "one answer" : `${n$(a)} answers`}` : "ready to go in"}.`,
    help: open.length ? `Nothing in ${them} is counted yet. Send ${files} again and answer there.` : `You've answered what I asked. Send ${files} again and ${all.length === 1 ? "it goes" : "they go"} in.`,
    press: all.length === 1 ? "Send it again" : "Send them again",
    files: all.map(({ id, name }) => ({ id, name })), reach: reachSaid({ ...inputs, setup }),
  };
}

/** Said wherever money owed is said, while a file that may hold newer invoices or payments waits. A bill or an order waiting changes nothing of it. */
export function reachSaid(inputs) {
  const ws = marks(inputs?.setup).filter((w) => !w.kind || ["invoices", "receivables"].includes(w.kind)), { to } = span("invoices", inputs?.rows);
  if (!ws.length || !to) return "";
  const on = ws.every((w) => known(inputs.setup, w)) ? "waiting to be sent again" : "waiting on an answer";
  return `Your invoices reach ${day(to, true)}. ${ws.length === 1 ? `${ws[0].name} is` : `${n$(ws.length)} more files are`} ${on}.`;
}
