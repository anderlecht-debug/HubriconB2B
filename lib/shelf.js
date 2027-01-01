/**
 * The groups an owner puts their tools in (docs/build/SHAPE.md; lib/shelf_page.js draws them). A tool is in one group or
 * none; the group is a few words on the kept list itself (own.group), so it goes where the tool goes: through a change,
 * a new name and an earlier version put back (lib/argo.js).
 *
 *   groupAnswer(inputs, asked, { seat })  { name, group } put in a group, or out of it with no words: { list, log, name,
 *                                         said } to save, or { say }
 *
 * Pure: no clock, no storage, no network.
 */
import { NOT_YOURS } from "./access.js";
import { groupOf, namedLists } from "./own.js";
import { groupsOf, same } from "./shelf_page.js";

export function groupAnswer(inputs, asked, { seat = { full: true } } = {}) {
  if (!seat.full) return { say: NOT_YOURS };
  const all = Array.isArray(inputs?.own) ? inputs.own : [], o = namedLists(all).find((x) => same(x.name, typeof asked?.name === "string" ? asked.name : ""));
  if (!o) return { say: "That one isn't in Hubris any more." };
  const typed = groupOf({ group: asked.group }), group = typed && (groupsOf(namedLists(all)).find((g) => same(g, typed)) ?? typed), was = groupOf(o);
  if (group === was) return { say: group ? `${o.name} is in ${group} already.` : `${o.name} is in no group.` };
  const { group: _g, ...rest } = o;
  return { list: all.map((x) => (x === o ? { ...rest, ...(group ? { group } : {}) } : x)), name: o.name, log: { what: "own_shaped", detail: { grouped: o.name, group } }, said: group ? `${o.name} is in ${group}.` : `${o.name} is out of ${was}.` };
}
