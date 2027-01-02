/**
 * Everything a business keeps, sent in one go (docs/build/ONTOLOGY.md, "Everything at once"): the files read (lib/pile.js), what Hubris has an importer for
 * put through the same door one file goes through (lib/owner_route.js), the rest kept as lists of their own (lib/pile_keep.js), and what is still a question
 * kept with the sheets it is about, so one press answers it.
 *
 *   dropDoor(d, asked)   -> { status, body }
 *   isTheirWork(name, text, kind)      whether what an importer took for sales, or for a bank statement, is the shop's own work under way
 *   goesIn(name, text, missing, read)   whether one file sent alone, that its importers ask about, goes in by this door instead
 *     asked   { do: "in", files: [{ name, at, ask?, sheets: [{ name, text, marks }] }] }   the pile, read in their browser
 *             { do: "answer", id, value }    value: one of the question's own, or "out" to leave that table out
 *             { do: "out" }                  the whole last drop, back out: the owner any, anybody else what they sent themselves
 *             { do: "back", at }             what was taken out at that moment, in again (lib/files_out.js)
 *     d       { store, clientId, at, day, files: () -> { inputs, setup }, read(text, more), rowsOf, me: { id, name, role }, seat, file(one) -> { status, body }, saveSetup, swap(change), after(what, detail) -> view, business,
 *               readers() -> the owner's software and what it reads (lib/stands_on.js readersOf) }
 * No clock and no network of its own.
 */
import { parseDate } from "./bank.js";
import { ontologyOf } from "./ontology.js";
import { linkAgain, namedOn } from "./pile_own.js";
import { count, dayLong, ownFrom, sortPile } from "./pile.js";
import { NO_PAPERS } from "./paper_said.js";
import { notBank, notSales } from "./pile_known.js";
import { sealOf } from "./own_sheet.js";
import { NOT_YOUR_FILE, addSent, mayTakeOut, sentOf, unsent } from "./files_sent.js";
import { ownersAlone } from "./stands_on.js";
import { keepOut, putBack, putRows } from "./files_out.js";
import { diffOf, hadOf, keepLists, onMap, takeOutLists, undoOf } from "./pile_keep.js";

/** One drop holds this many files, and the text of all of them this much (what one request can carry is less: assets/owner-app.js). */
export const MOST_FILES = 200;
/** Sheets kept for a question left open, at most this much of them: past it the file is sent again to answer. */
const KEEP_CHARS = 2_000_000;
export const KINDS_SAID = { invoices: "your sales", bills: "supplier bills", statement: "your bank statement", stock_count: "your stock count", purchase_orders: "orders to your suppliers", receivables: "what you are owed" };
const ORDER = Object.keys(KINDS_SAID), oneText = (v, max) => (typeof v === "string" ? v.slice(0, max) : "");

/** One an importer read as sales, or by its Deposit column as a bank statement, though it is the shop's own jobs: money nobody was paid would stand on the map. */
export function isTheirWork(name, text, kind) { const ts = sortPile([{ name, at: null, sheets: [{ name: "", text, marks: {} }] }]).tables.filter((t) => t.is !== "nothing"); return ts.length > 0 && ts.every((t) => t.is === "own" && (t.board || (kind === "statement" ? notBank(t) : notSales(t)))); }
/** A column of numbers that could be dollars under a heading nobody has seen: some of them large, and its heading doesn't say it counts or names something. */
const NO_MONEY = /(?<!\p{L})(?:h(?:ou)?rs?|hours?|min(?:ute)?s?|days?|weeks?|miles?|mi|km|ft|feet|in|inches|lbs?|kg|qty|quantity|count|pcs|pieces?|units?|size|width|height|length|weight|temp|nos?|num(?:ber)?|id|ref|code|zip|postcode|phone|tel|cell|fax|ext|year|age|job|order|ticket|po|permit|serial|truck|room|suite|address|line)(?!\p{L})|#/iu;
const couldBeMoney = (head, cells) => { const vs = cells.map((c) => String(c ?? "").trim()).filter(Boolean), nums = vs.filter((v) => /^[-(]?[\d,]*\.?\d+\)?$/.test(v)); return vs.length > 0 && nums.length >= vs.length * 0.6 && !NO_MONEY.test(head ?? "") && nums.some((v) => Number(v.replace(/[(),-]/g, "")) >= 100); };
/**
 * One file sent alone that no importer knows by its headings: a list of the shop's own (its job board), or one of the kinds under other headings, goes in as
 * a drop of one. One that could be sales under headings nobody has seen (a day, and money, on its lines, or most of what sales need is there) is asked about instead.
 */
export function goesIn(name, text, missing, read) {
  const kept = sortPile([{ name, at: null, sheets: [{ name: "", text, marks: {} }] }], { read }).tables.filter((t) => t.is !== "nothing");
  if (!kept.length || kept.some((t) => t.is === "shut")) return false;
  if (kept.every((t) => t.is === "known")) return true;
  // the shop's own jobs, whatever prices stand on them, and a list with no headings: neither is ever asked for an invoice's columns
  if (kept.some((t) => t.board || t.table?.unheaded)) return true;
  if (!missing) return false;
  // called a list of quotes or of jobs, it is that, money on it or not
  if (/(?<!\p{L})(?:quotes?|estimates?|bids?|proposals?|jobs?|schedule|calendar|log)(?!\p{L})/iu.test(name)) return true;
  const most = (t, i, is) => { const vs = t.table.body.map((r) => String(r.cells[i] ?? "").trim()).filter(Boolean); return vs.length > 0 && vs.filter(is).length >= vs.length * 0.6; };
  const day = (t, i) => most(t, i, (v) => parseDate(v) != null), money = (t, i) => /\p{Sc}|(?<!\p{L})(?:am(?:oun)?t|total|price|cost|charged?|paid|value|revenue|net|gross)(?!\p{L})/iu.test(t.table.heads[i] ?? "") || most(t, i, (v) => /^[-(]?\s?\p{Sc}|^[-(]?[\d,]+\.\d\d\)?$/u.test(v));
  // whatever its headings say, how many times how much is what stands beside it: something bought or sold
  const billed = (t) => { const v = (r, i) => Number(String(r.cells[i] ?? "").replace(/[$,\s]/g, "") || NaN), is = t.table.heads.map((_, i) => i).filter((i) => most(t, i, (x) => /^\$?[\d,]*\.?\d+$/.test(x))); return is.some((a) => is.some((b) => b > a && is.some((c) => c !== a && c !== b && t.table.body.length > 1 && t.table.body.every((r) => v(r, a) > 1 && Math.abs(v(r, a) * v(r, b) - v(r, c)) < 0.011)))); };
  // it says who and when, and nothing in it could be what was sold or what it came to (a log of callbacks, of visits): no column answers the question, so it isn't asked
  if (missing.length === 2 && missing.includes("what") && missing.includes("cents")) return kept.every((t) => t.is === "own" && !billed(t) && !t.table.heads.some((h, i) => money(t, i) || couldBeMoney(h, t.table.body.map((r) => r.cells[i]))));
  return missing.length > 2 && !kept.some((t) => t.table?.heads?.some((_, i) => day(t, i)) && (billed(t) || t.table.heads.some((_, i) => money(t, i))));
}

/** A PDF, a photo or an email in the pile: what to do with it, and never that it will be read where nothing here reads one (lib/paper_said.js). */
const paperAsk = (reads) => (reads ? "A page or a picture, not a spreadsheet. Send it by itself once your map is up, and Hubris reads it as a paper." : NO_PAPERS);
const cleaned = (files, reads = false) => (Array.isArray(files) ? files : []).slice(0, 2000).map((f, i) => ({
  name: oneText(f?.name, 200) || "A file", at: Number.isFinite(f?.at) ? f.at : null, ...(i >= MOST_FILES ? { ask: `Not read. ${MOST_FILES} files go in at once: send this one after these.` } : f?.paper === true ? { ask: paperAsk(reads) } : typeof f?.ask === "string" ? { ask: f.ask.slice(0, 400) } : {}),
  sheets: (i < MOST_FILES && Array.isArray(f?.sheets) ? f.sheets : []).slice(0, 200).map((s) => ({ name: oneText(s?.name, 60), text: typeof s?.text === "string" ? s.text : "", marks: s?.marks && typeof s.marks === "object" ? s.marks : {} })),
}));

/** The kinds Hubris reads itself, each sent on as one file is; what one of them asks waits for its answer as it always does. */
async function sendKnown(d, known, asks) {
  const waits = [], did = new Map(), { inputs: before } = await d.files(), has = new Map();
  for (const k of [...known].sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind))) {
    if (!has.has(k.kind)) has.set(k.kind, { rows: d.rowsOf(before, k.kind) ?? null, name: before?.files?.[k.kind] ?? null, at: before?.received?.[k.kind] ?? null, now: saveOf(d, before, k.kind) });
    const r = await d.file({ name: k.name, text: k.text, ...(k.picks ? { picks: k.picks } : {}) });
    if (r.status === 200) did.set(k, { ok: true, notes: (r.body.read?.notes ?? []).filter(Boolean) });
    else { did.set(k, { ok: false, say: r.body.say }); if (r.body.pick) waits.push({ name: k.name, text: k.text, say: r.body.say, pick: r.body.pick }); }
  }
  return { waits, did, before: has, asks };
}

/** What each file became, in lines the owner can hold against the file: one row a table that is more than an empty tab. */
function filesSaid(files, tables, sent, lists) {
  return files.map((f, i) => {
    const mine = tables.filter((t) => t.id.split(".")[0] === String(i)), rows = mine.filter((t) => t.is !== "nothing" || t.lines > 0 || mine.length === 1).map((t) => {
      const k = sent && [...sent.did].find(([x]) => x.ids.includes(t.id)), own = lists.find((l) => l.ids.includes(t.id)), tab = t.tab ? { tab: t.tab } : {};
      if (t.is === "known" && k?.[1].ok) return { ...tab, lines: t.lines, to: k[0].kind, says: `${count(t.lines, "line")} of ${KINDS_SAID[k[0].kind]}`, notes: [...asSaid(t), ...(t.short ? [t.short] : []), ...k[1].notes] };
      if (t.is === "known") return { ...tab, lines: t.lines, is: "waits", says: k?.[1].say ?? "It waits for your answer." };
      if (t.is === "own" && own?.off) return { ...tab, lines: t.lines, is: "left", says: `You took ${own.name.toLowerCase()} off your map, so they stay off.` };
      if (t.is === "own" && own?.say) return { ...tab, lines: t.lines, is: "left", says: own.say };
      if (t.is === "own" && own) return { ...tab, lines: t.lines, kind: own.kind, says: count(t.lines, "line"), name: own.name, ...(own.said?.length ? { left: own.said } : {}), ...(t.unread || (t.table?.way === "boxes" && t.table.body.length > t.lines) ? { notes: [...(t.unread ? [t.unread] : []), ...(t.table?.way === "boxes" && t.table.body.length > t.lines ? [`Each box filled in is a line of its own: ${count(t.table.body.length, "line")} on your map.`] : [])] } : k?.[1].ok ? { notes: [`It is ${KINDS_SAID[k[0].kind]} too.`, ...asSaid(t), ...k[1].notes] } : {}) };
      if (t.is === "asked") return { ...tab, lines: t.lines, is: "waits", says: "It waits for your answer." };
      return { ...tab, lines: t.lines, is: t.is === "shut" ? "shut" : "left", says: t.say ?? "There is nothing on it to keep." };
    });
    // several tabs with nothing on them are one line
    const nothing = rows.filter((r) => !r.lines && r.is === "left");
    return { name: f.name, rows: nothing.length > 1 ? [...rows.filter((r) => !nothing.includes(r)), { is: "left", lines: 0, says: `${nothing.length} tabs with nothing on them to keep.` }] : rows };
  });
}
const asSaid = (t) => [...(t.on ? [`Counted on ${dayLong(t.on)}: its title or name says so, and no line does.`] : []), ...(t.as?.length ? [t.as.map(([a, b]) => `"${a}" is read as the ${b.toLowerCase()}`).join(", ") + "."] : []), ...(t.none ? ["It says nothing of what came in, so all of it is read as still to come."] : [])];

/** The sheets an open question is about, with every other sheet of the lists it touches, so an answer reads each list whole. */
function sheetsFor(files, tables, asks, kinds) {
  if (!asks.length) return { sheets: [], kept: true };
  const ids = new Set(asks.flatMap((a) => a.ids)); for (const k of kinds) if (k.ids.some((i) => ids.has(i))) for (const i of k.ids) ids.add(i);
  const on = new Set(tables.filter((t) => ids.has(t.id)).map((t) => t.id.split(".").slice(0, 2).join(".")));
  const sheets = files.map((f, i) => ({ name: f.name, at: f.at, sheets: f.sheets.filter((_, j) => on.has(`${i}.${j}`)) })).filter((f) => f.sheets.length);
  return sheets.reduce((s, f) => s + f.sheets.reduce((x, y) => x + y.text.length, 0), 0) <= KEEP_CHARS ? { sheets, kept: true } : { sheets: [], kept: false };
}
const sealsOf = (tables, ids) => [...new Set(tables.filter((t) => ids.includes(t.id)).map((t) => t.seal))];
const askKept = (a, tables) => ({ id: a.id, sort: a.sort, q: a.q, options: a.options, lines: a.lines, name: a.name, seals: sealsOf(tables, a.ids) });

/** Which save of a kind this is: when it came where that is kept, and what it holds where it isn't. */
const saveOf = (d, inputs, kind) => inputs?.received?.[kind] ?? (d.rowsOf(inputs, kind)?.length ? sealOf(d.rowsOf(inputs, kind)) : null);
/** What was read, put on the map. The lists are worked out once and kept on whatever the setup is by then. */
async function put(d, files, { answers = {}, only = null, drop = null } = {}) {
  const sorted = sortPile(files, { read: (text, more) => d.read(text, more), answers }), known = only ? sorted.known.filter((k) => sealsOf(sorted.tables, k.ids).some((s) => only.has(s))) : sorted.known;
  const had = namedOn(ontologyOf((await d.files()).inputs ?? {})), sent = await sendKnown(d, known, sorted.asks);
  const { inputs, setup } = await d.files(), ontOf = (s) => ontologyOf({ ...(inputs ?? {}), setup: s });
  // whose file it is decides what it may take off, whoever answers a question about it
  let result = null; const who = drop?.by ?? d.me, seat = !who?.role || who.role === d.seat?.role ? d.seat : { role: who.role, full: true }, readers = await d.readers?.() ?? [];
  await d.swap((now) => {
    // answered, the lists of this drop are read again whole: what it put in comes out first, so nothing is there under two names
    const bare = drop ? takeOutLists(now, { ...drop, kinds: drop.kinds.filter((id) => sorted.tables.length && drop.of?.[id]?.some((s) => sorted.tables.some((t) => t.seal === s))) }, ontOf).setup : now;
    const own = ownFrom(sorted.tables.map((t) => (t.is === "nothing" && t.say === "You left it out." ? t : { ...t })), { ont: ontOf(bare), answers, had: hadOf(bare) }), kept = keepLists(bare, own.kinds, { at: drop?.at ?? d.at, day: d.day, by: drop ? drop.by ?? null : d.me, stays: (kind) => Boolean(seat) && ownersAlone({ setup: bare, kind, seat, me: who?.id, readers }) != null });
    result = { sorted, sent, own, did: kept.did, setup: linkAgain(kept.setup, ontOf(kept.setup), had), was: bare }; return result.setup;
  });
  return { ...result, setup };
}

/** What the drop did to the kinds Hubris reads itself, to take it back out by: each beside how it stood before. */
async function knownDone(d, sent, earlier = []) {
  const { inputs } = await d.files(), out = [...earlier];
  for (const kind of new Set([...sent.did].filter(([, x]) => x.ok).map(([k]) => k.kind))) {
    const now = d.rowsOf(inputs, kind) ?? [], was = sent.before.get(kind), old = out.findIndex((x) => x.kind === kind), first = old >= 0 && out[old].now === was.now ? out[old] : null, rows = first ? undoOf(first.diff, was.rows ?? []) : was.rows;
    const one = { kind, now: saveOf(d, inputs, kind), name: first ? first.name : was.name, at: first ? first.at : was.at, diff: diffOf(rows, now), lines: now.length }; if (old >= 0) out[old] = one; else out.push(one);
  }
  return out;
}

/** What the drop keeps of each list it touched (lib/pile_page.js dropPanel). */
const listKept = (x) => ({ kind: x.kind, name: x.name, added: x.added, changed: x.changed, ...(x.gone ? { gone: x.gone } : {}), ...(x.kept ? { kept: x.kept } : {}), notes: x.notes.slice(0, 12) });

export async function dropDoor(d, asked) {
  if (asked.do === "answer") return answerOne(d, asked);
  if (asked.do === "out") return takeOut(d);
  if (asked.do === "back") return putBack(d, String(asked.at ?? ""));
  const files = cleaned(asked.files, Boolean(d.reads)); if (!files.length) return { status: 422, body: { say: "There were no files in that." } };
  const { setup: before } = await d.files();
  if (!before.steps) await d.saveSetup((s) => ({ ...s, business: s.business ?? d.business ?? "", steps: s.steps ?? {} }));
  const r = await put(d, files), kinds = r.own.kinds, asks = [...r.sorted.asks, ...r.own.asks], tables = r.sorted.tables, { sheets, kept } = sheetsFor(files, tables, asks, kinds);
  // a table an answer left out, or that keepLists was handed as a copy, says what became of it on its own row
  const known = await knownDone(d, r.sent);
  const drop = {
    at: d.at, by: d.me, files: filesSaid(files, tables, r.sent, r.did), lists: r.did.filter((x) => !x.off && !x.say).map(listKept),
    kinds: r.did.filter((x) => !x.off && !x.say).map((x) => x.kind), made: r.did.map((x) => x.kind).filter((id) => !Object.hasOwn(before.kinds ?? {}, id)), of: Object.fromEntries(kinds.map((k) => [k.id, sealsOf(tables, k.ids)])),
    specs: Object.fromEntries(r.did.filter((x) => Object.hasOwn(before.kinds ?? {}, x.kind)).map((x) => [x.kind, before.kinds[x.kind]])), known, asks: asks.map((a) => askKept(a, tables)), sheets, ...(kept ? {} : { big: true }), answers: {},
  };
  // none of it was anything to keep: what stood here stays, and each file is told of by name
  if (!drop.files.some((f) => f.rows.some((r) => !r.is || r.is === "waits"))) {
    const said = drop.files.slice(0, 6).map((f) => `${f.name}: ${f.rows.map((r) => r.says).join(" ")}`);
    return { status: 200, body: { view: await d.after("drop_in", { files: files.length, lists: 0, lines: 0, asks: 0 }), nothing: true, said: `Nothing here goes on your map. ${said.join(" ")}`, waits: [] } };
  }
  await d.saveSetup((s) => ({ ...addSent(s, drop.files, { at: d.at, by: d.me }), drop }));
  const view = await d.after("drop_in", { files: files.length, names: drop.files.slice(0, 60).map((f) => f.name), lists: drop.kinds.length, lines: tables.reduce((s, t) => s + (["known", "own"].includes(t.is) ? t.lines : 0), 0), asks: asks.length });
  // a count or a list of what is owed alone draws nothing yet, so what came of it is said
  const held = known.map((k) => KINDS_SAID[k.kind]), waiting = held.length && !onMap((await d.files()).inputs) ? `Kept: ${held.join(" and ")}. ${held.length === 1 ? "It goes" : "They go"} on your map with your sales export.` : null;
  return { status: 200, body: { view, drop: { files: files.length, asks: asks.length }, ...(waiting ? { said: waiting } : {}), waits: r.sent.waits } };
}

async function answerOne(d, { id, value }) {
  const { setup } = await d.files(), drop = setup.drop, ask = drop?.asks?.find((a) => a.id === id); if (!ask) return { status: 409, body: { say: "That one is answered already." } };
  if (value !== "out" && !ask.options.some((o) => o.v === value)) return { status: 422, body: { say: "Choose one of the answers." } };
  if (drop.big) return { status: 409, body: { say: `${ask.name} is too big to keep until it is answered. Send it again by itself.` } };
  const answers = { ...drop.answers, [id]: value }, files = drop.sheets, r = await put(d, files, { answers, only: new Set(ask.seals), drop }), tables = r.sorted.tables, again = new Set(files.map((f) => f.name));
  const asks = [...r.sorted.asks, ...r.own.asks].map((a) => askKept(a, tables)), lists = r.did.filter((x) => !x.off && !x.say), known = await knownDone(d, r.sent, drop.known);
  // the rows of the files read again, beside what the rest of the drop became
  const said = filesSaid(files, tables, r.sent, r.did), rows = drop.files.map((f) => { if (!again.has(f.name)) return f; const x = said.find((y) => y.name === f.name); return { ...f, rows: [...f.rows.filter((o) => !x.rows.some((y) => (y.tab ?? null) === (o.tab ?? null))), ...x.rows.map((y) => (y.is === "waits" && !asks.some((a) => a.name.includes(f.name)) ? f.rows.find((o) => (o.tab ?? null) === (y.tab ?? null)) ?? y : y))] }; });
  await d.saveSetup((s) => ({ ...s, files_sent: sentOf(s).map((f) => (f.at === drop.at ? { ...f, rows: rows.find((r) => r.name === f.name)?.rows ?? f.rows } : f)), drop: { ...drop, files: rows, answers, asks, sheets: asks.length ? drop.sheets : [], known, lists: [...drop.lists.filter((l) => Object.hasOwn(s.kinds ?? {}, l.kind) && !lists.some((x) => x.kind === l.kind)), ...lists.map(listKept)],
    kinds: [...new Set([...drop.kinds.filter((k) => Object.hasOwn(s.kinds ?? {}, k)), ...lists.map((x) => x.kind)])], made: [...new Set([...drop.made, ...lists.map((x) => x.kind).filter((k) => !Object.hasOwn(drop.specs, k) && !Object.hasOwn(setup.kinds ?? {}, k))])], of: { ...drop.of, ...Object.fromEntries(r.own.kinds.map((k) => [k.id, sealsOf(tables, k.ids)])) } } }));
  const view = await d.after("drop_answered", { sort: ask.sort, out: value === "out" });
  return { status: 200, body: { view, said: value === "out" ? `Left out: ${ask.name}.` : "Thank you. It's on your map that way.", waits: r.sent.waits } };
}

async function takeOut(d) {
  const { inputs, setup } = await d.files(), drop = setup.drop; if (!drop) return { status: 404, body: { say: "There is nothing here to take back out." } };
  if (!mayTakeOut(drop.by, d.seat, d.me.id)) return { status: 403, body: { say: NOT_YOUR_FILE } };
  const stay = [], goes = [];
  for (const k of drop.known ?? []) {
    const rows = d.rowsOf(inputs, k.kind) ?? []; if (saveOf(d, inputs, k.kind) !== k.now) { stay.push(KINDS_SAID[k.kind]); continue; }
    goes.push({ kind: k.kind, rows, left: undoOf(k.diff, rows), name: inputs?.files?.[k.kind] ?? null, at: inputs?.received?.[k.kind] ?? null, was: k });
  }
  let out = null;
  await d.swap((now) => {
    const it = now.drop ?? drop, gone = new Set(goes.map((k) => k.kind)); out = takeOutLists(now, it, (s) => ontologyOf({ ...(inputs ?? {}), setup: s }));
    const { drop: _d, last_files, ...rest } = out.setup, mine = (f) => f.at === it.at;
    const after = unsent({ ...rest, ...(last_files ? { last_files: Object.fromEntries(Object.entries(last_files).filter(([k]) => !gone.has(k))) } : {}) }, mine);
    // written down, with every line it takes away, before one of them leaves
    return keepOut(now, after, { at: d.at, by: d.me, names: it.files.map((f) => f.name), known: goes, ids: [...it.kinds, ...it.made, ...Object.keys(it.specs ?? {})], drop: it, sent: sentOf(now).filter(mine), last: Object.fromEntries(Object.entries(now.last_files ?? {}).filter(([k]) => gone.has(k))) });
  });
  for (const k of goes) if (!(await putRows(d, k.kind, sealOf(k.rows), { name: k.left.length ? k.was.name : null, rows: k.left, at: k.left.length && k.was.at ? k.was.at : d.at }))) stay.push(KINDS_SAID[k.kind]);
  const view = await d.after("drop_out", { files: drop.files.length, names: drop.files.slice(0, 60).map((f) => f.name), sent: drop.at }), left = [stay.length ? `Newer files came in for ${stay.join(" and ")}, so those lines stay.` : "", out.stayed ? `${count(out.stayed, "thing")} you changed since ${out.stayed === 1 ? "stays" : "stay"}.` : ""].filter(Boolean);
  return { status: 200, body: { view, back: { drop: d.at }, said: [`Taken out: ${count(drop.files.length, "file")}. Your map is as it was before.`, ...left].join(" ") } };
}
