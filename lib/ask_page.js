/**
 * An answer drawn at the top of the search's results (lib/ask.js works it out): what it comes to, how the question was
 * read so a misreading shows, which file it came from, the lines behind it with each name opening its page, and one tap
 * to keep it as a list. Where there is no answer it says why, beside questions that have one.
 *
 *   answerCard(a, { href, words, kept, plain, may })   may: they can say what a name in doubt is
 *                                           kept: the name of the list they already keep that shows the same; plain: only what it counts and
 *                                          where from, with nothing said about the question (lib/build_stage.js nearScreen)
 *   askChips(offers, { href, say })        questions to tap
 *
 * Pure.
 */
import { dayText, usd } from "./ask.js";
import { notesHtml } from "./line_names.js";
import { isStamp, timeSaid } from "./day_time.js";
import { priceSaid } from "./unit_cost.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const linked = (x, href) => (x.kind && x.key != null ? `<a href="${esc(href({ thing: x.kind, key: x.key }))}">${esc(x.t)}</a>` : esc(x.t));
const stop = (s) => (/[.!?]$/.test(s) ? s : `${s}.`);

/** A value as words, by its column's unit; null for one that is a name with a page of its own. */
function cell(v, col) {
  if (v == null || v === "") return "";
  if (typeof v === "object") return null;
  if (col.unit === "$") return usd(v);
  if (col.unit === "$$") return priceSaid(v);
  if (col.unit === "%") return `${v}%`;
  if (col.unit === "day") return isStamp(v) ? `${dayText(v)}, ${timeSaid(v)}` : /^\d{4}-\d\d-\d\d/.test(v) ? dayText(v) : `“${v}”`;   // what a box said that is no day: “ASAP”
  return typeof v === "number" ? v.toLocaleString("en-US") : String(v);
}

export function askChips(offers, { href, say }) {
  return offers.length ? `<div class="ak-ask"><p class="ws-label">${esc(say)}</p><p class="ak-chips">${offers.map((q) => `<a class="ws-btn" href="${esc(href({ q }))}">${esc(q)}</a>`).join("")}</p></div>` : "";
}

export function answerCard(a, { href, words = "", kept = null, plain = false, may = false } = {}) {
  if (a.state === "none") return "";
  const open = a.opens ? ` <a href="${esc(href({ piece: a.opens.piece }))}">Open ${esc(a.opens.name)}</a>` : "";
  if (a.state !== "answer") return `<section class="ws-card ak" data-answer="${a.state}"><p class="ak-say">${esc(a.say)}${open}</p>${askChips(a.offers, { href, say: "I can answer these from your files" })}</section>`;
  const num = (c) => ["$", "$$", "%", "n"].includes(c.unit);
  const rows = a.rows.map((r) => `<tr>${r.cells.map((v, i) => {
    const c = a.cols[i], text = cell(v, c), body = text === null ? linked(v, href) : i === 0 && r.key != null ? r.at ? `<a href="${esc(href(r.at))}">${esc(text)}</a>` : linked({ t: text, kind: r.kind, key: r.key }, href) : esc(text);
    return i === 0 ? `<th scope="row">${body}</th>` : `<td${num(c) ? ' class="ws-num"' : ""} data-l="${esc(c.name)}">${body}</td>`;
  }).join("")}</tr>`).join("");
  const table = rows ? `<table class="ws-table"><thead><tr>${a.cols.map((c) => `<th scope="col"${num(c) ? ' class="ws-num"' : ""}>${esc(c.name)}</th>`).join("")}</tr></thead><tbody>${rows}</tbody></table>${a.total > a.rows.length ? `<p class="ak-more">The first ${a.rows.length} of ${a.total.toLocaleString("en-US")}.</p>` : ""}` : "";
  const figures = a.figures.length ? `<div class="ws-figures ak-figs">${a.figures.map((f) => `<div class="ws-figure"><p class="ws-label">${esc(f.label)}</p><p class="ws-figure-v">${esc(cell(f.value, f))}</p></div>`).join("")}</div>` : "";
  const keep = plain ? "" : kept ? `<p class="ak-keep">You have this list on as <a href="#built">${esc(kept)}</a>.</p>`
    : a.keep ? `<p class="ak-keep"><button type="button" class="ws-btn" data-answer-keep="${esc(words)}">Turn it into a list</button> <span data-answer-said role="status" aria-live="polite">It joins Hubris and stays up to date with your files.</span></p>` : "";
  return `<section class="ws-card ak" data-answer="answer"><p class="ak-say">${a.say.map((p) => (typeof p === "string" ? esc(p) : linked(p, href))).join("")}</p>${notesHtml(a.doubts ?? [], { may })}${figures}${table}`
    + `<div class="ak-how"><p><b>${plain ? "What it counts" : "How I read it"}:</b> ${esc(stop(a.read))}</p><p><b>From:</b> ${esc(stop(a.from))}${open}</p>${a.notes.filter((x) => !plain || !/^You /.test(x)).map((x) => `<p>${esc(x)}</p>`).join("")}</div>${keep}</section>`;
}
