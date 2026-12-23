/**
 * What the owner has turned on, as it is worked on Today (docs/build/HANDS.md): each piece of software with its rows, what
 * can be done on each, and what was. A list is here every day from the moment it is on. Its weekday only decides
 * when it is brought to the top (`first`), never whether it is seen; one shown "only when you open it" stays in Build.
 *
 *   listsOf(inputs, { ont, seat, asOf, today, desk, news, state })
 *     -> [{ name, ai, asked, when, first, needs, held, total, left, columns, worked, rows: [{ key, on, who, sub, kind, href, cells, fresh,
 *           done: { said, undo } | null, gap, work, form, link }] }]
 *        ai: its name is their AI's; worked: how the figures that AI made up are worked out (lib/worked_out.js)
 *        total: how many are on it; left: how many of those nobody has answered yet, the figure beside its name
 *        gap + work: the work Today does itself (lib/gap_work.js), kept by lib/today_press.js as { on: { gap, key } }
 *        form: the work Build does on it (lib/row_work.js), where that is all there is; link: a paper or a page instead
 *
 * state: what Built found of each by name, { held, recalled } (lib/owner_yours.js): one that can't be worked out today says so
 * and has no rows, and one shown from its earlier version is worked from that version, as Build shows it.
 *
 * The rows, their columns and which work a row asks for are Build's own (lib/build_rows.js, lib/row_work.js), so a row is
 * the same on both screens. Pure: no clock, no storage, no network. Server only.
 */
import { knobsOf } from "./knobs.js";
import { tableRows } from "./build_rows.js";
import { asksFor, rowWork, workDone } from "./row_work.js";
import { HELD, dueOn, namedLists, whenSaid, workingOf } from "./own.js";
import { businessHref } from "./owner_business.js";
import { fold } from "./ontology.js";
import { workOf } from "./gap_work.js";
import { awayFor, gapOn } from "./today_press.js";
import { aiSaid } from "./worked_out.js";

/** As many rows as Today carries, and of any one list: with many lists on, fewer of each. The rest are in Build. */
export const ROWS = 40, ALL = 320, FEWEST = 5;
/** Which of Today's own panes does a row's work, by what the row asks for. */
const PANE = { __proto__: null, price: "cost_up", heard: "quiet", statement: "unpaid", order: "not_arrived" };

export function listsOf(inputs, { ont, seat, asOf, today, desk, news = null, state = null }) {
  if (!asOf || !ont) return [];
  const all = namedLists(inputs.own).filter((o) => o.every !== 0), most = Math.max(FEWEST, Math.min(ROWS, Math.floor(ALL / Math.max(1, all.length))));
  return all.map((o) => {
    const known = state?.get(o.name), works = known?.held ? null : known?.recalled ? workingOf(o, inputs, asOf) : o;
    if (!works) return { name: o.name, ai: aiSaid(o), asked: o.asked, when: whenSaid(o.every), first: false, needs: null, held: known?.held ?? HELD, total: 0, left: 0, columns: [], rows: [] };
    const own = { ...works, name: o.name, every: o.every }, got = tableRows(own, { inputs, asOf, ont, knobs: knobsOf(own, { inputs }) }), on = got.rows.filter((r) => r.in), isNew = news?.(o, got) ?? null;
    const rows = on.slice(0, most).map((r) => {
      const thing = r.on?.key && ont.kinds[r.on.kind] ? r.on : null, asks = thing ? asksFor(own, thing) : null, at = Object.fromEntries(got.columns.map((c, i) => [c.by, r.cells[i]]));
      const item = asks === "quote" && own.inputs?.item ? fold(own.inputs.item) : null, takes = item ? "dropped" : PANE[asks];
      const g = thing && takes ? gapOn(ont, takes, thing, { ...at, item }) : null, away = g ? awayFor(inputs.setup, ont, g, today) : null, kept = thing ? workDone(inputs.setup, o.name, thing) : null;
      const work = g ? workOf(g, desk) : null, w = !work && thing ? rowWork(own, thing, { ont, seat, href: businessHref, at }) : null;
      return { key: `${r.on?.kind ?? ""}|${r.on?.key ?? r.who}`, on: thing, who: r.who, sub: r.sub, kind: r.kind, href: thing ? businessHref({ thing: thing.kind, key: thing.key }) : null, cells: r.cells, ...(isNew?.(r.who) ? { fresh: true } : {}),
        done: away ? { said: away.said, until: away.until, undo: { press: { gap: away.id, do: "undo" } } } : kept ? { said: kept.said, undo: { build: { do: "unrow", id: kept.id } } } : null,
        ...(work ? { gap: { kind: g.kind, key: thing.key, ...(item ? { item } : {}) }, work } : w?.fields ? { form: w } : w?.href ? { link: { label: w.label, href: w.href } } : {}) };
    });
    const done = rows.filter((r) => r.done).length;
    return { name: o.name, ai: aiSaid(o), ...(got.worked ? { worked: got.worked } : {}), asked: o.asked, when: whenSaid(o.every), first: dueOn(o, today), needs: got.needs ?? null, held: got.held ?? null, total: got.total, left: Math.max(0, got.total - done), columns: got.columns, rows: [...rows.filter((r) => !r.done), ...rows.filter((r) => r.done)] };
  }).sort((a, b) => b.first - a.first);
}
