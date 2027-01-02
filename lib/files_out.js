/**
 * Files taken back out, and put back (docs/build/ONTOLOGY.md, "Everything at once"). What goes is kept beside the rest of the business's setup, squeezed, so one
 * press puts it back at once or weeks later, with everything newer that came in since still there. It is written down before a line of it leaves.
 *
 *   keepOut(before, after, { at, by, names, known, ids, drop, sent, last, more })   -> after, with what it lacks of before in setup.files_out
 *        known   [{ kind, name, at, rows, left }]    each kind of file Hubris reads itself: its lines before, and the lines left
 *        ids     the business's own kinds it touched; drop, sent, last, more: the pile, the files, setup.last_files and other keys to give back
 *   putRows(d, kind, still, value)     the lines of a kind saved unless a newer file came in meanwhile -> whether they were
 *   takeFileOut(d, kind, last, rows)   the last file of one kind out -> whether it went
 *   takeSheetOut(before, after, kind, by, at)   the last sheet of a kind of their own, out -> setup
 *   packOf(out)                        { ids, known }: the lists of their own, and the kinds of file, that went with one of setup.files_out
 *   putBack(d, at)                     -> { status, body: { said, ... } }
 *        d   { store, clientId, at, me, seat, files(), rowsOf, saveSetup(change), after(what, detail) -> view }
 * No clock and no network of its own.
 */
import { gunzipSync, gzipSync } from "node:zlib";
import { Stale } from "./agent_store.js";
import { addFile } from "./file_history.js";
import { mayTakeOut, sentOf, unsent } from "./files_sent.js";
import { DATED_KINDS } from "./last_file.js";
import { fold } from "./ontology.js";
import { sealOf } from "./own_sheet.js";

/** This many are kept to be put back, and this much of them in letters, since setup is read with every screen: the oldest goes for the next, never the newest. */
export const MOST_OUT = 12, MOST_KEPT = 8_000_000;
const fits = (outs) => { let sum = 0; return outs.slice(-MOST_OUT).toReversed().filter((o, i) => { sum += o.pack.length; return !i || sum <= MOST_KEPT; }).toReversed(); };
const pack = (x) => gzipSync(JSON.stringify(x)).toString("base64"), unpack = (s) => JSON.parse(gunzipSync(Buffer.from(s, "base64")).toString("utf8"));
const has = (o, k) => Object.hasOwn(o ?? {}, k), plural = (n, one) => `${n.toLocaleString("en-US")} ${one}${n === 1 ? "" : "s"}`;

/** Lines as they were beside the lines left: runs of lines still there, and the others whole. */
function lacks(rows, left) {
  const at = new Map(left.map((r, i) => [r.line, i])), runs = [], was = [];
  for (const r of rows) {
    const i = at.get(r.line), same = i != null && JSON.stringify(left[i]) === JSON.stringify(r), run = runs.at(-1);
    if (!same) was.push(r);
    if (same ? run && run[0] >= 0 && run[0] + run[1] === i : run && run[0] < 0) run[1] += 1; else runs.push([same ? i : -1, 1]);
  }
  return { runs, was };
}
const whole = ({ runs, was }, left) => { let n = 0; return runs.flatMap(([i, many]) => (i < 0 ? was.slice(n, n += many) : left.slice(i, i + many))); };

const PARTS = ["kinds", "entered", "pile", "own_sheets", "taken_out"];
const sliceOf = (s, id) => Object.fromEntries(PARTS.filter((p) => has(s[p], id)).map((p) => [p, s[p][id]]));

export function keepOut(before, after, { at, by, names, known = [], ids = [], drop = null, sent = [], last = {}, more = {} }) {
  const own = [...new Set(ids)].map((id) => ({ id, was: sliceOf(before, id), left: sealOf(sliceOf(after, id)) })), order = Object.keys(before.kinds ?? {});
  const stay = new Set((after.line_changes ?? []).map((c) => JSON.stringify(c))), changes = (before.line_changes ?? []).filter((c) => !stay.has(JSON.stringify(c)));
  const kept = { ...(changes.length ? { changes } : {}), known: known.map((k) => ({ kind: k.kind, name: k.name, at: k.at, left: sealOf(k.left), ...lacks(k.rows, k.left) })), own, order, drop, sent, last, more };
  return { ...after, files_out: fits([...(after.files_out ?? []), { at, by, names, pack: pack(kept) }]) };
}

/** Two saves at one moment: the lines are saved while they are still the ones this was worked out from, and never over a newer file's. */
export async function putRows(d, kind, still, value) {
  for (let n = 0; n < 8; n++) {
    if (sealOf(d.rowsOf((await d.files()).inputs, kind) ?? []) !== still) return false;
    try { await d.store.putInput(d.clientId, kind, value); return true; } catch (err) { if (!(err instanceof Stale)) throw err; }
  }
  return false;
}

export async function takeFileOut(d, kind, last, rows, change = (s) => s) {
  const { inputs } = await d.files(), had = d.rowsOf(inputs, kind) ?? [], was = { kind, name: inputs?.files?.[kind] ?? null, at: inputs?.received?.[kind] ?? null, rows: had, left: rows };
  const mine = (f) => f.name === last.name && f.kind === kind && Date.parse(f.at) === Date.parse(last.at);
  await d.saveSetup((s) => {
    const { [kind]: _gone, ...others } = s.last_files ?? {}, after = unsent(change({ ...s, last_files: others }), mine);
    return keepOut(s, after, { at: d.at, by: d.me, names: [last.name], known: [was], sent: sentOf(s).filter(mine), last: { [kind]: last }, more: { day_order: s.day_order?.[kind] ?? null, pictures: s.pictures?.[kind] ?? null } });
  });
  return putRows(d, kind, sealOf(had), { name: last.first ? null : last.was.name, rows, at: last.first ? d.at : last.was.at });
}

export function takeSheetOut(before, after, kind, { by, at }) {
  const last = before.own_sheets[kind], mine = (f) => f.kind === kind && f.at === last.at;
  return keepOut(before, unsent(after, mine), { at, by, names: [last.name], ids: [kind], sent: sentOf(before).filter(mine) });
}

/** One list of their own as it was, or where it changed since, what is here now with what went out put back beside it. */
function listBack(s, { id, was, left }) {
  if (has(s.kinds_off, id)) return s;
  const now = sliceOf(s, id), out = { ...s };
  if (sealOf(now) === left) { for (const p of PARTS) if (has(was, p)) out[p] = { ...(out[p] ?? {}), [id]: was[p] }; else if (has(out[p], id)) { const { [id]: _, ...rest } = out[p]; out[p] = rest; } return out; }
  const key = (now.kinds ?? was.kinds)?.key, name = (r) => fold(r?.[key]), mine = new Map((now.entered ?? []).map((r) => [name(r), r])), out_ = new Set((now.taken_out ?? []).map((o) => name(o.row)));
  const old = (was.entered ?? []).filter((r) => !out_.has(name(r))), had = new Set(old.map(name));
  out.kinds = { ...s.kinds, [id]: { ...was.kinds, ...now.kinds, properties: { ...was.kinds?.properties, ...now.kinds?.properties } } };
  out.entered = { ...s.entered, [id]: [...old.map((r) => mine.get(name(r)) ?? r), ...[...mine].filter(([k]) => !had.has(k)).map(([, r]) => r)] };
  for (const p of ["pile", "own_sheets"]) if (!has(s[p], id) && was[p]) out[p] = { ...(s[p] ?? {}), [id]: was[p] };
  return out;
}

export const packOf = (o) => { const kept = unpack(o.pack); return { ids: kept.own.map((x) => x.id), known: kept.known.map((k) => k.kind) }; };

export async function putBack(d, at) {
  const { inputs, setup } = await d.files(), o = (setup.files_out ?? []).find((x) => x.at === at);
  if (!o) return { status: 404, body: { say: "That is back already." } };
  if (!mayTakeOut(o.by, d.seat, d.me.id)) return { status: 403, body: { say: "Only the owner, or whoever took them out, can put them back." } };
  const kept = unpack(o.pack), newer = [], back = new Set();
  for (const k of kept.known) {
    const now = d.rowsOf(inputs, k.kind) ?? [], still = sealOf(now);
    if (still === k.left) { if (await putRows(d, k.kind, still, { name: k.name, rows: whole(k, now), at: k.at ?? d.at })) back.add(k.kind); else newer.push(k.kind); continue; }
    newer.push(k.kind);
    // a count, or what is owed, is a picture of one day: the newer one stays
    if (!DATED_KINDS.includes(k.kind) && now.length) continue;
    const old = k.was.map(({ last: _l, ...r }) => r), all = now.length ? addFile({ name: k.name, rows: old }, { kind: k.kind, name: inputs.files?.[k.kind] ?? "A newer file", rows: now.map(({ last: _l, ...r }) => r) }) : { name: k.name, rows: old };
    await putRows(d, k.kind, still, { name: all.name, rows: all.rows, at: inputs?.received?.[k.kind] && now.length ? inputs.received[k.kind] : k.at ?? d.at });
  }
  await d.saveSetup((s) => {
    let x = { ...s, files_out: (s.files_out ?? []).filter((y) => y.at !== at) };
    for (const one of kept.own) x = listBack(x, one);
    // and what it had changed is said again
    if (kept.changes) x.line_changes = [...(x.line_changes ?? []), ...kept.changes].sort((a, b) => (String(a.at) < String(b.at) ? -1 : String(a.at) > String(b.at) ? 1 : 0));
    const known = new Set(["customer", "supplier", "item", ...Object.keys(x.kinds ?? {})]), places = [...kept.order, ...Object.keys(x.kinds ?? {})];
    // in the order they stood, and a link to a list that is gone since is left off
    if (x.kinds) x.kinds = Object.fromEntries([...new Set(places)].filter((id) => has(x.kinds, id)).map((id) => { const k = x.kinds[id]; return [id, k.links?.some((l) => !known.has(l.to)) ? { ...k, links: k.links.filter((l) => known.has(l.to)) } : k]; }));
    // the last pile is the newest one, whichever was put back
    if (kept.drop && !(x.drop?.at > kept.drop.at)) x.drop = kept.drop;
    const last = Object.fromEntries(Object.entries(kept.last).filter(([k, v]) => v && back.has(k) && !has(x.last_files, k)));
    if (Object.keys(last).length) x.last_files = { ...(x.last_files ?? {}), ...last };
    for (const [part, v] of Object.entries(kept.more)) for (const kind of Object.keys(kept.last)) if (v && !has(x[part], kind)) x[part] = { ...(x[part] ?? {}), [kind]: v };
    const have = new Set(sentOf(x).map((f) => `${f.at}|${f.name}`)), again = kept.sent.filter((f) => !have.has(`${f.at}|${f.name}`));
    return { ...x, files_sent: [...sentOf(x), ...again].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0)) };
  });
  const view = await d.after("files_back", { files: o.names.length, names: o.names.slice(0, 60), out: at });
  return { status: 200, body: { view, said: `Back on your map: ${o.names.length === 1 ? o.names[0] : plural(o.names.length, "file")}.${newer.length ? " What came in since is still here." : ""}` } };
}
