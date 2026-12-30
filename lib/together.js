/**
 * The whole business with what moved (docs/build/TOGETHER.md): which files came in, and for the one picked, the drawing of
 * everything the business stands on, lit where that file moved it. Read from the client's own log and worked out on the
 * map as this person may see it (lib/access.js). Server only.
 *
 *   ontOf(inputs)                 the map of these files, the one the agent and Today read (lib/own.js mapOf)
 *   keepPassage({ store, clientId, pass, view, at })   the last stage, and the record written to the log
 *   movedAnswer({ store, clientId, inputs, seat, asked, now, me, pieces, live })   the screen's HTML. pieces: the software that is on, as lib/built/on_map.js
 *                                 gives it; live: what each connection shows (lib/owner_live.js liveList)
 *   trailAnswer({ store, clientId, inputs, seat, thing, key, now })   one thing followed back to its lines, and on to Today
 *   movedWiring(rec, { inputs, ont, seat, lists, pieces })     what lib/build_page.js draws
 */
import { allIn } from "./came_in.js";
import { outsOf } from "./files_sent.js";
import { aiSaid } from "./worked_out.js";
import { noted, twice } from "./ai_yes.js";
import { pairsHtml } from "./one_bill.js";
import { lastDay } from "./last_day.js";
import { blind, listFor } from "./access_lists.js";
import { byFile, fileAt, fromOf, standsOn } from "./build_map.js";
import { firstFile } from "./file_history.js";
import { gapsOf } from "./map_gaps.js";
import { localNow } from "./local_time.js";
import { mapOf, namedLists } from "./own.js";
import { businessHref, mapFor } from "./owner_business.js";
import { LINES_OF, PASSED, mayOpen, passagesOf, seenPassage } from "./passage.js";
import { choicesOf } from "./number_said.js";
import { filesWait } from "./waiting.js";
import { STATE } from "./build_page.js";
import { STILL, hermesLine, movedScreen, onToday, todaySaid, trailScreen } from "./passage_page.js";
import { listRows, rowsSeen } from "./work.js";

const DAY = 86400000;
/** How far back a file can be opened, and how many are offered. */
export const KEPT_DAYS = 60, FILES_SHOWN = 8, BUILDS = 7, KINDS = 8;

export const ontOf = (inputs) => mapOf(inputs, lastDay(inputs?.rows, inputs?.today) || null);

/** The map before a file, read as of the day the map after it is, or null where no file had come in yet (lib/passage.js laid). */
export const mapBefore = (inputs) => (["rows", "bills", "pos", "sheet"].some((k) => inputs?.[k]?.length) ? (asOf) => mapOf(inputs, asOf) : null);

/** The files that came in, newest first, each with the day it was taken out again where it was. */
export async function cameIn(store, clientId, now) {
  if (!store.logged) return [];
  const lines = await store.logged(clientId, { whats: [PASSED, "file_out", "files_back"], from: new Date(Date.parse(now) - KEPT_DAYS * DAY).toISOString() });
  const recs = passagesOf(lines);
  for (const o of lines.filter((l) => l.what === "file_out")) { const r = recs.find((x) => x.at < o.at && x.kind === o.detail?.kind && !x.out); if (r) r.out = o.at; }
  // put back since: in again
  for (const b of lines.filter((l) => l.what === "files_back")) for (const r of recs) if (r.out && Date.parse(r.out) === Date.parse(b.detail?.out)) delete r.out;
  return recs;
}

/** Today as it stands after the file, then the record in the log. A picture that can't be kept never costs the file. */
export async function keepPassage({ store, clientId, pass, view, at, sent = null }) {
  try {
    const before = (await twice(() => cameIn(store, clientId, at)))[0] ?? null;
    // every one Today counts, and the names of those it holds beside the ones it shows first
    let gaps = [...(view?.gaps ?? []), ...(view?.restGaps ?? []).map((g) => ({ ...g, later: true }))], all = (view?.gaps?.length ?? 0) + (view?.moreGaps ?? 0) + (view?.unpaidMore?.more ?? 0);
    // still in setup, Today has not opened: the same gaps it will open on, worked out now
    if (view?.state === "setup") { const inputs = await twice(() => store.inputs(clientId)); gaps = inputs.rows?.length ? gapsOf({ inputs, ont: ontOf(inputs), asOf: lastDay(inputs?.rows, inputs?.today), kept: inputs.own ?? [], right: inputs.setup?.right, today: inputs.today }) : []; all = gaps.length; }
    await pass.today(gaps, before, all);
    const rec = pass.record();
    if (!rec.read) return null;
    await noted(store, { client_id: clientId, at: at.toISOString(), trigger: "owner", what: PASSED, detail: { ...rec, ...(sent ? { sent } : {}) } });
    return { ...rec, at: at.toISOString() };
  } catch (err) { console.error(`together: the picture of a file was not kept: ${err?.message ?? err}`); return null; }
}

const SOURCE = { invoices: "invoices", receivables: "invoices", bills: "bills", purchase_orders: "purchase orders", stock_count: "stock count" };
/** The kind of file each source on the drawing is, to know whether this person may look into it. */
const KIND = { invoices: "invoices", bills: "bills", "purchase orders": "purchase_orders", "stock count": "stock_count" };
const n$ = (n) => n.toLocaleString("en-US"), linesSaid = (n) => `${n$(n)} ${n === 1 ? "line" : "lines"}`;

export function movedWiring(rec, { inputs, ont, seat, lists: kept, pieces = [], gaps = null }) {
  // the software that is on beside the lists, one row of builds: each opens where it is worked in
  const lists = [...pieces.map((p) => ({ name: p.name, piece: p })), ...kept];
  const hid = (k) => !Object.hasOwn(ont.kinds, k) || Boolean(ont.hides?.(k)), moved = new Map((rec?.map?.kinds ?? []).filter((k) => k.news || k.touched).map((k) => [k.kind, k]));
  const said = new Map((rec?.lists?.rows ?? []).map((l) => [l.name, l])), began = Boolean(rec?.began ?? rec?.first), did = (l) => Boolean(l && (l.on || l.off || l.changed || (l.start && began)));
  const now = gaps ?? rec?.today?.gaps ?? [], fresh = now.filter((g) => g[2]).length, total = gaps ? now.length : onToday(rec?.today);
  // what the file moved comes first, so a long row of software never leaves it out
  const shown = [...lists].sort((a, b) => did(said.get(b.name)) - did(said.get(a.name))).slice(0, BUILDS), reads = shown.map((l) => (l.piece ? [...new Set([...l.piece.reads, ...l.piece.keeps])] : standsOn(l.own, inputs, ont)).filter((k) => !hid(k)));
  const seeks = [...new Set(now.flatMap((g) => [g[3]?.[0], ...(g[4] ?? [])]).filter((k) => k && !hid(k)))];
  const drawn = [...new Set([...moved.keys(), ...reads.flat(), ...seeks])].filter((k) => !hid(k) && ont.things(k).length);
  // no one file to follow and nothing built on it yet: the kinds that are there, never an empty column
  const on = rec || drawn.length ? drawn : Object.keys(ont.kinds).filter((k) => !hid(k) && !SPARE.has(k) && ont.things(k).length).slice(0, KINDS);
  const from = (k) => fromOf(ont, k), src = rec && SOURCE[rec.kind];
  const ids = [...new Set([...on.map(from), ...(src ? [src] : [])])].sort(byFile);
  const kinds = on.sort((a, b) => ids.indexOf(from(a)) - ids.indexOf(from(b))).map((k) => {
    const m = moved.get(k);
    return { kind: k, name: LINES_OF[k]?.called[1] ?? ont.kinds[k].plural, n: ont.things(k).length, have: true, ...(rec ? { moved: Boolean(m) } : {}),
      ...(m ? { says: [m.news ? `${n$(m.news)} new` : "", m.touched ? `${n$(m.touched)} updated` : ""].filter(Boolean).join(", ") } : {}) };
  });
  const files = ids.map((id) => {
    const f = fileAt(id), rows = f.rows?.(inputs), own = id === src, mine = !KIND[id] || mayOpen(KIND[id], seat);
    return { id, name: f.name, icon: f.icon, n: rows?.length ?? null, have: f.rows ? Boolean(rows?.length) : true, file: null, ...(rec ? { moved: own } : {}),
      says: !mine ? "In Hubris" : own && rec.beside ? (rec.beside.first ? `${n$(rec.read.lines)} ${rec.read.lines === 1 ? "line" : "lines"}` : `${[rec.beside.added ? `${n$(rec.beside.added)} new` : "", rec.beside.changed ? `${n$(rec.beside.changed)} changed` : ""].filter(Boolean).join(", ") || "Nothing new"}, ${n$(rec.beside.now)} ${rec.beside.now === 1 ? "line" : "lines"} in all`) : rows ? `${n$(rows.length)} ${rows.length === 1 ? "line" : "lines"}` : id === "entered" ? "Kept in Hubris" : linesSaid(on.filter((k) => from(k) === id).reduce((n, k) => n + ont.things(k).length, 0)) };
  });
  const builds = shown.map((l) => { if (l.piece) return { name: l.name, state: l.piece.gone ? "lacks" : "on", href: businessHref({ piece: l.piece.id }), says: l.piece.gone ? STATE.lacks : "Running", ...(rec ? { moved: false } : {}) }; const s = said.get(l.name), whose = aiSaid(l.own) ? { ai: true } : {}; if (l.still) return { name: l.name, ...whose, ...STILL[l.still], href: businessHref({ build: l.name }), ...(rec ? { moved: false } : {}) }; return { name: l.name, ...whose, state: "on", today: l.total, href: businessHref({ build: l.name }), ...(rec ? { moved: did(s) } : {}),
    says: todaySaid(l.total, s?.start ? null : s) }; });
  // what Hubris looks for without being asked is on the drawing too, reading the kinds the things it found stand on
  if (now.length) builds.push({ name: "What Hubris watches for", state: "on", icon: "alert", href: "#today", says: `${n$(total)} found today`, ...(rec ? { moved: fresh > 0 || (began && now.length > 0) } : {}) });
  // said to the owner alone: anybody else may only not be let into what is built
  if (!builds.length && seat.role === "owner") builds.push({ name: "Nothing is built yet", state: "plan", icon: "words", href: "#built", says: "Say what you need" });
  const w = [...kinds.map((k) => [`f:${from(k.kind)}`, `k:${k.kind}`, true, rec ? from(k.kind) === src && k.moved : undefined]),
    ...reads.flatMap((ks, i) => ks.map((k) => [`k:${k}`, `b:${i}`, true, rec ? moved.has(k) && builds[i].moved : undefined])), ...(now.length ? seeks.map((k) => [`k:${k}`, `b:${shown.length}`, true, rec ? moved.has(k) && builds.at(-1).moved : undefined]) : [])];
  const shows = [];
  if (now.length) { w.push([`b:${shown.length}`, "s:0", true, builds.at(-1).moved]); shows.push({ icon: "alert", name: "Needs you", href: "#today", says: `${n$(total)} on Today${fresh ? `, ${n$(fresh)} new` : ""}`, moved: builds.at(-1).moved }); }
  if (kept.length) { const i = shows.length; shown.forEach((l, b) => { if (!l.piece) w.push([`b:${b}`, `s:${i}`, !l.still, builds[b].moved]); }); shows.push({ icon: "list", name: "Your lists", href: "#today", says: `${n$(kept.length)} kept, each looked at again`, ...(rec ? { moved: shown.some((_, b) => builds[b].moved) } : {}) }); }
  return { files, kinds, builds, shows, wires: w, left: lists.length - shown.length };
}

const SPARE = new Set(["order_line", "return"]), LINES = 14;
const usd = (n) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** One thing on the way from the files to Today: what it stands on, what is joined to it, and each list and gap it is on. */
export function trailOf({ inputs, whole, ont, seat, kind, key, recs = [] }) {
  const x = Object.hasOwn(ont.kinds, kind) ? ont.get(kind, key) : null;
  if (!x) return null;
  const from = (k) => fromOf(ont, k), def = ont.kinds[kind];
  const ties = ont.linksOf(kind).filter((l) => !SPARE.has(l.to)).map((l) => ({ ...l, things: ont.linked(x, l.link) })).filter((l) => l.things.length).slice(0, 5);
  const main = ont.source(x, { max: LINES }), lines = main.lines.map((l) => ({ ...l, src: from(kind), icon: kind, file: l.file ?? firstFile(main.file) }));
  let of = main.of ?? lines.length;
  // a line of another file that is joined to it (what was paid for an item, beside what it sold for)
  for (const l of ties.filter((y) => from(y.to) !== from(kind) && from(y.to) !== "entered")) for (const y of l.things.slice(-4)) { const s = ont.source(y, { max: 1 }); lines.push(...s.lines.map((z) => ({ ...z, src: from(l.to), icon: l.to, file: z.file ?? firstFile(s.file) }))); of += s.lines.length; }
  lines.sort((a, b) => String(b.date ?? "").localeCompare(String(a.date ?? "")));
  const mine = new Set([`${kind}:${x._key}`]), near = new Map(ties.flatMap((l) => l.things.map((y) => [`${l.to}:${y._key}`, l.to])));
  const lists = namedLists(inputs.own).flatMap((own) => {
    const on = (seat.full ? listRows(own, inputs) : rowsSeen(own, inputs, { ont, seat }))?.rows ?? [], here = on.filter((r) => mine.has(`${r.kind}:${r.key}`)), by = on.filter((r) => near.has(`${r.kind}:${r.key}`));
    return here.length || by.length ? [{ name: own.name, ai: aiSaid(own), kinds: here.length ? [kind] : [...new Set(by.map((r) => r.kind))], says: (aiSaid(own) ? "From your AI. " : "") + (here.length ? "It is on this today" : `${n$(by.length)} of its ${ont.kinds[by[0].kind].plural.toLowerCase()} on it today`) }] : [];
  }).slice(0, BUILDS);
  const gaps = seat.full && inputs.rows?.length ? gapsOf({ inputs, ont: whole, asOf: lastDay(inputs?.rows, inputs?.today), kept: inputs.own ?? [], right: inputs.setup?.right, today: inputs.today, work: (g) => ({ lines: g.cited, keys: g.keys }) }).filter((g) => (g.on.thing === kind && g.on.key === x._key) || (g.touches ?? []).some((t) => t.href === businessHref({ thing: kind, key: x._key }))) : [];
  // what Today says of it stands on lines of its own, which are often not the newest: those are laid out first
  const rests = gaps.map((g) => ({ g, lines: restsOn(whole, ont, main.held, g) })).find((r) => r.lines.length) ?? null;
  const kinds = [{ kind, name: x._title, n: 1, have: true, says: def.name, href: businessHref({ thing: kind, key: x._key }) }, ...ties.map((l) => ({ kind: l.to, name: ont.kinds[l.to].plural, n: l.things.length, have: true, says: l.things.length === 1 ? l.things[0]._title : `${n$(l.things.length)} joined to it`, href: l.things.length === 1 ? businessHref({ thing: l.to, key: l.things[0]._key }) : businessHref({ thing: kind, key: x._key, all: l.link }) }))];
  const ids = [...new Set(kinds.map((k) => from(k.kind)))].sort(byFile);
  const files = ids.map((id) => { const own = lines.filter((l) => l.src === id).length; return { id, name: fileAt(id).name, icon: fileAt(id).icon, n: null, have: true, says: id === "entered" ? "Kept in Hubris" : own ? `${n$(own)} ${own === 1 ? "line" : "lines"} below` : "It stands on this too" }; });
  const builds = lists.map((l) => ({ name: l.name, ai: l.ai, state: "on", says: l.says, href: businessHref({ build: l.name }) }));
  if (gaps.length) builds.push({ name: "What Hubris watches for", state: "on", icon: "alert", says: "It caught this one", href: "#today" });
  if (!builds.length) builds.push({ name: "On none of your lists", state: "plan", icon: "list", says: "Nothing has caught it", href: null });
  const shows = [...(gaps.length ? [{ icon: "alert", name: "Needs you", says: gaps[0].title, href: "#today" }] : []), ...(lists.length ? [{ icon: "list", name: "Your lists", says: lists.length === 1 ? "On one of them" : `On ${n$(lists.length)} of them`, href: "#today" }] : [])];
  const wires = [...kinds.map((k) => [`f:${from(k.kind)}`, `k:${k.kind}`, true]), ...lists.flatMap((l, i) => l.kinds.map((k) => [`k:${k}`, `b:${i}`, true])),
    ...(gaps.length ? [[`k:${kind}`, `b:${lists.length}`, true], [`b:${lists.length}`, "s:0", true]] : []), ...lists.map((_, i) => [`b:${i}`, `s:${gaps.length ? 1 : 0}`, true])];
  const laid = (ls) => ls.map((l) => ({ icon: l.icon, file: l.file, line: l.line, day: l.date, who: l.who, what: l.what, qty: l.qty, amount: l.amount_usd == null ? "" : usd(l.amount_usd) }));
  const cameBy = new Set(lines.map((l) => l.file)), came = recs.find((r) => !r.out && cameBy.has(r.name)) ?? null;
  return { kind, key: x._key, title: x._title, w: { files, kinds, builds, shows, wires, whole: true }, more: of > lines.length ? of : 0, came: came && { at: came.at, name: came.name },
    hidden: !(seat.costs && seat.prices) && lines.some((l) => l.amount_usd === null && l.unit_usd === null),
    ...(rests ? { rests: { title: rests.g.title, lines: laid(rests.lines) } } : {}), lines: laid(lines.filter((l) => !rests?.lines.some((r) => r.line === l.line && r.file === l.file)).slice(0, LINES * 2)) };
}
/** The lines of the files a gap stands on, the newest first: the ones it cites, or those of the invoices it counts. Each read through this person's own map. */
function restsOn(whole, ont, held, g) {
  const { lines: on, keys } = g.work, cited = (on ?? []).filter((n) => typeof n === "number"), invoices = g.kind === "unpaid" ? (keys ?? []).map((k) => ont.get("order", k)).filter(Boolean) : [];
  const from = cited.length && g.on.thing === "customer" ? [{ _cite: { file: held, lines: cited, of: cited.length } }] : invoices;
  return from.flatMap((y) => { const s = ont.source(y, { max: LINES }); return s.lines.map((l) => ({ ...l, icon: "order_line", file: l.file ?? firstFile(s.file) })); })
    .sort((a, b) => String(b.date ?? "").localeCompare(String(a.date ?? ""))).slice(0, LINES);
}

export async function trailAnswer({ store, clientId, inputs: all, seat, thing, key, now }) {
  const inputs = blind(all, seat), whole = ontOf(inputs), ont = mapFor(whole, seat), recs = (await cameIn(store, clientId, now)).filter((r) => mayOpen(r.kind, seat));
  return trailScreen(trailOf({ inputs, whole, ont, seat, kind: thing, key, recs }), { href: businessHref });
}

/** Which kinds each kept list reads, by its name, for the picture of one file. */
export const readsOf = (inputs, ont) => { const by = new Map(namedLists(inputs?.own).map((o) => [o.name, o])); return (name) => (by.has(name) ? standsOn(by.get(name), inputs, ont) : []); };

/** The lists this person may open, each with how many are on it today. One held shows nothing, and only who runs the lists is told. */
export function listsSeen(inputs, { ont, seat, asOf }) {
  return namedLists(inputs?.own).map((own) => { const l = listFor(own, inputs, asOf, { ont, seat, max: 1 }); return l ? { name: own.name, own, total: l.result.total ?? 0, ...(l.result.needs ? { still: "needs" } : {}) } : seat.full ? { name: own.name, own, total: 0, still: "held" } : null; }).filter(Boolean);
}

export async function movedAnswer({ store, clientId, inputs: all, seat, asked = null, now, me = null, pieces = [], live = [] }) {
  const inputs = blind(all, seat), whole = ontOf(inputs), ont = mapFor(whole, seat), lists = listsSeen(inputs, { ont, seat, asOf: lastDay(inputs?.rows, inputs?.today) }), names = new Set(lists.map((l) => l.name));
  const recs = (await cameIn(store, clientId, now)).map((r) => { const s = seenPassage(r, { ont, seat, listed: (n) => names.has(n) }); return s && { ...s, at: r.at, by: r.by, out: r.out }; }).filter(Boolean);
  const came = allIn({ setup: inputs.setup, recs, live, seat, me }), last = came[0];
  // the newest thing in is what it opens on. One that was not followed stage by stage has no picture of its own, and an older file's is never put in its place
  const rec = recs.find((r) => r.at === asked) ?? (last ? recs.find((r) => r.at === last.moved) : recs[0]) ?? null, zone = inputs.setup?.time_zone ?? inputs.setup?.timezone ?? "America/Chicago";
  const shown = recs.slice(0, FILES_SHOWN);
  if (rec && !shown.includes(rec)) shown.push(rec);
  // their own AI's part, said only where they have connected one, and only to them
  const llm = seat.role === "owner" ? await store.llmState?.(clientId) : null, day = (iso) => shortDay(localNow(new Date(iso), zone).date);
  const waits = llm?.on && llm.since ? ((await store.proposals?.(clientId)) ?? []).length : 0;
  return movedScreen({ all: came, outs: outsOf(inputs.setup, { seat, me, zone }), first: !recs.some((r) => r.at === asked), soft: pieces.length || seat.role === "owner" ? pieces.length : null, waits: seat.full ? filesWait(inputs.setup) : "", pairs: seat.full ? pairsHtml(inputs, { day: now.toISOString().slice(0, 10) }) : "", hermes: llm?.on && llm.since ? hermesLine({ last: day(llm.last?.at ?? llm.since), waits }) : "", files: shown, rec, w: movedWiring(rec, { inputs, ont, seat, lists, pieces }), asked: seat.full ? whole.proposals.length : 0, href: businessHref, day, full: seat.full, choices: seat.full && rec?.read ? choicesOf(rec.kind, [...rec.read.cols, ...(rec.read.unread ?? []).map((h) => ["", h])], inputs.setup?.numbers) : [] });
}
const M = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"], shortDay = (d) => `${M[+d.slice(5, 7) - 1]} ${+d.slice(8, 10)}`;
