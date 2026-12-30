/**
 * What the map says is missing, as one list with one way on: "Build it", which hands that gap to the owner's own LLM
 * (lib/built_page.js giveClaude). It is what setup shows under the map, and what a press names on every screen. Three readings go in: the gaps on the
 * map (lib/map_gaps.js), then what the days on their own sheets say (lib/sheet_gaps.js), then what their books don't say (lib/unseen.js) where the map has nothing of that sort already.
 *
 *   gapsNow({ inputs, ont, asOf, today, gaps })   -> [{ id, icon, title, says, act, worth, stake, pic, asked }], the most pressing first
 *        gaps: those on the map where they were worked out already
 *        about: { kind, key, title }, the one thing on the map it is about, or the kind alone
 *        hits: the keys of what it is about too: the items a customer dropped or a supplier raised, or the lines of a sheet that are past their day
 *        asked: the id its words are kept under, once Build it was pressed (setup.gaps, `of`)
 *        whole: true gives every one the map has room to draw, not the top ones alone, each with what it is about
 *        (on: { kind, key }), for the owner's LLM to read (lib/mcp/readings.js): the same words, from the same place
 *   gapNamed(id, { inputs, ont, asOf })     -> that one as it stands on their files now, or null
 *   requestOf(gap)                          -> its own words as the request: what is going on and what to do, whole sentences, MAX_WORDS at most
 *   askedOf(setup)                          -> Map of a gap's id to the id its words are kept under
 *
 * Nothing here offers a list. Pure: no clock, no storage. Server only.
 */
import { everyGap, gapsOf } from "./map_gaps.js";
import { MAX_WORDS } from "./owner_gaps.js";
import { sheetGaps } from "./sheet_gaps.js";
import { unseenOf } from "./unseen.js";

/** The gap on the map that already says what each of these would. */
const SAID_BY = { "p:dropped": ["dropped"], "p:late": ["quiet"], "p:price": ["cost_up"], "p:supplier": ["cost_up"] };
/** The gaps that touch items: the line on the map that broke is between those and the one it is about (lib/money_map.js). */
const HITS = new Set(["dropped", "cost_up"]);
const itemsOf = (touches) => (touches ?? []).filter((t) => t.thing === "item").map((t) => new URLSearchParams(t.href.split("?")[1]).get("key"));
const UNSEEN = "un:";
/** The kind each of those is about, for the box it marks on the map. */
const ABOUT = { dropped: "customer", late: "customer", price: "customer", supplier: "supplier" };
const ofUnseen = (u) => ({ about: ABOUT[u.key] ? { kind: ABOUT[u.key] } : null, id: UNSEEN + u.key, kind: null, icon: u.icon, title: u.title, says: u.fact, act: u.act.replace(/\.$/, ""), worth: null, stake: "", pic: null, up: u.pic });

export const askedOf = (setup) => new Map((Array.isArray(setup?.gaps) ? setup.gaps : []).filter((g) => typeof g?.of === "string" && typeof g.id === "string").map((g) => [g.of, g.id]));

/** On the line itself: the day of its own that has gone by, or the count that is low. A property's name says which column the gap is about. */
const shortOf = (kind, id, ont, today) => { const p = id.split(":").at(-1), date = ont.propertiesOf(kind)[p]?.type === "date"; return { p, date, day: today }; };
const ownSheets = ({ inputs, ont, today = null }) => sheetGaps({ inputs, ont, today: today ?? inputs?.today ?? null }).map(({ lines, on, ...g }) => ({ hits: lines ?? [], short: g.unbilled ? { says: "Not invoiced" } : shortOf(on.thing, g.id, ont, today ?? inputs?.today ?? null), about: { kind: on.thing, title: on.title }, kind: null, worth: null, stake: "", pic: null, ...g }));
/**
 * The first of each sort before a second of any: three customers past due, one under the other, would hide the finished work nobody billed.
 * Work never billed stands right after the first; what the books don't say comes last.
 */
function inOrder(onMap, sheets, unseen) {
  const met = new Set(), firsts = onMap.filter((g) => !met.has(g.kind) && met.add(g.kind)), again = onMap.filter((g) => !firsts.includes(g)), billed = sheets.filter((g) => g.unbilled);
  return [...firsts.slice(0, 1), ...billed, ...firsts.slice(1), ...sheets.filter((g) => !g.unbilled), ...again, ...unseen].map(({ unbilled: _, ...g }) => g);
}
export function gapsNow({ inputs, ont, asOf, today = null, gaps = null, whole = false, me = null }) {
  const asked = askedOf(inputs?.setup), sheets = ownSheets({ inputs, ont, today });
  // their own sheets say what is wrong on them with no sales in yet
  if (!inputs?.rows?.length || !asOf) { const alone = sheets.map(({ unbilled: _, ...g }) => ({ ...g, asked: asked.get(g.id) ?? null })); return whole ? Object.defineProperty(alone, "left", { value: 0 }) : alone; }
  const found = gaps ?? gapsOf({ inputs, ont, asOf, kept: [], right: inputs.setup?.right, me, ...(today ? { today } : {}) });
  const kinds = new Set(found.map((g) => g.kind)), more = unseenOf({ inputs, asOf }).filter((u) => !(SAID_BY[u.key] ?? []).some((k) => kinds.has(k)));
  const onMap = [...found, ...(whole ? found.rest : [])].map(({ id, kind, icon, title, says, act, worth, stake, pic, on, touches, team }) => ({ ...(team ? { team } : {}), ...(HITS.has(kind) ? { hits: itemsOf(touches) } : {}), about: on?.thing ? { kind: on.thing, key: on.key, title: on.title } : null, id, kind, icon, title, says, act, worth: worth ?? null, stake: stake ?? "", pic: pic ?? null, ...(whole ? { on: { kind: on.thing, key: on.key } } : {}) }));
  const out = inOrder(onMap, sheets, more.map(ofUnseen))
    .map((g) => ({ ...g, asked: asked.get(g.id) ?? null }));
  // how many more there are than the map has room to draw
  return whole ? Object.defineProperty(out, "left", { value: found.more + (found.unpaid?.more ?? 0) - found.rest.length }) : out;
}

export function gapNamed(id, { inputs, ont, asOf }) {
  if (id.startsWith("sheet:")) return ownSheets({ inputs, ont }).find((g) => g.id === id) ?? null;
  if (!inputs?.rows?.length || !asOf) return null;
  if (id.startsWith(UNSEEN)) { const u = unseenOf({ inputs, asOf }).find((x) => UNSEEN + x.key === id); return u ? ofUnseen(u) : null; }
  return everyGap({ inputs, ont }).find(id) ?? null;
}

const stop = (s) => (/[.?!]$/.test(s) ? s : `${s}.`);
export function requestOf(g) {
  let out = stop(String(g.title));
  for (const s of [...String(g.says ?? "").split(/(?<=[.?])\s+(?=[A-Z0-9$])/), String(g.act ?? "")].map((x) => x.trim()).filter(Boolean).map(stop)) if (`${out} ${s}`.length <= MAX_WORDS) out += ` ${s}`;
  return out.slice(0, MAX_WORDS);
}
