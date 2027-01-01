/**
 * Which column is the number, asked with what stands in each (lib/headings.js numberAsked): the owner looks at their own values before
 * one is chosen, and reads what choosing it does. One is chosen for them only where it alone holds; where none holds, none is; where
 * several might be, they choose. Used where a file is sent and where one waits (assets/owner-app.js). Pure.
 *   numberChoice(pick) -> the choice, a set of radio buttons named as the answer is sent
 */
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const CALLED = { invoice: "invoice", bill: "bill", po: "order" };
export function numberChoice(pick) {
  const [key, chosen] = Object.entries(pick.also ?? {})[0] ?? [], open = !chosen && (pick.holds?.length ?? 0) > 1;
  const one = (value, name, seen) => `<label><input type="radio" name="${esc(key)}" value="${esc(value)}" required${!open && value === (chosen ?? "") ? " checked" : ""}><span><b>${esc(name)}</b>${seen ? ` ${esc(seen)}` : ""}</span></label>`;
  return `<fieldset class="ow-nums"><legend>Which column is the ${CALLED[key] ?? "invoice"} number?</legend>${[...new Set(pick.headings)].map((h) => one(h, h, (pick.examples?.[h] ?? []).slice(0, 3).join(", "))).join("")}${one("", "None of them", "")}${pick.does ? `<p class="ow-help">${esc(pick.does)}</p>` : ""}</fieldset><input type="hidden" name="numbers" value="yes">`;
}
