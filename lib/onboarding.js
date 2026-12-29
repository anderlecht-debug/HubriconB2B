/**
 * A new client's first screens (docs/build/FDE.md, "The first hour"), two of them:
 *
 *   file   nothing of their sales is in yet: connect QuickBooks, or send one file
 *   map    it is in: the map of their own business, drawn by lib/ontology_page.js mapScreen as Your business draws it, with what
 *          their files say is missing right under it, each with Build it, and the box to say one in their own words
 *
 * The very next thing after the file is the map (Hagen, 2026-12-29). Which of the two they are on is worked out from their files on
 * every view, so a browser closed half way opens on the same one, and nothing has to be pressed in between.
 *
 *   pathOf({ setup, inputs, discovery, seat, me, business, today, asOf })
 *       -> { stage: "file" } | { stage: "map", map, gaps, said }
 *     map    the screen's HTML, with GAPS and FILES standing where lib/onboarding_page.js puts what is missing and what they have sent
 *     gaps   what their files say is missing (lib/gaps_now.js gapsNow), the most pressing first
 *     said   what they have said themselves, on the call or here, the last one first: [{ id, words, mine, may, by }]
 *   saidOf({ gaps, discovery, found, me })   that last list alone; found: the ids already standing as gaps of their own
 *   readSaid({ rows, inputs, ont })      what was read, in one line
 *
 * It offers no list. Pure: no clock, no storage, no network. Server only.
 */
import { seatOf } from "./access.js";
import { gapsNow } from "./gaps_now.js";
import { aheadOf, lastDay } from "./last_day.js";
import { FILES, GAPS } from "./onboarding_page.js";
import { ontologyOf } from "./ontology.js";
import { mapScreen } from "./ontology_page.js";
import { namedLists } from "./own.js";
import { whose } from "./owner_gaps.js";
import { discoveryOf, HEARD } from "./own_propose.js";
import { businessHref, mapFor } from "./owner_business.js";

const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dayOf = (iso) => `${MONTH[+iso.slice(5, 7) - 1]} ${+iso.slice(8)}, ${iso.slice(0, 4)}`;
const n = (x) => x.toLocaleString("en-US"), many = (c, one, more = `${one}s`) => `${n(c)} ${c === 1 ? one : more}`;
/** Fewer months than this say little of how often a customer usually orders. */
export const FEW_MONTHS = 6;

/** What was read, for them to set against what they know: how many lines, over which days, and what those hold. */
export function readSaid({ rows, inputs = {}, ont }) {
  const days = rows.map((r) => r.when).sort(), to = lastDay(rows, inputs.today) || days.at(-1), ahead = aheadOf(rows, inputs.today).map((r) => r.when).sort();
  const months = Math.max(1, Math.round((Date.parse(to) - Date.parse(days[0])) / 86400000 / 30.44)), of = (kind) => ont.things(kind).length;
  const held = [many(of("customer"), "customer"), many(of("item"), "item"), ...(of("supplier") ? [many(of("supplier"), "supplier")] : [])];
  // by name, so they see at once that it is their own business
  const top = ont.things("customer").filter((c) => c.spend_usd > 0).sort((a, b) => b.spend_usd - a.spend_usd).slice(0, 3).map((c) => c.account), stop = /\.$/.test(top.at(-1) ?? "") ? "" : ".";
  return `${many(rows.length, "invoice line")} read, ${dayOf(days[0])} to ${dayOf(to)}: ${held.slice(0, -1).join(", ")} and ${held.at(-1)}.`
    + (top.length > 1 ? ` The biggest: ${top.slice(0, -1).join(top.some((x) => x.includes(",")) ? "; " : ", ")} and ${top.at(-1)}${stop}` : "")
    // a line dated ahead is kept as they typed it, and they are told, since it is nearly always a slip
    + (ahead.length ? ` ${many(ahead.length, "line")} ${ahead.length === 1 ? "is" : "are"} dated ahead, ${dayOf(ahead[0])}${ahead.at(-1) > ahead[0] ? ` to ${dayOf(ahead.at(-1))}` : ""}.` : "") + (months < FEW_MONTHS ? " A longer history shows more." : "");
}

export function saidOf({ gaps = [], discovery = null, found = new Set(), me = { owner: true } } = {}) {
  const call = discoveryOf(discovery), kept = (Array.isArray(gaps) ? gaps : []).filter((g) => g && typeof g.id === "string" && typeof g.words === "string" && !(g.of && found.has(g.of)));
  return [...HEARD.filter((k) => call[k] && !kept.some((g) => g.call === k)).map((k) => ({ id: `call-${k}`, words: call[k], ...whose({ call: k }, me) })), ...kept.map((g) => ({ id: g.id, words: g.words, ...whose(g, me) }))].toReversed();
}

export function pathOf({ setup = {}, inputs = null, discovery = null, seat = seatOf({ role: "owner" }), business = "", today = null, me = null } = {}) {
  const rows = inputs?.rows ?? [];
  if (!rows.length) return { stage: "file" };
  const whole = ontologyOf(inputs), ont = mapFor(whole, seat), asOf = lastDay(rows, inputs.today) || null;
  // what waits on a price or a cost is only for someone who sees both (lib/access.js)
  const gaps = seat.full ? gapsNow({ inputs: { ...inputs, setup }, ont: whole, asOf, today }) : [], lists = namedLists(inputs.own);
  const name = business || setup.business || "Your business";
  const map = mapScreen(ont, {
    href: businessHref, title: `${name}, mapped`, said: readSaid({ rows, inputs, ont }), next: GAPS, more: FILES,
    // before anything is built the card that would say so is not drawn: what to build is right above it
    software: lists.length ? lists.map((o) => ({ name: o.name, href: businessHref({ build: o.name }), reads: [] })) : null,
    acts: `<a class="ws-btn" href="${businessHref({ moved: 1 })}">What came in</a>${seat.role === "owner" ? `<button class="ws-btn" type="button" data-open>Open Today</button>` : ""}`,
  });
  return { stage: "map", map, gaps, said: seat.full ? saidOf({ gaps: setup.gaps, discovery: discovery ?? setup.discovery ?? null, found: new Set(gaps.map((g) => g.id)), me: { owner: seat.role === "owner", id: me } }) : [] };
}
