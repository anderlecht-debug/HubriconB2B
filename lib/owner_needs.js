/**
 * What waits for the owner's yes, in one place (docs/build/FDE.md, "The inbox"). Until 2026-12-21 a draft their own AI
 * kept was on no screen at all, and a close call on two names sat on Your business, seen only by an owner who went
 * looking. This gathers them for one card, first on Today (lib/owner_needs_card.js):
 *
 *   drafts   a note, a price change or an order the owner's own AI kept (lib/mcp/drafts.js), whole, with the text to copy.
 *            Hubricon sends none of them: the owner copies it, sends it as themselves, and says so, or drops it
 *   lists    the lists their AI built, for their rows in Build (lib/built_table.js): { name, build, asked, total, needs, stuck, again, first, when }
 *   changes  a change to the map the owner's own AI proposed (lib/owner_proposals.js), drawn as Your business draws it
 *   joins    two names the map thinks may be one thing (lib/ontology.js proposals): the same, or not
 *   ready    a list built from the owner's own words and not kept yet. Hubris's own suggestions are not here (Hagen,
 *            2026-12-19: "Only what owners name or keep")
 *
 *   needsView({ inputs, ont, drafts, proposals, yours, timeZone })   ont is the map of inputs, where the caller has it
 *                                 -> { changes, moreChanges, drafts, moreDrafts, joins, moreJoins, ready, total }, or null
 *   draftText(kind, draft)                          -> the words to copy into an email
 *
 * Pure: no clock, no storage. Server only (the map is worked out here); the card is what the browser loads.
 */
import { apartKey, ontologyOf } from "./ontology.js";
import { offerSaid } from "./owner_business.js";
import { draftsOf, listsFirst } from "./ai_draft.js";
import { whenSaid } from "./own.js";
import { proposalItem } from "./owner_proposals.js";

/** How many of each Today shows. The next draft comes up as one is answered; every change and pair is on Your business. */
export const CHANGES_SHOWN = 3, DRAFTS_SHOWN = 6, JOINS_SHOWN = 3;
// a part that sells for a fraction of a cent is copied at its real price, never rounded to another one
const price = (n) => `$${Number(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`;
const qty = (n) => Number(n).toLocaleString("en-US", { maximumFractionDigits: 4 });
/** The old price comes from invoices read in whole cents, which under a dollar can be off by enough to matter: left out. */
const was = (n) => (n == null || n < 1 ? "" : `, was ${price(n)}`);
const text = (v) => (typeof v === "string" ? v.trim() : "");

export function draftText(kind, d) {
  const items = Array.isArray(d?.items) ? d.items : [], words = text(d?.words);
  const named = (x) => (x.code && x.code !== x.item ? `${x.item} (${x.code})` : x.item);
  if (kind === "note") return words;
  const lines = items.map((x) => (kind === "order" ? `${qty(x.qty)} x ${named(x)}` : `${named(x)}: ${price(x.unit_price_usd)}${was(x.was_usd)}`));
  return [kind === "order" ? "Please send us:" : "Our new prices for you:", lines.join("\n"), words].filter(Boolean).join("\n\n");
}

const WHAT = { note: "A note to", price: "New prices for", order: "An order to" };
function dayOf(iso, timeZone) {
  try { return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone }).format(new Date(iso)); } catch { return ""; }
}

/** What the customer a draft is for owes by the owner's own files, said beside whatever the draft says: an AI's words can name any figure. */
function owesSaid(d, ont) {
  if (d.kind === "order" || !ont) return null;
  const x = ont.get("customer", d.draft.to) ?? ont.things("customer").find((c) => c.account === d.draft.to);
  if (!x) return null;
  if (x.open_usd == null) return `Your files don't say what ${x._title} owes you.`;
  return x.open_usd > 0 ? `By your files, ${x._title} owes you ${price(x.open_usd)}.` : `By your files, ${x._title} owes you nothing.`;
}

export function needsView({ inputs = null, ont = null, drafts = [], proposals = [], yours = null, timeZone = "America/Chicago" } = {}) {
  ont ??= inputs?.rows?.length || (proposals.length && inputs) ? ontologyOf(inputs) : null;
  const waiting = (drafts ?? []).filter((d) => WHAT[d?.kind] && text(d.draft?.to)).map((d) => ({
    id: d.id, what: WHAT[d.kind], to: d.draft.to, kind: d.kind, asked: text(d.draft.asked) || null, when: dayOf(d.created_at, timeZone), text: draftText(d.kind, d.draft), owes: owesSaid(d, ont),
  })).filter((d) => d.text);
  const joins = (inputs?.rows?.length ? ont.proposals : []).map((p) => ({ key: apartKey(p), why: p.why, ...offerSaid(ont, p) }));
  // before the owner keeps any list, Today's own card names every list that is ready (lib/owner_page.js readyCard)
  const ready = yours?.lists?.length ? (yours.proposed ?? []).filter((p) => p.from === "gap" || p.from === "discovery").map((p) => ({ name: p.name, asked: p.asked })) : [];
  // a list that is ready changes nothing until it is kept, so it is named and not counted with what waits
  const total = proposals.length + waiting.length + joins.length;
  const lists = proposals.length && inputs ? draftsOf(proposals, inputs) : [];
  return total || ready.length ? { lists: lists.filter((d) => d.does === "keep").reverse().map((d) => ({ name: d.name, build: d.key, asked: d.asked, total: d.today, needs: d.needs, stuck: Boolean(d.why), again: Boolean(d.replaces), first: d.rows[0]?.who ?? "", when: whenSaid(d.own.every) })),
    changes: listsFirst(proposals).slice(0, CHANGES_SHOWN).map((p) => proposalItem(ont, p, lists)), moreChanges: Math.max(0, proposals.length - CHANGES_SHOWN),
    drafts: waiting.slice(0, DRAFTS_SHOWN), moreDrafts: Math.max(0, waiting.length - DRAFTS_SHOWN), joins: joins.slice(0, JOINS_SHOWN), moreJoins: Math.max(0, joins.length - JOINS_SHOWN), ready, total } : null;
}
