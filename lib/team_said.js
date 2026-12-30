/**
 * What somebody on the team answered about a gap (lib/today_press.js), as the owner reads it: on the row, by name and day. It is handled on the team's own
 * Today, and never takes the gap out of the owner's Today or What's missing: only the owner's own answer does (docs/build/ACCESS.md).
 *
 *   byTeam(h, me)                      whether a kept answer (setup.handled) is somebody's other than the owner and whoever is looking
 *   teamOn(g, { answers, id, same })   { said, line, at, until } of the newest answer about this gap, or about the same call to the same customer, or null.
 *                                      answers: those of the team that still hold; id(h): the gap one is about; same(h): the customer it is about
 * Pure, browser-safe.
 */
import { ROLES } from "./access.js";
import { dayShort } from "./day_said.js";

/** The owner, as lib/work.js OWNER_ID has them. */
const OWNER_ID = "owner";
const CALLS = new Set(["quiet", "unpaid", "dropped", "talk"]);
export const byTeam = (h, me = null) => h?.by?.id != null && h.by.id !== OWNER_ID && h.by.id !== me;
export function teamOn(g, { answers, id, same, today }) {
  const h = answers.findLast((x) => id(x) === g.id) ?? (CALLS.has(g.kind) ? answers.findLast((x) => CALLS.has(x.kind) && x.of === "customer" && same(x) === g.on.key) : null);
  if (!h) return null;
  const role = Object.hasOwn(ROLES, h.by.role ?? "") ? ROLES[h.by.role].name.toLowerCase() : null, who = h.by.name ?? "Somebody on your team";
  return { said: h.said ?? "Handled", line: `${who}${role === "manager" ? ", your manager" : role ? ` in ${role === "office" || role === "warehouse" ? `the ${role}` : role}` : ""}: ${String(h.said ?? "Handled").replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase())}, ${dayShort(h.at, today)}`, at: h.at, until: h.until ?? null };
}
