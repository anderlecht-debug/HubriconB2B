/**
 * What looks wrong and what is stuck in the owner's own files, for the top of Today (docs/build/FDE.md, "Today, in ten
 * seconds"). Both are read as Your business reads them, lib/odd.js and lib/flow.js, so the two screens never disagree;
 * until 2026-12-22 they were on Your business alone, where an owner had to go looking.
 *
 *   firstView(ont, setup, gaps)   -> { odd, moreOdd, waits, moreWaits, line, from, checked } or null with no map
 *     odd     lines worth a look, the most money first: { label, title, href, when, says, key, yes }; key is its button's
 *     waits   one customer's or supplier's work past its usual: { label, title, href, worth, says }
 *     line    the same in a sentence or two for Today's headline, or "" when there is nothing
 *     checked what was looked at when nothing stands out, or "" where the files hold too little to say
 *
 * gaps: what lib/map_gaps.js found on the same map, where it was read: the line counts who is behind on paying from it.
 * For a seat that sees costs and prices only (lib/owner_route.js viewFor): it is worked out on the whole map.
 * Pure: no clock, no storage. Server only; lib/owner_first_card.js is what the browser draws it with.
 */
import { dayShort } from "./day_said.js";
import { STEPS, flowOf, stuckSaid } from "./flow.js";
import { oddRows } from "./odd.js";
import { businessHref } from "./owner_business.js";

export const SHOWN = 3;
const usd = (x) => `$${Math.round(x).toLocaleString("en-US")}`;
const count = (n, one, many = `${one}s`) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

/** Who is behind on paying, as the cards have it: the ones shown and the ones past them. */
function owedOf(gaps) {
  const xs = gaps.filter((g) => g.kind === "unpaid").sort((a, b) => b.worth - a.worth);
  return { many: xs.length + (gaps.unpaid?.more ?? 0), worth: xs.reduce((t, g) => t + g.worth, 0) + (gaps.unpaid?.worth ?? 0), top: xs[0]?.on.title };
}
/** late: counted from the rows below, which hold what is past due; without them, from what waits past its usual. */
const owedSaid = ({ many, worth, top }, late = false) => (late ? (many === 1 ? `${top} has ${usd(worth)} past due.` : `${many} customers have ${usd(worth)} past due, ${top} the most.`) : many === 1 ? `${top} has ${usd(worth)} unpaid past its usual time to pay.` : `${many} customers have ${usd(worth)} unpaid past their usual time to pay, ${top} the most.`);

function lineOf(odd, steps, gaps) {
  const out = [], all = odd.length && odd.every((x) => x.worth != null) ? odd.reduce((s, x) => s + x.worth, 0) : null;
  if (odd.length) out.push(`${count(odd.length, "entry", "entries")} in your files ${odd.length === 1 ? "is" : "are"} worth a look${all ? `, ${usd(all)}${odd.length === 1 ? "" : " between them"}` : ""}.`);
  const owed = gaps && owedOf(gaps);
  if (owed?.many) out.push(owedSaid(owed, true));
  for (const s of steps.filter((x) => x.held && !(gaps && x.step === "paid"))) {
    const [top] = s.stuck, worth = s.stuck.every((x) => x.worth != null) ? s.stuck.reduce((t, x) => t + x.worth, 0) : null;
    if (s.step === "paid" && worth) {
      out.push(owedSaid({ many: s.stuck.length, worth, top: top.name }));
    } else out.push(STEPS[s.step].due ? `${count(s.held, STEPS[s.step].one)} ${s.held === 1 ? "is" : "are"} late.` : `${count(s.held, STEPS[s.step].one)} ${s.held === 1 ? "has" : "have"} waited longer than usual.`);
  }
  return out.join(" ");
}

export function firstView(ont, setup = {}, gaps = null) {
  if (!ont) return null;
  const odd = oddRows(ont, {}, { href: businessHref, right: setup?.right }), steps = flowOf(ont);
  const waits = steps.flatMap((s) => s.stuck.map((x) => ({ label: STEPS[s.step].title, title: x.name, worth: x.worth == null ? null : usd(x.worth), says: stuckSaid(s.step, x).join(" "),
    href: businessHref(x.known ? { thing: x.of, key: x.who } : { thing: x.things[0].kind, key: x.things[0].key }) })));
  // said only of a step with enough behind it to know its usual, and with something waiting in it
  const judged = steps.filter((s) => s.waiting && !s.few && !s.held && !s.unjudged && !STEPS[s.step].due && !s.never.length && !s.skipped.length);
  const checked = odd.length || waits.length || !ont.asOf ? "" : [`Nothing in the last 4 weeks of your files stands out from what came before it.`,
    ...judged.map((s) => `None of the ${count(s.waiting, STEPS[s.step].one)} waiting ${s.step === "paid" ? "to be paid " : ""}is past its usual.`)].join(" ");
  return { odd: odd.slice(0, SHOWN).map(({ worth: _w, ...x }) => x), moreOdd: Math.max(0, odd.length - SHOWN), waits: waits.slice(0, SHOWN), moreWaits: Math.max(0, waits.length - SHOWN),
    total: odd.length + waits.length, line: lineOf(odd, steps, gaps), checked, from: ont.asOf ? `From your own files, to ${dayShort(ont.asOf, ont.day ?? ont.asOf)}.` : "" };
}
