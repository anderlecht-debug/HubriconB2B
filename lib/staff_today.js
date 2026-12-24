/**
 * Today for someone the owner added whose role hides costs or prices (docs/build/ACCESS.md): the owner's lists that are
 * theirs to open, and what on the map waits for someone in their role. Everything is worked out on the map as they see
 * it, so nothing hidden is in the view, let alone on the page. lib/staff_page.js draws it.
 *
 *   staffView(who, inputs, now)   the app for that seat: its rooms, greeting, the page given to them, and today: { work, lists, quiet, owed, arriving, jobs, quotes, stock,
 *                              from }, or today null before the business has a file in
 *
 * Pure: the clock comes in, no storage, no network.
 */
import { softwareList } from "./software.js";
import { aiSaid } from "./worked_out.js";
import { listFor } from "./access_lists.js";
import { greeting } from "./owner.js";
import { businessHref, mapFor, seesOn } from "./owner_business.js";
import { buyingFor } from "./owner_paperwork.js";
import { flowOf, stuckSaid } from "./flow.js";
import { treeFrom } from "./tree_data.js";
import { localNow } from "./local_time.js";
import { mayTake, ontologyOf } from "./ontology.js";
import { canOf, introOf } from "./intro.js";
import { dueOn, mapOf, namedLists } from "./own.js";
import { pagesView } from "./pages_page.js";
import { workToday } from "./work.js";
import { rulesView } from "./rule_book.js";
import { lastDay } from "./last_day.js";
import { reachSaid } from "./waiting.js";

const SHOWN = 3, WAITING = 5;
export const STAFF_MENU = [{ key: "wiring", name: "Settings", says: "Your sign-in" }];
const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const day = (iso) => `${MONTH[+iso.slice(5, 7) - 1]} ${+iso.slice(8, 10)}`;
const page = (kind, x) => businessHref({ thing: kind, key: x._key });
/** The first few, with how many there are and the page that holds them all. */
const some = (kind, xs, row) => (xs.length ? { total: xs.length, all: businessHref({ thing: kind }), rows: xs.slice(0, WAITING).map((x) => ({ name: x._title, href: page(kind, x), ...row(x) })) } : null);

export function staffView(who, inputs, now) {
  const timeZone = inputs?.setup?.time_zone ?? inputs?.setup?.timezone ?? "America/Chicago", today = localNow(now, timeZone).date;
  // the page the owner gave them, first once their introduction is done (lib/pages.js); with none given, nothing is said of pages
  const pages = pagesView(inputs, { seat: who.seat, me: { id: who.owner.id ?? null, name: who.owner.name }, href: businessHref }, { built: false });
  const day1 = inputs?.rows?.length || inputs?.bills?.length ? todayOf(inputs, who, today) : null;
  const buying = day1 && buyingFor(inputs, who.seat);
  return { state: "quiet", business: who.owner.business, person: who.owner.name, greeting: greeting({ name: who.owner.name, now, timeZone }), line: "",
    rooms: [{ key: "home", name: "Today" }, { key: "business", name: "Your business" }], menu: STAFF_MENU,
    seat: { role: who.seat.role, map: true }, today: day1,
    ...(day1 && reachSaid(inputs) ? { waiting: { reach: reachSaid(inputs) } } : {}),
    // the week's orders, for a manager who may make them (lib/buying.js)
    ...(buying ? { buying } : {}),
    // their own introduction, with the jobs their role may do
    intro: day1 ? introOf({ setup: inputs.setup, id: who.userId, can: canOf(who.seat), lists: day1.lists.due }) : null,
    ...(inputs?.setup?.apps?.length ? { software: softwareList(inputs, { seat: who.seat, today }) } : {}),
    ...(pages.today ? { pages } : {}) };
}

/** What each role is asked about most, on top of what waits for their answer: who to chase, call or look out for. */
const WATCHES = { sales: ["quiet"], office: ["owed", "arriving"], warehouse: ["arriving"], manager: ["quiet", "owed", "arriving"] };

function todayOf(inputs, { seat, owner }, today) {
  const asOf = lastDay(inputs.rows, inputs.today) || null, whole = mapOf(inputs, asOf ?? undefined), ont = mapFor(whole, seat);
  const due = [], later = [];
  // each one on Today is here every day; its weekday only brings it to the top. One the owner opens when they want it is named under them
  for (const kept of namedLists(inputs.own)) {
    const list = asOf && listFor(kept, inputs, asOf, { ont, seat, max: SHOWN });
    if (!list) continue;
    const at = { name: list.name, href: businessHref({ tool: list.name }) };
    if (list.every === 0) { later.push(at); continue; }
    const r = list.result;
    due.push({ ...at, first: dueOn(list, today), said: list.said, recalled: list.recalled, needs: r.needs ?? null, ...(aiSaid(kept) ? { ai: true } : {}), ...(r.worked ? { worked: r.worked } : {}), total: r.total ?? 0, rows: (r.rows ?? []).slice(0, SHOWN).map(({ who: name, says, page: at }) => ({ who: name, says, page: at })) });
  }
  due.sort((a, b) => b.first - a.first);
  // a customer who answered (lib/ontology.js heard_from) is not asked again before the day kept with it
  const told = (about) => new Set(ont.things("answer").filter((a) => a.about === about && a.until > today).map((a) => ont.same("customer", a.account)));
  // only what a person in this role can answer waits for them
  const open = (kind, action, by) => (mayTake(seat.role, action) ? ont.things(kind).filter((x) => x.status === "open").sort((a, b) => String(a[by] ?? "9").localeCompare(String(b[by] ?? "9"))) : []);
  const low = ont.things("stock").filter((x) => x.running_low === true).sort((a, b) => (a.days_left ?? Infinity) - (b.days_left ?? Infinity));
  const watches = WATCHES[seat.role] ?? [], flow = watches.some((w) => w !== "quiet") ? flowOf(whole, {}, { sees: seesOn(ont) }) : [];
  // work past its usual (lib/flow.js), the customer or supplier who has waited longest first where dollars are hidden
  const late = (key, step) => {
    const s = watches.includes(key) ? flow.find((x) => x.step === step) : null, said = key === "owed" ? told("paying") : new Set(), stuck = (s?.stuck ?? []).filter((x) => !said.has(x.who));
    return stuck.length ? { total: s.held - s.stuck.reduce((t, x) => t + (said.has(x.who) ? x.count : 0), 0), more: Math.max(0, stuck.length - WAITING), rows: stuck.slice(0, WAITING).map((x) => ({ name: x.name, href: businessHref(x.known ? { thing: x.of, key: x.who } : { thing: x.things[0].kind, key: x.things[0].key }), says: `${x.worth == null ? "" : `$${Math.round(x.worth).toLocaleString("en-US")}. `}${stuckSaid(step, x)[0]}` })) } : null;
  };
  // a customer late on their usual order, the state the owner's customers table shows; it rests on what they spend
  const asked = told("an order"), slow = watches.includes("quiet") && seat.prices && inputs.rows?.length ? treeFrom({ rows: inputs.rows, setup: inputs.setup ?? {}, asOf }).accounts.filter((a) => a.state === "slipping" && !asked.has(ont.same("customer", a.name))).sort((a, b) => b.yearCents - a.yearCents) : [];
  const quiet = slow.length ? { total: slow.length, more: Math.max(0, slow.length - WAITING), rows: slow.slice(0, WAITING).map((a) => ({ name: a.name, href: ont.get("customer", a.name) ? page("customer", ont.get("customer", a.name)) : businessHref({ thing: "customer" }), says: Date.parse(asOf) - Date.parse(a.last) > a.gap * 86400000 ? `last ordered ${day(a.last)}, usually every ${Math.round(a.gap)} days` : "still ordering, and less than before" })) } : null;
  // the rows of the owner's lists that are this person's to finish (lib/work.js)
  const work = workToday(inputs, { me: { id: owner.id ?? null, name: owner.name }, seat, today, ont });
  const rules = rulesView(inputs, { me: { id: owner.id ?? null, name: owner.name }, seat, today, ont });
  return { lists: { due, later }, ...(work ? { work } : {}), ...(rules ? { rules } : {}), quiet, owed: late("owed", "paid"), arriving: late("arriving", "arrived"),
    jobs: some("job", open("job", "finish_job", "due"), (x) => ({ says: x.due ? `due ${day(x.due)}` : "no day given", late: Boolean(x.due && x.due < today) })),
    quotes: some("quote", open("quote", "mark_quote", "date"), (x) => ({ says: x.date ? `given ${day(x.date)}` : "no day given" })),
    stock: some("stock", low, (x) => ({ says: x.days_left == null ? "running low" : `about ${Math.round(x.days_left).toLocaleString("en-US")} days left` })),
    from: asOf ? `From the business's own invoices, to ${day(asOf)}.` : null };
}
