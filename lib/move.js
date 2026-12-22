/**
 * Moving work by hand (docs/build/ONTOLOGY.md, "A board and a calendar"): what a card dropped in another column, or on
 * another day, does to the thing it stands for. A move is never a write of its own. It is one of the ontology's actions
 * (lib/ontology.js ACTIONS): the job done or put back, the quote won, lost or put back, or the edit of a property that
 * is kept in Hubris. So the same roles, guards and log hold as on the thing's own page.
 *
 *   moverOf(ont, kind, property)            { can, clear } (clear: it may also be left with no value) or { can: false, why }: may what is shown by this property be moved,
 *                                           and in plain words why not. ont: a business's map, or its shape alone
 *                                           (lib/ontology.js mapShape); its seat, where it has one, is who is asking
 *   columnsOf(ont, kind, property)          the values a board's columns stand for, in the order they were set up, or null
 *                                           where the property is not one of a list
 *   movesTo(ont, kind, property, from, all) of these columns, the ones a card in `from` may go to
 *   moveOf(ont, kind, property, to, { day, order })   the action a move is: { name, args }, or { say }
 *   closedBy(kind, property, value)         the property that holds the day a thing got to this column (a job's done)
 *   openOnly(kind, property, where)         the condition that leaves out what is finished, or null: none for a kind with
 *                                           no stages, for the day things were finished, or where the tool asks for a stage
 *   dueOf(kind)                             the property that holds the day it is wanted by, for a kind that can be late
 *   lateOn(kind, x, today)                  is it still open with that day gone
 *
 * What a file says is never moved: the file would say it again tomorrow. Pure: no clock, no storage, no network.
 */
import { ACTIONS, fold, mayTake, whoSaid } from "./ontology.js";

/** A shared kind whose stage only its own actions change: each value, the action that gets it there, and the day that action asks for. */
const STEPS = {
  job: { status: { open: { action: "reopen_job" }, done: { action: "finish_job", day: "done" } } },
  quote: { status: { open: { action: "reopen_quote" }, won: { action: "mark_quote", args: { status: "won" }, day: "decided" }, lost: { action: "mark_quote", args: { status: "lost" }, day: "decided" } } },
};
const stepsOf = (kind, property) => (Object.hasOwn(STEPS, kind) && Object.hasOwn(STEPS[kind], property) ? STEPS[kind][property] : null);
const roleOf = (ont) => ont.seat?.role ?? "owner";
const orList = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} or ${xs.at(-1)}` : xs[0]);

export const closedBy = (kind, property, value) => stepsOf(kind, property)?.[value]?.day ?? null;
export function openOnly(kind, property, where = []) {
  if (!Object.hasOwn(STEPS, kind)) return null;
  const [stage, steps] = Object.entries(STEPS[kind])[0];
  return where.some((w) => w.property === stage) || Object.values(steps).some((s) => s.day === property) ? null : { property: stage, op: "=", value: "open" };
}
const DUE = { job: { day: "due", open: (x) => x.status === "open" } };
export const dueOf = (kind) => (Object.hasOwn(DUE, kind) ? DUE[kind].day : null);
export const lateOn = (kind, x, today) => { const due = dueOf(kind); return Boolean(due && today && DUE[kind].open(x) && x[due] && x[due] < today); };

export function columnsOf(ont, kind, property) {
  const def = ont.kinds[kind];
  if (def.choices?.[property]) return def.choices[property].filter((v, i, all) => all.findIndex((w) => fold(w) === fold(v)) === i);
  return ont.propertiesOf(kind)[property]?.type === "yes/no" ? ["Yes", "No"] : null;
}

export function moverOf(ont, kind, property) {
  const steps = stepsOf(kind, property), def = ont.kinds[kind], role = roleOf(ont);
  if (steps) {
    const names = [...new Set(Object.values(steps).map((s) => s.action))];
    return names.some((a) => mayTake(role, a)) ? { can: true } : { can: false, why: `Only ${whoSaid(names[0])} can move these.` };
  }
  if (ont.editable(kind).includes(property)) return mayTake(role, "edit") ? { can: true, ...(def.own && !def.required.includes(property) ? { clear: true } : {}) } : { can: false, why: `Only ${whoSaid("edit")} can move these.` };
  if (def.own) return { can: false, why: `This is what names each ${def.name.toLowerCase()}, so it stays as it is.` };
  return { can: false, why: def.entered ? "This was kept when each one was logged, so it stays as it is." : "This comes from your files, so nothing here is moved by hand. It changes when a newer file says so." };
}

export function movesTo(ont, kind, property, from, all) {
  if (!moverOf(ont, kind, property).can) return [];
  const steps = stepsOf(kind, property), others = all.filter((v) => v != null && v !== from);
  return steps ? others.filter((v) => steps[v] && mayTake(roleOf(ont), steps[v].action) && !ACTIONS[steps[v].action].guard?.({ [property]: from })) : others;
}

export function moveOf(ont, kind, property, to, { day = null, order = null } = {}) {
  const steps = stepsOf(kind, property);
  if (steps) {
    const s = Object.hasOwn(steps, to) ? steps[to] : null;
    if (!s) return { say: `${property} is ${orList(Object.keys(steps))}.` };
    return { name: s.action, args: { ...s.args, ...(s.day ? { [s.day]: day, ...(order ? { order } : {}) } : {}) } };
  }
  if (!ont.editable(kind).includes(property)) return { say: moverOf(ont, kind, property).why };
  return { name: "edit", args: { property, value: to } };
}
