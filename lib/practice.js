/**
 * A call to practice on (the private page's #practice): the calling screen itself (lib/caller_page.js), with the flow as
 * it stands today, on invented businesses. Everything happens in the browser: nothing is dialled, saved or sent, and no
 * number here can ring (555-0100 to 555-0199 are kept for made-up numbers).
 *
 *   practiceState(done)        what the screen draws after `done` practice calls: the owner to call and the one after
 *   afterPractice(state, call) the next state, with the day's figures moved as a real call moves them
 *   throwOne(state, hit)       an objection this owner would raise that hasn't come up yet on this call, by its key
 *   PEOPLE                     the invented owners, each with how they are and what they push back with
 */
import { FLOW, OBJECTIONS, PER_DAY, flowFor } from "./caller.js";

const person = (n, owner, business, city, category, trade, why, notes, throws) => ({ id: `practice-${n}`, owner_name: owner, owner_first: owner.split(" ")[0], business, city, category, trade, why, notes, throws, phone: `(214) 555-01${String(40 + n)}` });
export const PEOPLE = [
  person(1, "Dale Whitlow", "Whitlow Sheet Metal", "Waco", "sheet metal parts", "fabrication", "A sheet metal shop, about 30 people", "Blunt and busy. Asks the price early.", ["e", "g", "c"]),
  person(2, "Priya Nair", "Nair Precision", "Fort Worth", "machined parts", "fabrication", "A machine shop, about 18 people", "Friendly, and proud of the system they have.", ["c", "h", "d"]),
  person(3, "Marcus Bell", "Bell Millwork", "Tyler", "cabinets and millwork", "building", "A cabinet maker, about 12 people", "Says it's too small a shop for this.", ["k", "b", "a"]),
  person(4, "Rosa Medina", "Medina Packaging", "Garland", "paper and packaging", "packaging", "A box and packaging maker, about 45 people", "Careful with their files. Wants to know who else does this.", ["f", "i", "l"]),
  person(5, "Hal Jorgensen", "Jorgensen Pump and Valve", "Lubbock", "pumps", "machinery", "A pump maker, about 60 people", "Been burned by software before. Slow to trust.", ["l", "j", "b"]),
];

const shown = (p) => ({
  id: p.id, business: p.business, first: p.owner_first, owner: p.owner_name, city: p.city, sells: null, category: p.category, trade: p.trade, app: null, fact: null, competitor: null, competitorFact: null,
  why: p.why, phone: p.phone, phoneKind: null, tel: null, qr: null, tz: "America/Chicago", isCallback: false, okToText: false, notes: p.notes, history: [], throws: p.throws, flow: flowFor(p, {}),
});
const none = { dials: 0, pickups: 0, conversations: 0, meets: 0 };

export function practiceState(done = 0, today = none) {
  const at = (n) => shown(PEOPLE[n % PEOPLE.length]);
  return { practice: true, done, lead: at(done), upcoming: at(done + 1), closed: null, today: { ...today, ofDay: `${today.dials} of ${PER_DAY}` }, bufferDays: null, settings: {} };
}

/** The problem and past it is a conversation, as a real call counts it (lib/caller.js dayStats). */
const reached = (step) => FLOW.findIndex((x) => x.key === step) >= 2;
const PICKED_UP = new Set(["not_interested", "callback", "meet_booked", "dnc"]);
export function afterPractice(state, { outcome, step = null, objections = [] } = {}) {
  const t = state.today, up = PICKED_UP.has(outcome);
  return practiceState(state.done + 1, { dials: t.dials + 1, pickups: t.pickups + (up ? 1 : 0), meets: t.meets + (outcome === "meet_booked" ? 1 : 0),
    conversations: t.conversations + (up && (reached(step) || objections.length || ["meet_booked", "callback"].includes(outcome)) ? 1 : 0) });
}

/** What this kind of owner says first, then any other on the list; once every one has come up they come round again. */
export function throwOne(state, hit = [], roll = Math.random) {
  const own = (state.lead?.throws ?? []).filter((k) => !hit.includes(k));
  if (own.length) return own[0];
  const rest = OBJECTIONS.map((o) => o.key).filter((k) => !hit.includes(k)), from = rest.length ? rest : OBJECTIONS.map((o) => o.key);
  return from[Math.min(from.length - 1, Math.floor(roll() * from.length))];
}
