/**
 * What the map says is missing, as one list with one way on: "Build it", which hands that gap to the owner's own LLM
 * (lib/built_page.js giveClaude). It is what setup shows under the map, and what a press names on every screen. Three readings go in: the gaps on the
 * map (lib/map_gaps.js), then what the days on their own sheets say (lib/sheet_gaps.js), then what their books don't say (lib/unseen.js) where the map has nothing of that sort already.
 *
 *   gapsNow({ inputs, ont, asOf, today })   -> [{ id, icon, title, says, act, worth, stake, pic, asked }], the most pressing first
 *        asked: the id its words are kept under, once Build it was pressed (setup.gaps, `of`)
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
const UNSEEN = "un:";
const ofUnseen = (u) => ({ id: UNSEEN + u.key, kind: null, icon: u.icon, title: u.title, says: u.fact, act: u.act.replace(/\.$/, ""), worth: null, stake: "", pic: null, up: u.pic });

export const askedOf = (setup) => new Map((Array.isArray(setup?.gaps) ? setup.gaps : []).filter((g) => typeof g?.of === "string" && typeof g.id === "string").map((g) => [g.of, g.id]));

const ownSheets = ({ inputs, ont, today = null }) => sheetGaps({ inputs, ont, today: today ?? inputs?.today ?? null }).map((g) => ({ kind: null, worth: null, stake: "", pic: null, ...g }));
export function gapsNow({ inputs, ont, asOf, today = null }) {
  const asked = askedOf(inputs?.setup), sheets = ownSheets({ inputs, ont, today });
  // their own sheets say what is wrong on them with no sales in yet
  if (!inputs?.rows?.length || !asOf) return sheets.map((g) => ({ ...g, asked: asked.get(g.id) ?? null }));
  const found = gapsOf({ inputs, ont, asOf, kept: [], right: inputs.setup?.right, ...(today ? { today } : {}) });
  const kinds = new Set(found.map((g) => g.kind)), more = unseenOf({ inputs, asOf }).filter((u) => !(SAID_BY[u.key] ?? []).some((k) => kinds.has(k)));
  return [...found.map(({ id, kind, icon, title, says, act, worth, stake, pic }) => ({ id, kind, icon, title, says, act, worth: worth ?? null, stake: stake ?? "", pic: pic ?? null })), ...sheets, ...more.map(ofUnseen)]
    .map((g) => ({ ...g, asked: asked.get(g.id) ?? null }));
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
