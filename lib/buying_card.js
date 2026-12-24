/**
 * This week's orders on Today (lib/buying.js works them out): one card with a row for each supplier, how many of its
 * lines to check, and one press to look every order over. With nothing to order it is one quiet line, and with no stock
 * count it says the one thing needed and what is known without it. Over sales too old to order from it gives no number and
 * says what to send.
 *
 *   buyingCard(b, { files })   -> the card's HTML, or "" when there is nothing to say
 *     b: { state, href, suppliers: [{ name, items, odd, waits, arrives }], more, lines, waiting, needs, odd, sure, short, ask, from, old, made: { said, href } | null, left, season }
 *
 * waiting: items low with no number, since something nobody has said is missing; needs: what that is, in one or two sentences.
 *
 * bare: no amounts are given (lib/order_amounts.js), so the card says what is low and never how many.
 * sure: what may be said of the numbers when none is to check, or "" (lib/owner_paperwork.js says when that is true).
 *
 * Loaded by the browser with lib/owner_page.js, so it imports nothing. No price or total is on it.
 */
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const count = (n, one) => `${n.toLocaleString("en-US")} ${one}${n === 1 ? "" : "s"}`;

const made = (m) => (m ? `<p class="by-made">${esc(m.said)} <a href="${esc(m.href)}">Open ${m.many === 1 ? "it" : "them"}</a></p>` : "");
const row = (s) => `<li><b>${esc(s.name)}</b><span>${esc(count(s.items, "item"))}</span><span class="by-when">Arrives around ${esc(s.arrives)}</span><span class="by-odd">${s.odd ? `<i class="ws-state">${s.odd} to check</i>` : ""}${s.waits ? `<i class="ws-state is-wait">${s.waits} with no number yet</i>` : ""}</span></li>`;

export function buyingCard(b, { files = "" } = {}) {
  if (!b) return "";
  const card = (label, body) => `<section class="ws-card by" data-buying="${esc(b.state)}" aria-labelledby="by-h"><header class="ws-card-h"><h2 class="ws-label" id="by-h">${esc(label)}</h2></header>${body}</section>`;
  const name = b.bare ? "Running low" : "This week's orders";
  if (b.state === "count") {
    return card("What to order", `<p class="by-lead">${b.bare ? "Send a stock count and what is running low shows here, by supplier." : "Send a stock count and every supplier's order is worked out here each week."}</p>`
      + `<p class="by-from">${b.sheet ? `None of the ${count(b.sheet, "line")} on the count you sent names an item you sell, by its code or its name.` : "One line an item: how many you have, and the day you counted."}${b.left ? ` ${esc(b.left)}` : ""}${b.lines ? ` Until then you can see what ${count(b.lines, "item")} sold since you last bought ${b.lines === 1 ? "it" : "them"}.` : ""}</p>`
      + `<div class="ws-actions"><label class="ws-btn ws-btn-1"><input type="file" accept="${esc(files)}" data-upload multiple hidden><span>Send a stock count</span></label>${b.lines ? `<a class="ws-btn" href="${esc(b.href)}">See what sold</a>` : ""}</div>`);
  }
  if (b.state === "old") {
    return card(name, `<p class="by-lead">${esc(b.old)}</p>${b.lines ? `<p class="by-from">${esc(count(b.lines, "item"))} looked low on ${esc(b.asOf)}. Others may be low by now.</p>` : ""}`
      + `<div class="ws-actions"><label class="ws-btn ws-btn-1"><input type="file" accept="${esc(files)}" data-upload multiple hidden><span>Send newer sales</span></label>${b.lines ? `<a class="ws-btn" href="${esc(b.href)}">See the ${b.lines === 1 ? "item" : "items"}</a>` : ""}</div>${made(b.made)}${b.left ? `<p class="by-from">${esc(b.left)}</p>` : ""}`);
  }
  if (b.state === "none") return b.said || b.made ? card(name, (b.said ? `<p class="by-lead">${esc(b.said)}</p>${b.from ? `<p class="by-from">${esc(b.from)}</p>` : ""}` : "") + (b.said && b.season ? `<p class="by-from">${esc(b.season)}</p>` : "") + made(b.made) + (b.left ? `<p class="by-from">${esc(b.left)} <a href="${esc(b.href)}">Open ${b.bare ? "what was looked at" : "this week's orders"}</a></p>` : "")) : "";
  const many = b.suppliers.length + b.more;
  // no amounts are given (lib/order_amounts.js): what is low and who it comes from, and the owner types how many
  if (b.bare) return card(`Running low · ${b.lines}`, `<div class="by-top"><p class="by-lead">${esc(count(b.lines, "item"))} from ${esc(count(many, "supplier"))}.${b.short ? ` ${b.short === b.lines && b.lines > 1 ? "All of them run" : `${b.short} ${b.short === 1 ? "runs" : "run"}`} out before an order today arrives.` : ""} You say how many of each.</p><a class="ws-btn ws-btn-1" href="${esc(b.href)}">See what is low</a></div>`
    + `<ul class="by-l">${b.suppliers.map(row).join("")}</ul>${b.more ? `<p class="by-from">And ${esc(count(b.more, "more supplier"))}.</p>` : ""}${made(b.made)}<p class="by-from">${esc(b.from)}${b.left ? ` ${esc(b.left)}` : ""} Hubricon sends nothing.</p>`);
  const all = b.lines + (b.waiting ?? 0), needs = b.needs ? ` <b>${esc(b.needs)}</b>` : "";
  // nothing has a number until something is said: what to say is the card
  if (!b.lines) return card(`This week's orders · ${many}`, `<div class="by-top"><p class="by-lead">${esc(count(all, "item"))} from ${esc(count(many, "supplier"))} ${all === 1 ? "is" : "are"} running low, with no number yet.${needs}</p><a class="ws-btn ws-btn-1" href="${esc(b.href)}">Answer and see how many</a></div>`
    + `<ul class="by-l">${b.suppliers.map(row).join("")}</ul>${b.more ? `<p class="by-from">And ${esc(count(b.more, "more supplier"))}.</p>` : ""}${made(b.made)}<p class="by-from">${esc(b.from)}${b.left ? ` ${esc(b.left)}` : ""} Hubricon sends nothing.</p>`);
  return card(`This week's orders · ${many}`, `<div class="by-top"><p class="by-lead">${esc(count(b.lines, "item"))} from ${esc(count(many, "supplier"))}.${b.odd || b.sure ? " " : ""}${b.odd ? `<b>${count(b.odd, "number")} to check</b>, each marked with why.` : esc(b.sure ?? "")}${b.ask ? ` <b>${b.ask} more ${b.ask === 1 ? "has" : "have"} no number yet.</b>${needs}` : ""}${b.short ? ` ${b.short === all && all > 1 ? "All of them run" : `${b.short} ${b.short === 1 ? "runs" : "run"}`} out before an order today arrives.` : ""}</p><a class="ws-btn ws-btn-1" href="${esc(b.href)}">Look over ${many === 1 ? "the order" : `the ${many} orders`}</a></div>`
    + `<ul class="by-l">${b.suppliers.map(row).join("")}</ul>${b.more ? `<p class="by-from">And ${esc(count(b.more, "more supplier"))}.</p>` : ""}${made(b.made)}`
    + (b.season ? `<p class="by-from">${esc(b.season)}</p>` : "") + `<p class="by-from">${esc(b.from)}${b.left ? ` ${esc(b.left)}` : ""} Hubricon sends nothing.</p>`);
}
