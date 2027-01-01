/**
 * What an analysis of their files finds (lib/map_gaps.js), for the tests of the code that is kept and that no screen reads since 2026-12-31 (docs/build/GAPS.md).
 *   oldGaps(inputs, { day, me, person, business })   { gaps, rest, away }: each as lib/today_panes.js pane takes it, those put away under away
 * Nothing in lib/ may import this.
 */
import { lastDay } from "../../lib/last_day.js";
import { gapsOf } from "../../lib/map_gaps.js";
import { ontologyOf } from "../../lib/ontology.js";
import { withMarks } from "../../lib/order_marks.js";
import { awayOf } from "../../lib/today_press.js";
import { workOf } from "../../lib/gap_work.js";

const row = (g) => ({ ...g, pane: g.pane ?? g.kind, thing: { kind: g.on.thing, key: g.on.key }, name: g.on.title, href: g.on.href, done: g.said && g.state ? { said: g.said, did: g.did, until: g.until, state: g.state, mine: g.mine } : null });
export function oldGaps(given, { day, me = null, person = "Marcus", business = "Ashgrove" } = {}) {
  const inputs = withMarks({ ...given, today: day }), ont = ontologyOf(inputs), work = (g) => workOf(g, { inputs, ont, person, business, me });
  const got = gapsOf({ inputs, ont, asOf: lastDay(inputs.rows, day), kept: inputs.own ?? [], right: inputs.setup?.right, today: day, me, work });
  return { gaps: got.map(row), rest: (got.rest ?? []).map(row), away: awayOf(inputs, ont, day, work, me).map(row) };
}
