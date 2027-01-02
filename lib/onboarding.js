/**
 * A new client's first screens (docs/build/FDE.md, "The first hour"), two of them:
 *
 *   file   nothing of theirs is in yet: drop in everything they have, or connect QuickBooks
 *   map    it is in: the map of their own business, drawn by lib/ontology_page.js mapScreen as Your business draws it, with what
 *          their files say is missing right under it, each with Build it, and the box to say one in their own words
 *
 * The very next thing after the file is the map (Hagen, 2026-12-29). Which of the two they are on is worked out from their files on
 * every view, so a browser closed half way opens on the same one, and nothing has to be pressed in between.
 *
 *   pathOf({ setup, inputs, discovery, seat, me, business, today, on, held })
 *       -> { stage: "file" } | { stage: "map", map, gaps, said }
 *     map    the screen's HTML, with GAPS and FILES standing where lib/onboarding_page.js puts what is missing and what they have sent
 *     gaps   the lists they keep by hand, one gap each (lib/gaps_now.js gapsNow)
 *     said   what they have said themselves, on the call or here, the last one first: [{ id, words, when, mine, may, by }]. It always stands before those
 *     on     what their own software adds to the map (lib/built/on_map.js), asked for beside the files
 *     held   what the software that is on keeps (lib/built/on_map.js heldIn), so a list kept there is no gap
 *   missingOf({ inputs, setup, discovery, seat, ont, today, held, me })   -> those gaps and what they said, { gaps, said }, for the map and Hubris after setup too; null
 *                                        for someone who doesn't see prices and costs. me: the id of whoever is looking, who is shown their own words, and the owner everybody's
 *   saidOf({ gaps, discovery, me })   that last list alone. One kept for a list on a spreadsheet (`of`) stands with the lists, or nowhere
 *   readSaid({ rows, inputs, ont })      what was read, in one line; ownSaid(ont) the same of a pile with no sales in it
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
import { shortDay } from "./local_time.js";
import { ON_CALL, whose } from "./owner_gaps.js";
import { discoveryOf, HEARD } from "./own_propose.js";
import { businessHref, mapFor, softOf } from "./owner_business.js";
import { onMap } from "./pile_keep.js";
import { askedOnce } from "./resolve.js";
import { filesIn, heldOf, mayTakeOut, outsOf } from "./files_sent.js";
import { SALES_ADD, dropPanel, outPanel, samePanel, sendButton } from "./pile_page.js";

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

/** The lists of their own on the map, counted: all there is to say where no sales are in, and one more thing where they are. */
export function ownSaid(ont) {
  const own = Object.keys(ont.kinds).filter((k) => ont.kinds[k].own && ont.things(k).length), lines = own.reduce((s, k) => s + ont.things(k).length, 0);
  return own.length ? `${many(own.length, "list")} of your own, ${many(lines, "line")} in all.` : "";
}

export function saidOf({ gaps = [], discovery = null, me = { owner: true } } = {}) {
  const call = discoveryOf(discovery), kept = (Array.isArray(gaps) ? gaps : []).filter((g) => g && typeof g.id === "string" && typeof g.words === "string" && !g.of);
  return [...HEARD.filter((k) => call[k] && !kept.some((g) => g.call === k)).map((k) => ({ id: `call-${k}`, words: call[k], when: ON_CALL, ...whose({ call: k }, me) })), ...kept.map((g) => ({ id: g.id, words: g.words, when: shortDay(g.at), ...whose(g, me), ...(g.change ? { change: g.change } : {}) }))].toReversed();
}

/** What is missing in a business now, for whoever sees both prices and costs (lib/access.js): what their files say, and what they said themselves. */
export function missingOf({ inputs, setup = inputs?.setup ?? {}, discovery = null, seat, ont = null, today = null, held = [], me = null }) {
  if (!seat.full || !onMap(inputs)) return null;
  const all = gapsNow({ inputs: { ...inputs, setup }, ont: ont ?? ontologyOf(inputs), today, held }), owner = seat.role === "owner";
  // what the owner asked for is no news to somebody who can neither build it nor take it out
  return { gaps: all, said: saidOf({ gaps: setup.gaps, discovery: discovery ?? setup.discovery ?? null, me: { owner, id: me } }).filter((g) => owner || g.mine) };
}

export function pathOf({ setup = {}, inputs = null, discovery = null, seat = seatOf({ role: "owner" }), business = "", today = null, me = null, on = null, held = [] } = {}) {
  const rows = inputs?.rows ?? [];
  if (!onMap(inputs)) return { stage: "file" };
  const whole = ontologyOf(inputs), ont = mapFor(whole, seat), sales = rows.length > 0;
  const { gaps, said } = missingOf({ inputs, setup, discovery, seat, ont: whole, today, held, me }) ?? { gaps: [], said: [] }, lists = namedLists(inputs.own), pieces = on?.pieces ?? [];
  // names in their files that may be one customer or one supplier: asked here once, and never joined without a yes
  const same = seat.full ? askedOnce(whole.proposals.filter((p) => ["customer", "supplier"].includes(p.kind))).map((p) => ({ key: p.key, kind: p.kind, from: p.from, to: p.to, why: p.why, ...(p.short ? { short: true, tos: p.tos } : {}) })) : [];
  const name = business || setup.business || "Your business";
  const map = mapScreen(ont, {
    href: businessHref, title: `${name}, mapped`, said: [sales ? readSaid({ rows, inputs, ont }) : "", ownSaid(ont), sales ? "" : SALES_ADD].filter(Boolean).join(" "), next: GAPS, more: FILES,
    top: !seat.full ? "" : outPanel(outsOf(setup, { seat, me: me ?? "owner", day: today, zone: setup.time_zone ?? setup.timezone }).filter((o) => o.lately)) + (setup.drop ? dropPanel(setup.drop, { href: businessHref, same, files: filesIn(setup), held: heldOf({ ...inputs, setup }), may: mayTakeOut(setup.drop.by, seat, me ?? "owner"), owns: seat.role === "owner" }) : samePanel(same)),
    // before anything is built the card that would say so is not drawn: what to build is right above it
    software: lists.length || pieces.length ? [...pieces.map(softOf), ...lists.map((o) => ({ name: o.name, href: businessHref({ build: o.name }), reads: [] }))] : null, built: on?.kinds ?? [], gaps,
    acts: `${seat.full ? sendButton() : ""}<a class="ws-btn" href="${businessHref({ moved: 1 })}">What came in</a>${seat.role === "owner" && sales ? `<button class="ws-btn" type="button" data-open>Open Today</button>` : ""}`,
  });
  return { stage: "map", map, gaps, said };
}
