/**
 * The boards and calendars every business has without asking (docs/build/ONTOLOGY.md, "A board and a calendar"): from a
 * kind's page, its things by any property that is one of a list or yes/no, and on a calendar by any day. It is so for
 * each kind of the business's own (its machines by state, its permits by the day they run out), and for the jobs and
 * quotes logged in Hubris. Each is a tool like any other (lib/tool.js), checked and cut by the same rules, so one the
 * owner keeps is a list in Built and on Today.
 *
 *   viewParams(sp)                       { view, by, at, span } of an address
 *   viewsOf(ont, kind)                   the views of a kind this person may open: [{ view, by, name }]
 *   viewTool(ont, kind, { view, by }, seat, inputs)   one of them as a tool, as this person may see it, or null
 *   viewProposals(inputs)                every one as a list ready to keep (lib/own_propose.js keepProposal), by its key
 *   viewKey(kind, { view, by })          that key
 *
 * Pure: no clock, no storage, no network.
 */
import { cutTool } from "./access_lists.js";
import { mapShape } from "./ontology.js";
import { readOwn } from "./own.js";
import { SPANS, checkTool, propSaid } from "./tool.js";

/** What is logged in Hubris and is not a kind of the business's own; its name says who it is for already. A finished job is on its board, not on the calendar of what is due. */
const LOGGED = {
  job: [{ view: "board", by: "status", show: ["due", "qty", "price_usd"], sort: [{ by: "due" }] }, { view: "calendar", by: "due", called: "due date", show: ["qty"], where: [{ property: "status", op: "=", value: "open" }] }],
  quote: [{ view: "board", by: "status", show: ["date", "total_usd"], sort: [{ by: "date", dir: "desc" }], measure: { op: "sum", property: "total_usd" } }],
};
/** What a view is by, in words. */
const bySaid = (v) => v.called ?? propSaid(v.by);
/** Properties on a card: enough to know the thing by, short of what fills a phone. */
const ON_CARD = 3;

export function viewParams(sp) {
  const view = sp.get("view"), by = sp.get("by") ?? "", turned = turnParams(sp);
  return ["board", "calendar"].includes(view) && /^[a-z][a-z0-9_]{0,39}$/.test(by) ? { view, by, ...turned } : turned;
}
/** Where a calendar is turned to. */
export function turnParams(sp) {
  const at = sp.get("at") ?? "", span = sp.get("span");
  return { ...(/^(?:19|20|21)\d{2}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])$/.test(at) ? { at } : {}), ...(SPANS.includes(span) ? { span } : {}) };
}

/** Each view of a kind, whoever asks: shape is the business's map, its things or its shape alone. */
function every(shape, kind) {
  const def = shape.kinds[kind];
  if (!def.own) return Object.hasOwn(LOGGED, kind) ? LOGGED[kind] : [];
  const fields = Object.entries(def.fields).filter(([p]) => p !== def.keyProp), listed = ([p, f]) => Boolean(def.choices?.[p]) || f.type === "yes/no";
  const card = (by) => fields.map(([p]) => p).filter((p) => p !== by).slice(0, ON_CARD);
  return [...fields.filter(listed).map(([by]) => ({ view: "board", by, show: card(by) })), ...fields.filter(([, f]) => f.type === "date").map(([by]) => ({ view: "calendar", by, show: card(by) }))];
}
const named = (v) => ({ view: v.view, by: v.by, name: `${v.view === "board" ? "Board" : "Calendar"} by ${bySaid(v)}` });
export const viewsOf = (ont, kind) => every(ont, kind).filter((v) => !ont.hides?.(kind) && !ont.hides?.(kind, v.by)).map(named);

function toolFor(shape, kind, { view, by }) {
  const v = every(shape, kind).find((x) => x.view === view && x.by === by);
  if (!v) return null;
  const { plural } = shape.kinds[kind];
  const block = view === "board" ? { id: "board", block: "board", by, show: v.show, ...(v.sort ? { sort: v.sort } : {}), ...(v.measure ? { measure: v.measure } : {}) } : { id: "calendar", block: "calendar", date: by, show: v.show };
  return checkTool({ name: `${plural} by ${bySaid(v)}`.slice(0, 60), of: kind, where: v.where ?? [], blocks: [block] }, shape).tool ?? null;
}
export function viewTool(ont, kind, asked, seat, inputs = null) {
  const tool = toolFor(ont, kind, asked);
  return tool && cutTool(tool, ont, seat, inputs, { own: false });
}

export const viewKey = (kind, { view, by }) => `view:${view}:${kind}:${by}`;
export function viewProposals(inputs) {
  const map = mapShape(inputs.setup);
  return Object.keys(map.kinds).flatMap((kind) => every(map, kind).map((v) => {
    const tool = toolFor(map, kind, v), many = map.kinds[kind].plural.toLowerCase();
    const r = tool && readOwn({ name: tool.name, asked: `Show me my ${many} by ${bySaid(v)}${v.view === "calendar" ? " on a calendar" : ""}.`, tool, every: "day" }, { rows: inputs.rows ?? [], map });
    return r?.own ? { key: viewKey(kind, v), name: r.own.name, own: r.own, when: "every morning" } : null;
  })).filter(Boolean);
}
