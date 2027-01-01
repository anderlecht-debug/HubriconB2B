/**
 * The weekly report's page in the owner app (lib/weekly_report.js, docs/build/OUT.md): what is in it and when it is
 * ready, and the report itself as the page that prints.
 *
 *   reportOuts(inputs, { seat })          its lists, each whole (lib/get_out.js listOut)
 *   reportScreen(inputs, { business, seat, day })   its page in the app; day: today, where the owner is
 *
 * Pure: no clock, no storage, no network.
 */
import { documentScreen } from "./document_page.js";
import { lastDay, listOut, outRow, paperOf } from "./get_out.js";
import { dayWords } from "./local_time.js";
import { BY_AI } from "./icons.js";
import { WEEKDAYS, namedLists } from "./own.js";
import { aiSaid } from "./worked_out.js";
import { reportOf, reportView } from "./weekly_report.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
export const REPORT = "Weekly report";
/** Rows of each list on the printed report. The spreadsheet has every one. */
const PAGE_ROWS = 50;
/** Lists ticked before the owner has picked: a report of every one can run to dozens of pages. */
const PICKED = 5;

export const reportOuts = (inputs, { seat }) => (reportOf(inputs)?.lists ?? []).map((tool) => listOut(inputs, { tool }, { seat })).filter(Boolean);

function form(kept, r, own) {
  const by = new Set(namedLists(own).filter((o) => aiSaid(o)).map((o) => o.name)), boxes = kept.map((name, i) => `<label class="wp-box"><input type="checkbox" name="list" value="${esc(name)}"${(r ? r.lists.includes(name) : i < PICKED) ? " checked" : ""}><span>${esc(name)}${by.has(name) ? BY_AI : ""}</span></label>`).join("");
  return `<form class="wp-form" data-report><fieldset><legend class="ws-label">Your lists</legend>${boxes}</fieldset>`
    + `<label class="wp-day"><span class="ws-label">Ready on</span><select name="day">${WEEKDAYS.slice(1).map((d, i) => `<option value="${i + 1}"${(r?.day ?? 1) === i + 1 ? " selected" : ""}>${d} morning</option>`).join("")}</select></label>`
    + `<div class="ws-actions"><button type="submit" class="ws-btn ws-btn-1">${r ? "Save" : "Make my report"}</button>${r ? '<button type="button" class="ws-btn" data-report-stop>Stop it</button>' : ""}</div></form>`;
}

export function reportScreen(inputs, { business = "", seat, day }) {
  const kept = namedLists(inputs.own).map((o) => o.name), r = reportOf(inputs), v = r ? reportView(inputs, day) : null, asOf = lastDay(inputs);
  const back = '<p class="om-back"><a href="#built">← Back to Hubris</a></p>', said = '<p class="ow-said" role="status" aria-live="polite" data-report-said></p>';
  const top = (line, more = "") => `<div class="wp-top">${back}<h1 class="ow-greeting">${REPORT}</h1><p class="ow-line">${esc(line)}</p>${said}${more}</div>`;
  if (!kept.length || !asOf) return top("Turn on a list in Hubris first. The report is made of your lists.");
  if (!r) return top("Pick the lists and the morning. It is ready here that morning, to print or to download.", `<section class="ws-card">${form(kept, null, inputs.own)}</section>`);
  const paper = paperOf(reportOuts(inputs, { seat }), { title: REPORT, business, asOf, rows: PAGE_ROWS });
  return top(`Ready every ${v.name} morning, worked out on your newest files each time you open it. ${v.ready ? "Today's is below." : `The next is ${dayWords(v.next)}.`}`,
    `<details class="ws-card wp-set"><summary>Change the lists or the day</summary>${form(kept, r, inputs.own)}</details>`)
    + documentScreen(paper, { back: null, more: outRow({ report: 1 }, { row: false }) });
}
