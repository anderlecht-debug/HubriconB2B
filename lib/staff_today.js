/**
 * Today for someone the owner added whose role hides costs or prices (docs/build/ACCESS.md): the owner's own Today, the same
 * list and the same working pane (lib/today_screen.js, lib/today_panes.js), cut to what is theirs. Everything is worked out on
 * the map as they see it, so nothing hidden is in the view, let alone on the page.
 *
 *   staffView(who, inputs, now)   the app for that seat: its rooms, greeting, the page given to them, and Today:
 *        gaps       what is open for their role: { id, kind, title, on, worth, stake, says, work, only: true }. Who to call or chase
 *                   and which order to ask after come with their work done; a job, a quote or an item running low opens its page
 *        away       what is waiting on somebody or handled, of the kinds they work. mine: they pressed it, so they may take it back
 *        lists      the owner's lists that are theirs to open, their rows worked by the same panes. later: those the owner opens when they want
 *        work, rules, buying, software, pages, intro   as each file gives them for this seat
 *        opens      the folder they land on where the owner gave them a page, or work
 *        state      quiet, with line and nothing else before the business has a file in
 *
 * Pure: the clock comes in, no storage, no network. Server only.
 */
import { softwareList } from "./software.js";
import { blind, listFor } from "./access_lists.js";
import { worksOn } from "./access.js";
import { tableRows } from "./build_rows.js";
import { staleOf, dayShort } from "./day_said.js";
import { workOf } from "./gap_work.js";
import { aiSaid } from "./worked_out.js";
import { greeting } from "./owner.js";
import { businessHref, mapFor } from "./owner_business.js";
import { buyingFor } from "./owner_paperwork.js";
import { localNow } from "./local_time.js";
import { mayTake } from "./ontology.js";
import { canOf, introOf } from "./intro.js";
import { dueOn, mapOf, namedLists } from "./own.js";
import { pagesView } from "./pages_page.js";
import { workToday } from "./work.js";
import { rulesView } from "./rule_book.js";
import { lastDay } from "./last_day.js";
import { STAFF_QUIET } from "./hubris_state.js";
import { gapsFor } from "./map_gaps.js";
import { ROWS, gapFor } from "./today_lists.js";
import { awayFor, awayForSeat } from "./today_press.js";
import { staffNeed } from "./staff_page.js";
import { reachSaid } from "./waiting.js";

/** As many rows as the screen carries: the rest come up as these are handled. */
const MOST = 60;
export const STAFF_MENU = [{ key: "wiring", name: "Settings", says: "Your sign-in" }];

export function staffView(who, all, now) {
  // what they may not see is not in what their screens are worked out from
  const inputs = blind(all, who.seat);
  const timeZone = inputs?.setup?.time_zone ?? inputs?.setup?.timezone ?? "America/Chicago", today = localNow(now, timeZone).date;
  const pages = pagesView(inputs, { seat: who.seat, me: { id: who.owner.id ?? null, name: who.owner.name }, href: businessHref }, { built: false });
  const base = { state: "quiet", business: who.owner.business, person: who.owner.name, greeting: greeting({ name: who.owner.name, now, timeZone }),
    rooms: [{ key: "home", name: "Today" }, { key: "business", name: "Your business" }], menu: STAFF_MENU, seat: { role: who.seat.role, map: true }, calendar: today, ...(pages.today ? { pages } : {}) };
  if (!inputs?.rows?.length && !inputs?.bills?.length) return { ...base, line: "Nothing is in yet. Your day shows here once the owner sends the first invoice export." };
  // the week's orders, for a manager who may make them (lib/buying.js)
  const buying = buyingFor(inputs, who.seat), day = todayOf(inputs, who, today, buying);
  return { ...base, line: STAFF_QUIET, ...day, ...(buying ? { buying } : {}), ...(reachSaid(inputs) ? { waiting: { reach: reachSaid(inputs) } } : {}),
    // their own introduction, with the jobs their role may do
    intro: introOf({ setup: inputs.setup, id: who.userId, can: canOf(who.seat), lists: day.lists }),
    ...(inputs.setup?.apps?.length ? { software: softwareList(inputs, { seat: who.seat, today }) } : {}),
    ...(pages.today ? { opens: "card:pages" } : day.work?.mine?.total ? { opens: "card:work" } : {}) };
}

/** What each role is asked about first: who to call, who to chase, what to look out for. It is only ever what they may work (lib/access.js worksOn). */
const WATCHES = { sales: ["quiet"], office: ["unpaid", "not_arrived"], warehouse: ["not_arrived"], manager: ["unpaid", "quiet", "not_arrived"] };
const col = (by, label, type, unit = null) => ({ by, label, type, unit });

function todayOf(inputs, { seat, owner }, today, buying) {
  const asOf = lastDay(inputs.rows, inputs.today) || null, whole = mapOf(inputs, asOf ?? undefined), ont = mapFor(whole, seat), me = { id: owner.id ?? null, name: owner.name };
  const may = worksOn(seat), desk = { inputs, ont, person: owner.name ?? null, business: owner.business }, work = (g) => workOf(g, desk);
  // their gaps, as the owner's own Today finds them but on their map alone. The heaviest first where they see dollars, the oldest where they don't
  const kinds = (WATCHES[seat.role] ?? []).filter((k) => may.includes(k)), found = kinds.length ? gapsFor({ inputs, ont, today, kinds }) : [];
  const gaps = found.map(({ kind, id, on, title, icon, worth, stake, says, pic, doubts }) => ({ ...(doubts ? { doubts } : {}), kind, id, on, title, icon, worth: worth || null, stake: worth ? stake : "", says, pic, act: "", only: true, work: work(found.find((g) => g.id === id)) }))
    .sort((a, b) => (b.worth ?? 0) - (a.worth ?? 0) || String(a.work?.ordered ?? "").localeCompare(String(b.work?.ordered ?? "")));
  /** What waits for their answer on a page of its own: its figures, and the way there. */
  const on = (kind, xs, columns, open, more = () => ({})) => xs.map((x) => { const href = businessHref({ thing: kind, key: x._key }); return { id: `${kind}|${x._key}`, kind, pane: "list", on: { thing: kind, key: x._key, title: x._title, href }, title: x._title, icon: kind, worth: null, stake: "", act: "", only: true, columns, cells: columns.map((c) => x[c.by] ?? null), link: { label: open, href }, ...more(x) }; });
  const open = (kind, action, by) => (mayTake(seat.role, action) ? ont.things(kind).filter((x) => x.status === "open").sort((a, b) => String(a[by] ?? "9").localeCompare(String(b[by] ?? "9"))) : []);
  const jobs = on("job", open("job", "finish_job", "due"), [col("account", "For", "words"), col("due", "Due", "date")], "Open the job", (x) => ({ sub: x.due ? `Due ${dayShort(x.due, today)}` : "No day given", ...(x.due && x.due < today ? { late: true } : {}) }));
  const quotes = on("quote", open("quote", "mark_quote", "date"), [col("account", "For", "words"), col("date", "Given", "date"), ...(seat.prices ? [col("total_usd", "Total", "number", "$")] : [])], "Open the quote", (x) => ({ sub: x.date ? `Given ${dayShort(x.date, today)}` : "No day given" }));
  // where this week's orders are shown they already hold what is low, counted for a week ahead: never both numbers
  const low = buying?.state === "orders" ? [] : ont.things("stock").filter((x) => x.running_low === true).sort((a, b) => (a.days_left ?? Infinity) - (b.days_left ?? Infinity));
  const stock = on("stock", low, [col("on_hand", "On hand", "number"), col("days_left", "Days left", "number", "days")], "Open it", (x) => ({ sub: x.days_left == null ? "Running low" : `About ${Math.round(Math.max(0, x.days_left)).toLocaleString("en-US")} days left` }));
  const all = [...jobs.filter((j) => j.late), ...gaps, ...quotes, ...stock, ...jobs.filter((j) => !j.late)], away = awayForSeat(inputs, ont, today, { work, seat, me });
  // the rows of the owner's lists that are this person's to finish (lib/work.js), and what the owner's rules told them
  const mine = workToday(inputs, { me, seat, today, ont }), rules = rulesView(inputs, { me, seat, today, ont }), stale = inputs.rows?.length ? staleOf(ont, today) : null, { lists, later } = theirLists(inputs, { ont, seat, asOf, today, me, may, work });
  return { gaps: all.slice(0, MOST), ...(all.length > MOST ? { moreGaps: all.length - MOST } : {}), ...(away.length ? { away } : {}), lists, ...(later.length ? { later } : {}),
    ...(mine ? { work: mine } : {}), ...(rules ? { rules } : {}), ...(stale ? { stale } : {}), ...(asOf ? { from: `From the business's own invoices, to ${dayShort(asOf, today)}.` } : {}) };
}

/** The owner's lists this person may open. Each is here every day; its weekday only brings it to the top. One the owner opens when they want it is only named. */
function theirLists(inputs, { ont, seat, asOf, today, me, may, work }) {
  const lists = [], later = [];
  for (const kept of asOf ? namedLists(inputs.own) : []) {
    const list = listFor(kept, inputs, asOf, { ont, seat, max: ROWS, files: true });
    if (!list) continue;
    const at = { name: list.name, href: businessHref({ tool: list.name }) }, r = list.result;
    if (list.every === 0) { later.push(at); continue; }
    // a table keeps its columns, read on their map. Anything else is its name and what it says of itself, as it was cut for them
    const table = !r.needs && list.tool?.blocks.some((b) => b.block === "table") ? tableRows({ name: list.name, tool: list.tool, every: list.every }, { inputs, asOf, ont, knobs: [] }) : null;
    const from = (x) => { const p = x.page ? new URLSearchParams(x.page.split("?")[1]) : null; return x.on ?? (p?.get("key") ? { kind: p.get("thing"), key: p.get("key") } : null); };
    const { columns, rows: got } = table && !table.held ? table : { columns: [col("says", "What it says", "words")], rows: (r.rows ?? []).map((x) => ({ on: from(x), who: x.who, sub: "", kind: from(x)?.kind ?? "list", cells: [x.says] })) };
    const rows = got.slice(0, ROWS).map((x) => {
      const thing = x.on?.key && ont.kinds[x.on.kind] && ont.get(x.on.kind, x.on.key) ? x.on : null, href = thing ? businessHref({ thing: thing.kind, key: thing.key }) : null;
      const g = thing ? gapFor(kept, thing, columns, Object.fromEntries(columns.map((c, i) => [c.by, x.cells[i]])), ont, may) : null, w = g ? work(g) : null, away = g ? awayFor(inputs.setup, ont, g, today) : null;
      return { key: `${x.on?.kind ?? ""}|${x.on?.key ?? x.who}`, on: thing, who: x.who, sub: x.sub, kind: x.kind, href, cells: x.cells, ...(g?.doubts ? { doubts: g.doubts } : {}),
        done: away ? { said: away.said, until: away.until, mine: away.by != null && away.by === me.id, undo: { press: { gap: away.id, do: "undo" } } } : null,
        ...(w ? { gap: { kind: g.kind, key: thing.key, ...(g.kind === "dropped" ? { item: g.part } : {}) }, worth: g.worth || null, stake: g.stake, work: w } : href ? { link: { label: "Open it", href } } : {}) };
    }), done = rows.filter((x) => x.done).length;
    lists.push({ ...at, only: true, first: dueOn(list, today), said: list.said, recalled: list.recalled, ...(aiSaid(kept) ? { ai: true } : {}), ...(r.worked ? { worked: r.worked } : {}), why: r.needs ? staffNeed(r.needs) : null, total: r.total ?? 0, left: Math.max(0, (r.total ?? 0) - done), columns, rows: [...rows.filter((x) => !x.done), ...rows.filter((x) => x.done)] });
  }
  return { lists: lists.sort((a, b) => b.first - a.first), later };
}
