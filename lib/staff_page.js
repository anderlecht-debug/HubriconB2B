/**
 * Today as someone the owner added sees it (lib/staff_today.js works it out): the rows they were given, what waits for their role, then the
 * owner's lists that are theirs to open. Drawn with the classes the owner's own Today uses.
 */
import { BY_AI } from "./icons.js";
import { softwareToday } from "./software_card.js";
import { named } from "./onboarding_page.js";
import { introCard } from "./intro_page.js";
import { todayCard } from "./work_page.js";
import { rulesToday } from "./rule_card.js";
import { buyingCard } from "./buying_card.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
/** What a list waits for, said to someone who sends no files: the owner's sentence tells the owner what to do (lib/onboarding_page.js needSaid). */
export const staffNeed = (needs) => (/\.$/.test(needs) ? "This one is too much to work out on the business's files, so it shows nothing." : `Nothing to show yet. It needs ${needs.replace(/\byour\b/g, "the")} first.`);

const card = (tag, h, body) => `<section class="ow-ready is-on ow-stock"><div class="ow-ready-w"><p class="ow-tag">${esc(tag)}</p><h2 class="ow-paste-h">${esc(h)}</h2>${body}</div></section>`;
const count = (n, one, many) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
const waiting = (w, tag, h) => (w ? card(tag, h(w.total), `<ul class="ow-stock-l">${w.rows.map((r) => `<li>${r.late ? `<span class="ws-state">Late</span> ` : ""}<a href="${esc(r.href)}">${esc(r.name)}</a>, ${esc(r.says)}</li>`).join("")}</ul>`
  + (w.more ? `<p class="ow-note">And ${w.more.toLocaleString("en-US")} more.</p>` : w.all && w.total > w.rows.length ? `<p class="ow-note"><a href="${esc(w.all)}">See all ${w.total.toLocaleString("en-US")}</a></p>` : "")) : "");

const listed = (l) => `<div class="ow-draft-card"><p><b><a href="${esc(l.href)}">${esc(l.name)}</a></b>${l.ai ? BY_AI : ""}${l.total ? ` · ${l.total.toLocaleString("en-US")}` : ""}</p><p class="ow-note">${esc(l.said)}</p>`
  + (l.recalled ? `<p class="ow-note">${esc(l.recalled)}</p>` : "")
  + (l.needs ? `<p class="ow-note">${esc(staffNeed(l.needs))}</p>`
    : l.total ? `${l.worked ? `<p class="by-ai-w" data-worked>${esc(l.worked)}</p>` : ""}<ul class="ow-stock-l">${l.rows.map((r) => `<li>${named(r)}${r.says ? `: ${esc(r.says)}` : ""}</li>`).join("")}</ul>${l.total > l.rows.length ? `<p class="ow-note">And ${(l.total - l.rows.length).toLocaleString("en-US")} more.</p>` : ""}`
      : `<p class="ow-note">Nothing today.</p>`) + `</div>`;

function lists({ due, later }) {
  if (!due.length && !later.length) return "";
  const other = later.length ? `<p class="ow-note">${due.length ? "Also yours to open: " : ""}${later.map((l) => `<a href="${esc(l.href)}">${esc(l.name)}</a>`).join(", ")}.</p>` : "";
  return card(`Your lists${due.length ? ` · ${due.length}` : ""}`, due.length ? "What the business keeps an eye on." : "Yours to open when you need them.", due.map(listed).join("") + other);
}

export function staffHome(view) {
  const t = view.today;
  const body = !t ? `<p class="ow-line">Nothing is in yet. Your day shows here once the owner sends the first invoice export.</p>`
    : buyingCard(view.buying) + (view.pages?.today ?? "") + rulesToday(t.rules) + todayCard(t.work) + waiting(t.jobs, "Jobs", (n) => `${count(n, "job is", "jobs are")} open.`)
      + waiting(t.quotes, "Quotes", (n) => `${count(n, "quote waits", "quotes wait")} for an answer.`)
      // where this week's orders are shown they already hold what is low, counted for a week ahead: never both numbers
      + waiting(view.buying?.state === "orders" ? null : t.stock, "Stock", (n) => `${count(n, "item is", "items are")} running low.`)
      + waiting(t.owed, "Owed", (n) => `${count(n, "invoice is", "invoices are")} past when they usually pay.`)
      + waiting(t.arriving, "To arrive", (n) => `${count(n, "purchase order is", "purchase orders are")} past the usual days.`)
      + waiting(t.quiet, "Worth a call", (n) => `${count(n, "customer is", "customers are")} late on their usual order, or ordering less.`)
      + lists(t.lists)
      || `<p class="ow-line">Nothing is waiting on you today. <a href="#business">Open the business</a> to look anything up.</p>`;
  return `<section class="ow-home" data-state="quiet" data-staff><div class="ow-head"><h1 class="ow-greeting">${esc(view.greeting)}</h1><p class="ow-said" role="status" aria-live="polite" data-said></p></div>${introCard(view.intro, { seat: view.seat })}${softwareToday(view.software)}${body}${t?.from ? `<p class="ow-note">${esc(t.from)}</p>` : ""}</section>`;
}
