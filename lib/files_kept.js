/**
 * What stands, worked out afresh from every file they sent (docs/build/TOGETHER.md, "Worked out afresh"). Where a column only may
 * be the number, one answer changes which lines are one: a line and the one that put it right are apart under one column and
 * together under another. Mending what stood can't find those, so the files are laid down again, in their order, with the
 * answers as they are now. The end depends on the files, their order and the answers, never on the way there.
 *
 *   laidOut(rows, kind, said, fresh?, answers?, pairs?) -> { rows, fresh, n, open }      rows as they stand with those answers, and the new
 *        file's lines read by the column that holds over all of them. n: the number the new file goes by (addFile's got.n), 0
 *        where no column is in question and nothing has to be laid down again. open: two lines of files sent before
 *        that nobody was asked about, since only this answer makes them look like one: [{ ...pair, n, file }]. Both count until
 *        the owner says, in answers: { "2_15": true }, of file 2's line 15, as addFile's fixes are. doubt: a column of the
 *        new file's whose numbers come back among the files before it, { heading, why }, to be asked about
 *        pairs: what they said of two supplier bills that may be one (lib/one_bill.js), held to at each step
 *   movedBy(was, rows, kind) -> { put, back }      the lines that took a place, and those that stand again, between the two
 *   movedSaid({ put, back, open }) -> words for the owner, "" where nothing did
 * Pure.
 */
import { addFile, nothing } from "./file_history.js";
import { filesIn, lastOf } from "./file_trail.js";
import { norm } from "./importer.js";
import { settled } from "./one_bill.js";
import { replaced } from "./whole_set.js";
import { asSaid, byItself, cameBack, columnsOf, numberOfKind, readAlike } from "./number_said.js";

const KINDS = ["invoices", "bills"], WHO = { invoices: ["who", "when"], bills: ["supplier", "when"] };
/** So many files, and so many lines set beside each other, at most: beyond it the oldest files count as what was here before. */
const FILES = 60, LINES = 400_000;
const plain = (rows) => rows.map(({ h: _h, void: _v, ...r }) => ({ ...r, ...(r.over ? { over: { ...r.over, row: plain([r.over.row])[0] } } : {}), ...(r.out ? { out: plain(r.out) } : {}) }));

export function laidOut(rows, kind, said, fresh = null, answers = {}, pairs = null) {
  const mine = rows ?? [], marked = (rs) => Boolean(rs?.some((r) => r.marked));
  if (!KINDS.includes(kind) || mine.some((r) => r.src) || !(marked(mine) || marked(fresh) || lastOf(mine))) {
    if (!numberOfKind(kind)) return { rows, fresh, n: 0, open: [] };
    const [had, now] = readAlike([asSaid(rows, kind, said), fresh], kind, said);
    return { rows: had, fresh: now, n: 0, open: [] };
  }
  const { base, files } = filesIn(mine), sure = Object.keys(said).filter((k) => said[k]);
  let seen = base.length, all = 0;
  const costs = files.map((f) => { const c = f.rows.length + Math.min(mine.length, seen); seen += f.rows.length; all += c; return c; });
  // a column nobody has been asked about, whose numbers come back from one file to the next, is no number in any of them
  let asked = null;
  for (let not = said, own = null; ;) {
    const lists = readAlike([asSaid(base, kind, not), ...files.map((f) => byItself(f.rows, kind, not)), ...(fresh ? [byItself(fresh, kind, not)] : [])], kind, not), open = [];
    own ??= lists.at(-1);
    let state = { name: null, rows: lists[0] }, doubt = null, left = all;
    for (const [i, f] of files.entries()) {
      doubt = cameBack(kind, state.rows, lists[i + 1], not, sure);
      if (doubt) break;
      const fixes = { had: {}, all: answers.all };
      for (const [line, is, day, cents, by = ""] of f.fixes ?? []) (fixes.had[line] ??= []).push({ is: is === 2 ? "old" : is === 1, day, cents, by });
      for (const [k, is] of Object.entries(answers)) if (k.startsWith(`${f.n}_`)) fixes[k.slice(k.indexOf("_") + 1)] = is;
      // sales with no numbers, taken in place of all that came before (lib/whole_set.js)
      if (f.set && state.rows.length) state = replaced(state, { name: f.name, rows: lists[i + 1], n: f.n });
      else state = addFile(state.rows.length ? state : null, { kind, name: f.name, rows: lists[i + 1], n: f.n }, fixes, not, sure, { back: f.back ?? null, pic: f.pic == null ? undefined : f.pic === 1, picked: true });
      if (kind === "bills") state.rows = settled(state.rows, pairs);
      open.push(...(state.did?.unsure ?? []).map((x) => ({ ...x, n: f.n, file: f.name })));
      if (f.voids.length) { const at = new Set(f.voids); state.rows = nothing(state.rows, (r) => r.h?.some((e) => at.has(`${e[0]}|${e[1]}`))); }
      left -= costs[i];
      if (files.length - i - 1 >= FILES || left > LINES) state.rows = plain(state.rows);
    }
    if (doubt) {
      if (fresh && !asked && columnsOf(fresh).some((h) => norm(h) === norm(doubt.heading))) asked = { doubt, fresh: own };
      not = { ...not, [norm(doubt.heading)]: false };
      continue;
    }
    return { rows: state.rows, fresh: fresh ? lists.at(-1) : fresh, n: lastOf(mine) + 1, open, ...(asked ?? {}) };
  }
}

const usd = (c) => `${c < 0 ? "-" : ""}$${(Math.abs(c) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
function placed(rows, kind) {
  const [who, day] = WHO[kind] ?? [], out = new Map(), at = (r) => [r[who], r[day], r.what, r.cents].join("|");
  const visit = (r) => {
    if (!r.over) return;
    const o = r.over.row, no = r.invoice ?? r.bill;
    out.set(`${at(r)}>${at(o)}`, { who: r[who], what: r.what, day: r[day], wasDay: o[day], cents: r.cents, wasCents: o.cents, ...(no ? { no } : {}) });
    visit(o);
  };
  for (const r of rows ?? []) visit(r);
  return out;
}
export function movedBy(was, rows, kind) {
  const a = placed(was, kind), b = placed(rows, kind);
  return { put: [...b].filter(([k]) => !a.has(k)).map(([, x]) => x), back: [...a].filter(([k]) => !b.has(k)).map(([, x]) => x) };
}
const NAMED = 3;
const each = (xs, say) => `${xs.slice(0, NAMED).map(say).join("; ")}${xs.length > NAMED ? `; and ${(xs.length - NAMED).toLocaleString("en-US")} more` : ""}`;
const named = (x) => `${x.who}, ${x.what}${x.no ? `, ${x.no}` : ""}`;
export function movedSaid({ put = [], back = [], open = [] }) {
  return [
    put.length ? `Put right: ${each(put, (x) => `${named(x)}, ${usd(x.wasCents)} is ${usd(x.cents)} now`)}.` : "",
    back.length ? `Both count again: ${each(back, (x) => `${named(x)}, ${usd(x.wasCents)} and ${usd(x.cents)}`)}.` : "",
    open.length ? `Both counted, though they may be one: ${each(open, (x) => `${named(x)}, ${usd(x.wasCents)} and ${usd(x.cents)}`)}. I'll ask with your next file.` : "",
  ].filter(Boolean).join(" ");
}
