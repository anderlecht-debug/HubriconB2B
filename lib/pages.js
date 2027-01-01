/**
 * A page (docs/build/PAGES.md): one screen that puts several kept lists together, "Shop floor": the machines down, the
 * orders due, what is running low. The owner names it and puts up to eight parts on it, each a kept list's big numbers,
 * its chart or its first rows, or a short note. Kept in the business's setup as setup.pages, and it holds only which
 * list and which part of it: what it shows is worked out from today's files each time, never a copy.
 *
 *   pageParams(sp)                          { page, wall } or { pages: "1" | "pick" | id, add } of an address
 *   seenPage(inputs, id, ctx)               one page as this person sees it: { id, name, parts, from, gone }, or null
 *   todayPages(inputs, ctx)                 the pages given to this person, the newest given first: { first, more }, or null
 *   listPages(inputs)                       what Build says of each: { live, off }
 *   pageForm(inputs, page, ctx)             the boxes a page is changed with, with what each can take
 *   pageAnswer(inputs, asked, ctx)          do "look": { form, preview, say }, nothing kept; "keep", "off" and "back":
 *                                           { setup, id, log, said }, or { say }
 *   ctx: { seat, me: { id, name }, people, at, ont }   ont: the map as they see it (lib/access.js veil)
 *
 * A person sees a page only when it is theirs to see: the owner and a manager who sees everything see them all, anyone
 * else the ones given to them. Each part is that list as they may see it (lib/access_lists.js listFor), so a list hidden
 * from them says nothing on the page, not even that it is there. A list renamed keeps its place, because made_at stays
 * with a list through a change of name. Pure: the clock comes in, no storage, no network. Nothing here sends anything.
 */
import { ownText } from "./ai_words.js";
import { aiSaid, quoted, workedSaid, workings } from "./worked_out.js";
import { NOT_YOURS, seatOf, veil } from "./access.js";
import { listFor, saysFigure } from "./access_lists.js";
import { mapOf, namedLists, toolOf } from "./own.js";
import { sealOf } from "./own_sheet.js";
import { TooMuch, propSaid, runTool } from "./tool.js";
import { lastDay as lastOf } from "./last_day.js";

/** The most pages a business keeps, parts on one, and pages taken out that can still be put back. */
export const MAX_PAGES = 12, MAX_PARTS = 8, MAX_OFF = 5;
export const MAX_NAME = 40, MAX_WORDS = 240;
/** How many rows a part may show, and the columns there is room for at each width. */
export const ROWS = [3, 5, 8, 10, 15, 20], COLUMNS = { half: 4, full: 7 };
export const KINDS = [["rows", "Its rows"], ["figures", "Its big numbers"], ["chart", "Its chart"], ["note", "A note of mine"]];
const CHARTS = ["pie", "bar", "pivot"], OWNER = "owner", FIGURES = 6;

const str = (v, max = 120) => (typeof v === "string" || typeof v === "number" ? String(v).replace(/\s+/g, " ").trim().slice(0, max) : "");
const same = (a, b) => String(a ?? "").trim().toLowerCase() === String(b ?? "").trim().toLowerCase();
const objects = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === "object" && !Array.isArray(x)) : []);
const n = (x) => x.toLocaleString("en-US");
const lastDay = (inputs) => lastOf(inputs?.rows, inputs?.today) || null;

export function pageParams(sp) {
  const page = (sp.get("page") ?? "").slice(0, 40), pages = (sp.get("pages") ?? "").slice(0, 40), add = (sp.get("add") ?? "").slice(0, 60);
  return { ...(page ? { page, ...(sp.get("wall") ? { wall: true } : {}) } : {}), ...(pages ? { pages, ...(add ? { add } : {}) } : {}) };
}

// ── what is kept ──
const stored = (setup) => objects(setup?.pages).filter((p) => typeof p.id === "string" && typeof p.name === "string");
const live = (setup) => stored(setup).filter((p) => !p.off);
const partsOf = (page) => objects(page.parts).slice(0, MAX_PARTS);
/** A page's name is theirs, marked so where a list their AI named has the very same one. */
const theirName = (name, own) => (namedLists(own).some((o) => aiSaid(o) && same(o.name, name)) ? ownText(name) : name);
const given = (page) => objects(page.for);

/**
 * The kept list a part shows: the one kept at the same moment, or, where that can't be told, the one of its name. The
 * moment comes first, so a new list given an old name never takes the place of the one that was renamed.
 */
export function homeOf(part, own) {
  const all = namedLists(own), at = part.made ? all.filter((o) => o.made_at === part.made) : [];
  return at.find((o) => same(o.name, part.list)) ?? (at.length === 1 ? at[0] : null) ?? all.find((o) => same(o.name, part.list)) ?? null;
}

// ── one part, for one person ──
/** A time of day and the number of a press, a bay or a job say no price or cost, so a note with one is still a note for the floor. */
const PLAIN = /\b\d{1,2}:\d{2}(?: ?[ap]\.?m\b\.?)?|\b\d{1,2} ?[ap]\.?m\b\.?|\b(?:press|machine|line|lathe|mill|oven|bay|dock|door|station|cell|shift|truck|room|lane|job|order) #?\d{1,6}\b(?![.,]\d)/gi;
const tellsFigure = (words) => saysFigure(words.replace(PLAIN, " "));
const ctxOf = (inputs, ctx) => ({ ...ctx, inputs, asOf: lastDay(inputs), ont: ctx.ont ?? veil(mapOf(inputs, lastDay(inputs)), ctx.seat), had: new Map() });
/** One kept list as this person sees it, worked out once for the whole page. */
function listOf(kept, c) {
  if (!c.had.has(kept)) {
    let list = null;
    try { list = c.asOf ? listFor(kept, c.inputs, c.asOf, { ont: c.ont, seat: c.seat, max: ROWS.at(-1) }) : null; } catch { list = null; }
    c.had.set(kept, list);
  }
  return c.had.get(kept);
}
const only = (tool, blocks) => ({ ...tool, where: [], any: [], filters: [], blocks: [...tool.blocks.filter((b) => b.block === "calculation"), ...blocks] });
const run = (tool, blocks, c) => runTool({ ...only(tool, blocks), where: tool.where, any: tool.any }, c.ont).blocks.slice(-blocks.length);
/** How the figures their AI made up in this part are worked out (lib/worked_out.js). */
const how = (tool, blocks, c) => { const worked = workedSaid(workings(only(tool, blocks), c.ont)); return worked ? { worked } : {}; };
/** What a part is short of, in the words of its list. */
const short = (list, c) => (list.result.needs ? { needs: list.result.much ?? list.result.needs } : null);

/** A part as this person sees it, null where its list is hidden from them or gone. gone: the list was taken out of Hubris. */
function seenPart(part, c) {
  const wide = part.wide === true, at = { id: part.id, as: part.as, wide };
  if (part.as === "note") {
    const words = str(part.words, MAX_WORDS);
    // the owner's own words can say a price or a cost: one with a figure in it is for those who see both
    return words && ((c.seat.costs && c.seat.prices) || !tellsFigure(words)) ? { ...at, words } : null;
  }
  const kept = homeOf(part, c.inputs.own), list = kept && listOf(kept, c);
  if (!list) return null;
  const out = { ...at, name: list.name, ...(aiSaid(kept) ? { ai: true } : {}), ...(list.recalled ? { recalled: true } : {}) }, need = short(list, c);
  if (need) return { ...out, ...need };
  const whole = toolOf(kept, c.inputs), { tool } = list;
  try {
    if (part.as === "figures") {
      // a list with no big numbers of its own has one: how many are on it. One whose numbers are hidden says nothing
      if (!whole?.blocks.some((b) => b.block === "figures")) return { ...out, figures: [{ label: "On it now", value: list.result.total, unit: null }] };
      const mine = tool?.blocks.filter((b) => b.block === "figures") ?? [];
      return mine.length ? { ...out, ...how(tool, mine, c), figures: run(tool, mine, c).flatMap((b) => b.figures).slice(0, FIGURES) } : null;
    }
    if (part.as === "chart") {
      // the chart chosen, or the first where that one has come off since; found on the whole list, so one hidden is never swapped for another
      const all = whole?.blocks.filter((b) => CHARTS.includes(b.block)) ?? [], id = (all.find((b) => b.id === part.block) ?? all[0])?.id;
      const mine = id && tool?.blocks.find((b) => b.id === id);
      if (!mine) return null;
      // bars that are names are a line each, so a page shows the first few, and says of how many
      const chart = run(tool, [mine], c)[0], most = wide ? 10 : 6, names = chart.block === "bar" && !chart.bucket && chart.bars.some((x) => typeof x.at === "string" && !/^\d{4}-/.test(x.at));
      return { ...out, ...how(tool, [mine], c), chart: names && chart.bars.length > most ? { ...chart, bars: chart.bars.slice(0, most), of: chart.of ?? chart.bars.length } : chart };
    }
    const most = ROWS.includes(part.n) ? part.n : 5, table = tool?.blocks.find((b) => b.block === "table");
    if (!table) return { ...out, ...(list.result.worked ? { worked: list.result.worked } : {}), said: true, total: list.result.total, rows: list.result.rows.slice(0, most).map((r) => ({ who: r.who, says: r.says, page: r.page ?? null })) };
    // the first columns there is room for, and the one it is ordered by where that comes later
    const room = COLUMNS[wide ? "full" : "half"], by = table.sort[0]?.by, first = table.show.slice(0, room);
    const show = by && table.show.includes(by) && !first.includes(by) ? [...first.slice(0, -1), by] : first;
    const t = run(tool, [{ ...table, fill: undefined, show, limit: most }], c)[0];
    return { ...out, ...how(tool, [{ ...table, fill: undefined, show }], c), total: t.total, of: tool.of, columns: t.columns, rows: t.rows.map((r) => ({ key: r.key, values: r.values })) };
  } catch (e) {
    if (!(e instanceof TooMuch)) throw e;
    return { ...out, needs: e.message };
  }
}

const theirs = (page, { seat, me }) => seat.full || given(page).some((p) => p.id === me?.id);
function pageAs(page, c) {
  const parts = partsOf(page), seen = parts.map((p) => seenPart(p, c)).filter(Boolean);
  if (!seen.length && !c.seat.full) return null;
  // still: a list of theirs that is on it and can't be worked out now, so an empty page is never said to have none
  const lists = c.seat.full ? parts.filter((p) => p.as !== "note") : [], once = (xs) => [...new Set(xs)], still = seen.length ? [] : lists.map((p) => homeOf(p, c.inputs.own)).filter(Boolean);
  return { id: page.id, name: !(c.seat.costs && c.seat.prices) && saysFigure(page.name) ? "Your page" : theirName(page.name, c.inputs.own), parts: seen, from: c.asOf, may: c.seat.full,
    gone: once(lists.filter((p) => !homeOf(p, c.inputs.own)).map((p) => str(p.list, 60))), still: once(still.map(quoted)) };
}

export function seenPage(inputs, id, ctx) {
  const page = live(inputs?.setup).find((p) => p.id === id);
  return page && theirs(page, ctx) ? pageAs(page, ctxOf(inputs, ctx)) : null;
}

export function todayPages(inputs, ctx) {
  if (!lastDay(inputs)) return null;
  const mine = live(inputs?.setup).map((p) => ({ p, at: String(given(p).find((x) => x.id === ctx.me?.id)?.at ?? "") })).filter((x) => x.at).sort((a, b) => b.at.localeCompare(a.at));
  if (!mine.length) return null;
  const c = ctxOf(inputs, ctx), seen = mine.map(({ p }) => pageAs(p, c)).filter((p) => p?.parts.length);
  return seen.length ? { first: seen[0], more: seen.slice(1).map(({ id, name }) => ({ id, name })) } : null;
}

export function listPages(inputs, me = null) {
  const one = (p) => ({ id: p.id, name: theirName(p.name, inputs?.own), parts: partsOf(p).length, for: given(p).map((x) => (x.id === me?.id ? "you" : str(x.name, 80) || "the owner")), gone: partsOf(p).filter((x) => x.as !== "note" && !homeOf(x, inputs?.own)).length });
  return { live: live(inputs?.setup).map(one), off: stored(inputs?.setup).filter((p) => p.off).sort((a, b) => String(b.off).localeCompare(String(a.off))).map(one), lists: namedLists(inputs?.own).length };
}

// ── the boxes, both ways ──
const chartSaid = (b) => (b.block === "pie" ? `pie by ${propSaid(b.by)}` : b.block === "bar" ? `bars by ${propSaid(b.x)}` : `grid by ${b.rows.map((r) => propSaid(r.property)).join(" and ")}`);
/** Every chart on every list kept: [value, words], the value naming the chart and its list. */
function chartsOf(inputs) {
  return namedLists(inputs.own).flatMap((o) => {
    let tool = null;
    try { tool = toolOf(o, inputs); } catch { tool = null; }
    return (tool?.blocks ?? []).filter((b) => CHARTS.includes(b.block)).map((b) => [`${b.id}|${o.name}`, `${quoted(o)}: ${chartSaid(b)}`]);
  });
}

/** Everyone a page can be given to: the person asking first, the owner, then their people. people: null where they can't be read. */
const everyone = ({ me, people }) => {
  const all = [{ id: OWNER, name: me.id === OWNER ? me.name ?? "The owner" : "The owner", seat: seatOf({ role: "owner" }) }, ...(people ?? []).map((p) => ({ id: p.id, name: p.name, seat: seatOf(p) }))];
  return [...all.filter((p) => p.id === me.id), ...all.filter((p) => p.id !== me.id)];
};

/** A kept page as the browser sends its boxes back. */
const formOf = (page, own) => ({ name: page.name, people: given(page).map((p) => p.id), parts: partsOf(page).map((p) => {
  const list = p.as === "note" ? null : homeOf(p, own), name = list?.name ?? p.list ?? "";
  return { as: p.as, from: p.as === "chart" && list ? `${p.block ?? ""}|${name}` : name, n: String(p.n ?? 5), width: p.wide ? "full" : "half", words: p.words ?? "" };
}) });

/** Whatever was sent, held to the shape of the form and to the lists this business keeps. base: the page as it was kept. */
function tidyForm(asked, base, inputs, charts) {
  const own = namedLists(inputs.own);
  const parts = objects(asked?.parts).slice(0, MAX_PARTS + 1).map((x) => {
    const as = KINDS.some(([k]) => k === x.as) ? x.as : "rows", from = str(x.from, 100), cut = from.indexOf("|");
    const n = ROWS.includes(Number(x.n)) ? Number(x.n) : 5, wide = x.width === "full", words = str(x.words, MAX_WORDS);
    if (as === "note") return { as, wide, words, from: "", n };
    // the list by its name as it stands, else by the moment it was kept, for one renamed while this was open
    const name = own.some((o) => same(o.name, from)) || cut < 0 ? from : from.slice(cut + 1), was = base && partsOf(base).find((p) => same(p.list, name));
    const list = own.find((o) => same(o.name, name)) ?? (was ? homeOf(was, own) : null), block = cut < 0 ? "" : from.slice(0, cut);
    if (as !== "chart") return { as, wide, n, words, list, name: list?.name ?? name, gone: Boolean(name && !list) };
    const has = list ? charts.filter(([k]) => k.endsWith(`|${list.name}`)) : [], pick = has.find(([k]) => k === `${block}|${list.name}`) ?? has[0];
    return { as, wide, n, words, list, name: list?.name ?? name, gone: Boolean(name && !list), block: pick ? pick[0].slice(0, pick[0].indexOf("|")) : "", bare: Boolean(list && !pick) };
  });
  return { name: str(asked?.name, MAX_NAME), people: [...new Set((Array.isArray(asked?.people) ? asked.people : []).filter((x) => typeof x === "string"))].slice(0, 60), parts };
}

/** What a part still needs before it can be kept, or null. */
function wants(p, charts) {
  if (p.as === "note") return p.words ? null : "Write the note, or take that part off.";
  if (p.as === "chart" && !charts.length) return "None of your lists has a chart yet. Open one in Hubris, press Change it, and add a chart there.";
  if (p.gone) return null;   // it says so on the part itself, and shows nothing: the page can still be kept
  if (!p.list) return p.as === "chart" ? "Choose which chart to show." : "Choose which list each part shows, or take the empty one off.";
  return p.bare ? `${quoted(p.list)} has no chart. Choose one that has, or show its rows.` : null;
}
const keptPart = (p, i, base) => {
  const at = { id: `p${i + 1}`, as: p.as, wide: p.wide };
  if (p.as === "note") return { ...at, words: p.words };
  // a list that is gone keeps what it was known by, so the part fills again if the list is put back
  const was = p.list ? null : base && partsOf(base).find((x) => same(x.list, p.name)), made = p.list ? p.list.made_at : was?.made;
  return { ...at, list: p.name, ...(made ? { made } : {}), ...(p.as === "rows" ? { n: p.n } : {}), ...(p.as === "chart" && (p.block || was?.block) ? { block: p.block || was.block } : {}) };
};

/** A new page's first part, or the part put on for a list: its rows, and one already on the page is not put on twice. */
export const partFor = (name) => ({ as: "rows", from: name, n: "5", width: "half", words: "" });
/** What the form opens with: { id, seal, form } of a kept page, or { form } of a new one. add: a kept list to put on it. */
export function pageForm(inputs, id, add = null) {
  const page = id === "1" ? null : live(inputs.setup).find((p) => p.id === id);
  if (!page && id !== "1") return null;
  const own = namedLists(inputs.own), list = add ? own.find((o) => same(o.name, add)) : null, form = page ? formOf(page, own) : { name: "", people: [], parts: [] };
  const full = Boolean(list) && form.parts.length >= MAX_PARTS;
  if (list && !full) form.parts.push(partFor(list.name));
  else if (!page && own.length) form.parts.push(partFor(own[0].name));
  return { ...(page ? { id: page.id, was: page.name, seal: sealOf(page) } : {}), form, ...(full ? { say: `A page holds ${MAX_PARTS} parts at most. Take one off to make room for ${quoted(list)}.` } : {}) };
}

/** What each person it is given to will not see: [{ name, hidden: [list names], none }]. */
function hiddenFrom(page, inputs, ctx, who) {
  return who.filter((p) => !(p.seat.costs && p.seat.prices)).map((p) => {
    const c = ctxOf(inputs, { seat: p.seat, me: { id: p.id } }), parts = partsOf(page), hidden = parts.filter((x) => (x.as === "note" || homeOf(x, inputs.own)) && !seenPart(x, c));
    return { name: p.name, hidden: [...new Set(hidden.map((x) => (x.as === "note" ? "a note with a figure in it" : homeOf(x, inputs.own).name)))], none: hidden.length === parts.length };
  }).filter((x) => x.hidden.length);
}

const idFor = (at, setup) => { let k = Date.parse(at) || 1, id; do id = `p${(k++).toString(36)}`; while (stored(setup).some((p) => p.id === id)); return id; };
/** The pages as they are kept: those in use, and the newest few taken out. */
const packed = (pages) => { const off = pages.filter((p) => p.off).sort((a, b) => String(b.off).localeCompare(String(a.off))).slice(0, MAX_OFF); return pages.filter((p) => !p.off || off.includes(p)); };
const FULL = `You have ${MAX_PAGES} pages, as many as Hubris keeps. Take one out first.`;

export function pageAnswer(inputs, asked, ctx) {
  const { seat, me = { id: OWNER, name: null }, at = null } = ctx;
  if (!seat.full) return { say: NOT_YOURS };
  if (!lastDay(inputs)) return { say: "Send your invoices first." };
  const setup = inputs.setup ?? {}, id = str(asked?.id, 40), page = id ? stored(setup).find((p) => p.id === id) ?? null : null;
  const save = (pages, more) => ({ setup: { ...setup, pages: packed(pages) }, ...more });
  if (asked?.do === "off" || asked?.do === "back") {
    const back = asked.do === "back";
    if (!page || Boolean(page.off) !== back) return { say: back ? "That page can't be put back any more." : "That page isn't here any more." };
    if (back && live(setup).length >= MAX_PAGES) return { say: FULL };
    const { off: _o, ...rest } = page, now = back ? rest : { ...page, off: at };
    return save(stored(setup).map((p) => (p === page ? now : p)), { id: page.id, log: { what: back ? "page_back" : "page_off", detail: { id: page.id, name: page.name } }, said: back ? `Put back: ${theirName(page.name, inputs?.own)}.` : `Taken out: ${page.name}. The lists on it stay in Hubris.` });
  }
  const keeps = asked?.do === "keep";
  if (id && (!page || page.off)) return { say: "That page isn't here any more." };
  if (page && sealOf(page) !== asked.seal) return { say: `${theirName(page.name, inputs?.own)} was changed since you opened this. Open it again to see it as it is now.` };
  if (!page && keeps && live(setup).length >= MAX_PAGES) return { say: FULL };
  const charts = chartsOf(inputs), f = tidyForm(asked?.form, page, inputs, charts), all = everyone({ me, people: ctx.people });
  let problem = f.parts.map((p) => wants(p, charts)).find(Boolean) ?? null;
  if (f.parts.length > MAX_PARTS) { problem = `A page holds ${MAX_PARTS} parts at most.`; f.parts.length = MAX_PARTS; }
  const ready = f.parts.filter((p) => !wants(p, charts));
  if (!f.parts.length) problem = "Put at least one part on it.";
  // who it is for: only people the business has. Where they can't be read just now, whoever had it keeps it
  const had = new Map((page ? given(page) : []).map((p) => [p.id, p])), known = new Map(all.map((p) => [p.id, p]));
  const people = f.people.filter((x) => known.has(x) || (!ctx.people && had.has(x))).map((x) => ({ id: x, name: known.get(x)?.name ?? had.get(x)?.name ?? null, at: had.get(x)?.at ?? at }));
  const next = { id: page?.id ?? (at ? idFor(at, setup) : "new"), name: f.name || page?.name || "Your new page", parts: ready.map((p, i) => keptPart(p, i, page)), for: people };
  if (!keeps) {
    return { form: { ...f, charts, lists: namedLists(inputs.own).map((o) => o.name), called: Object.fromEntries(namedLists(inputs.own).map((o) => [o.name, quoted(o)])), everyone: all.map(({ id: k, name }) => ({ id: k, name, me: k === me.id, on: people.some((p) => p.id === k) })), was: page?.name ?? null,
      hidden: hiddenFrom(next, inputs, ctx, all.filter((p) => people.some((x) => x.id === p.id))) }, preview: pageAs(next, ctxOf(inputs, ctx)), ...(problem ? { say: problem } : {}) };
  }
  if (problem) return { say: problem };
  if (!f.name) return { say: "Give it a name you'll know it by." };
  const twin = live(setup).find((p) => p !== page && same(p.name, f.name));
  if (twin) return { say: `You already have a page called ${theirName(twin.name, inputs?.own)}. Give this one another name.` };
  const bare = ({ made_at: _m, at: _a, ...p }) => sealOf(JSON.parse(JSON.stringify(p)));
  if (page && bare(page) === bare(next)) return { say: "Nothing here is different yet." };
  const kept = { ...next, made_at: page?.made_at ?? at, at }, fresh = people.filter((p) => !had.has(p.id)).map((p) => (p.id === me.id ? "you" : p.name ?? "the owner"));
  return save(page ? stored(setup).map((p) => (p === page ? kept : p)) : [...stored(setup), kept], { id: kept.id, log: { what: "page_kept", detail: { id: kept.id, name: kept.name, parts: kept.parts.length, for: people.map((p) => p.id), was: page?.name } },
    said: `Kept: ${theirName(kept.name, inputs?.own)}.${fresh.length ? ` It is now first on Today for ${fresh.length > 3 ? `${n(fresh.length)} people` : fresh.join(", ").replace(/, ([^,]*)$/, " and $1")}.` : ""}` });
}
