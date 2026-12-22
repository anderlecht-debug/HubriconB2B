/**
 * Today for someone the owner added whose role hides costs or prices (docs/build/ACCESS.md): the owner's lists that are
 * theirs to open, and what on the map waits for someone in their role. Everything is worked out on the map as they see
 * it, so nothing hidden is in the view, let alone on the page. lib/staff_page.js draws it.
 *
 *   staffView(who, inputs, now)   the app for that seat: its rooms, greeting, the page given to them, and today: { work, lists, jobs, quotes, stock,
 *                              from }, or today null before the business has a file in
 *
 * Pure: the clock comes in, no storage, no network.
 */
import { listFor } from "./access_lists.js";
import { greeting } from "./owner.js";
import { businessHref, mapFor } from "./owner_business.js";
import { localNow } from "./local_time.js";
import { mayTake, ontologyOf } from "./ontology.js";
import { canOf, introOf } from "./intro.js";
import { dueOn, mapOf, namedLists, whenSaid } from "./own.js";
import { pagesView } from "./pages_page.js";
import { workToday } from "./work.js";
import { rulesView } from "./rule_book.js";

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
  return { state: "quiet", business: who.owner.business, person: who.owner.name, greeting: greeting({ name: who.owner.name, now, timeZone }), line: "",
    rooms: [{ key: "home", name: "Today" }, { key: "business", name: "Your business" }], menu: STAFF_MENU,
    seat: { role: who.seat.role, map: true }, today: day1,
    // their own introduction, with the jobs their role may do
    intro: day1 ? introOf({ setup: inputs.setup, id: who.userId, can: canOf(who.seat), lists: day1.lists.due }) : null,
    ...(pages.today ? { pages } : {}) };
}

function todayOf(inputs, { seat, owner }, today) {
  const asOf = (inputs.rows ?? []).reduce((m, r) => (r.when > m ? r.when : m), "") || null, ont = mapFor(mapOf(inputs, asOf ?? undefined), seat);
  const due = [], later = [];
  for (const kept of namedLists(inputs.own)) {
    const list = asOf && listFor(kept, inputs, asOf, { ont, seat, max: SHOWN });
    if (!list) continue;
    const at = { name: list.name, href: businessHref({ tool: list.name }) };
    if (!dueOn(list, today)) { later.push({ ...at, when: whenSaid(list.every) }); continue; }
    const r = list.result;
    due.push({ ...at, said: list.said, recalled: list.recalled, needs: r.needs ?? null, total: r.total ?? 0, rows: (r.rows ?? []).slice(0, SHOWN).map(({ who: name, says, page: at }) => ({ who: name, says, page: at })) });
  }
  // only what a person in this role can answer waits for them
  const open = (kind, action, by) => (mayTake(seat.role, action) ? ont.things(kind).filter((x) => x.status === "open").sort((a, b) => String(a[by] ?? "9").localeCompare(String(b[by] ?? "9"))) : []);
  const low = ont.things("stock").filter((x) => x.running_low === true).sort((a, b) => (a.days_left ?? Infinity) - (b.days_left ?? Infinity));
  // the rows of the owner's lists that are this person's to finish (lib/work.js)
  const work = workToday(inputs, { me: { id: owner.id ?? null, name: owner.name }, seat, today, ont });
  const rules = rulesView(inputs, { me: { id: owner.id ?? null, name: owner.name }, seat, today, ont });
  return { lists: { due, later }, ...(work ? { work } : {}), ...(rules ? { rules } : {}),
    jobs: some("job", open("job", "finish_job", "due"), (x) => ({ says: x.due ? `due ${day(x.due)}` : "no day given", late: Boolean(x.due && x.due < today) })),
    quotes: some("quote", open("quote", "mark_quote", "date"), (x) => ({ says: x.date ? `given ${day(x.date)}` : "no day given" })),
    stock: some("stock", low, (x) => ({ says: x.days_left == null ? "running low" : `about ${Math.round(x.days_left).toLocaleString("en-US")} days left` })),
    from: asOf ? `From the business's own invoices, to ${day(asOf)}.` : null };
}
