/**
 * The weekly report (docs/build/OUT.md): the owner picks which of their lists go in it and the morning they want it.
 * It is one page to print and one spreadsheet, a sheet to a list, worked out on the newest files whenever it is opened,
 * and that morning's push says it is ready (lib/owner_mornings.js). Hubris sends it to no one.
 *
 *   reportOf(inputs)                      { lists, day } as it stands: only lists the owner still keeps; null when none is set
 *   reportAnswer(inputs, asked, { at })   what the form sends: { do: "save", lists, day } or { do: "stop" }: { setup, log, said } or { say }
 *   reportView(inputs, today)             what Today and Hubris say of it: { lists, day, name, ready, next }, or { can } before one is set
 *
 * Kept in setup.report; lib/report_page.js draws it. Pure: no clock, no storage, no network.
 */
import { WEEKDAYS, namedLists } from "./own.js";
import { namedIn } from "./worked_out.js";

const same = (a, b) => String(a ?? "").trim().toLowerCase() === String(b ?? "").trim().toLowerCase();
const isoWeekday = (iso) => ((new Date(`${iso}T12:00:00Z`).getUTCDay() + 6) % 7) + 1;
const later = (iso, days) => new Date(Date.parse(`${iso}T12:00:00Z`) + days * 86400000).toISOString().slice(0, 10);

export function reportOf(inputs) {
  const r = inputs?.setup?.report;
  if (!r || !Number.isInteger(r.day) || r.day < 1 || r.day > 7 || !Array.isArray(r.lists)) return null;
  // a list taken out of Hubris leaves the report with it
  const lists = namedLists(inputs.own).filter((o) => r.lists.some((x) => same(x, o.name))).map((o) => o.name);
  return lists.length ? { lists, day: r.day, at: r.at ?? null } : null;
}

export function reportAnswer(inputs, asked, { at }) {
  const { report: had, ...rest } = inputs?.setup ?? {};
  if (asked?.do === "stop") return had ? { setup: rest, log: { what: "report_stopped", detail: { lists: had.lists, day: had.day } }, said: "Stopped. Your lists stay in Hubris." } : { say: "There is no weekly report to stop." };
  if (asked?.do !== "save") return { say: "Not here." };
  const kept = namedLists(inputs?.own).map((o) => o.name), named = Array.isArray(asked.lists) ? asked.lists.slice(0, 50).filter((x) => typeof x === "string") : [];
  const lists = kept.filter((name) => named.some((x) => same(x, name))), day = Number(asked.day);
  if (!lists.length) return { say: kept.length ? "Tick at least one list for it." : "Turn on a list in Hubris first. The report is made of your lists." };
  if (!Number.isInteger(day) || day < 1 || day > 7) return { say: "Pick the day you want it." };
  return { setup: { ...rest, report: { lists, day, at } }, log: { what: "report_set", detail: { lists, day } }, said: `Kept. It is ready here every ${WEEKDAYS[day]} morning.` };
}

export function reportView(inputs, today) {
  if (!inputs?.rows?.length || !namedLists(inputs.own).length) return null;
  const r = reportOf(inputs);
  if (!r) return { can: true };
  const away = (r.day - isoWeekday(today) + 7) % 7;
  return { lists: r.lists.map((x) => namedIn(inputs?.own, x)), day: r.day, name: WEEKDAYS[r.day], ready: away === 0, next: later(today, away || 7) };
}
