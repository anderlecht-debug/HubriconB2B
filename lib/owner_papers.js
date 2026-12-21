/**
 * Papers, in the owner app (docs/build/PAPER.md): the bills, orders and packing slips the owner sends as PDFs, photos
 * and saved emails, opened from Your business. lib/paper_read.js copies a page out, lib/paper.js checks it; this keeps
 * what came of it in the owner's setup (setup.papers), asks them about what does not add up, and draws the screen.
 *
 *   contextOf(inputs, setup, { business, today })   what a paper is read beside: the names the owner goes by, and the
 *                                                   suppliers, customers and item codes their own files already use
 *   addPapers(setup, papers, ctx, at)               { setup, log, sent, said, changed }: read papers put in, repeats left
 *                                                   out; sent is the counts said adds up (lib/paper_said.js)
 *   answerPaper(setup, asked, ctx, at)              the owner's fix, yes or take-out for one: the same shape, or { say }
 *   papersScreen({ inputs, setup, reads })          the screen: send papers, what needs them, papers beside each other
 *   papersCard(setup, reads)                        the way in, on the map ("" where there is nothing to show or send)
 *
 * A paper kept is { n, at, file, via, state: "tied" | "asks" | "kept", proof: "total" | "paper" | "you", by?, ...the
 * paper as lib/paper.js has it }. The file itself is not kept. Pure: no clock, no storage, no network.
 */
import { businessKey } from "./importer.js";
import { checkPaper, fixPaper, isSame, KIND_SAID, matchPapers, MAX_PAPERS, provenBy, samePaper, usable, usd } from "./paper.js";
import { sentSaid } from "./paper_said.js";

/** The setup is read on every request, so what the papers may add to it is held to this many lines in all. */
export const MAX_KEPT_LINES = 4000;
const MAX_NAMES = 12, ASKED_AT_ONCE = 10, LISTED = 100;

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const plural = (n, w) => `${n.toLocaleString("en-US")} ${w}${n === 1 ? "" : "s"}`;
const list = (setup) => (Array.isArray(setup?.papers) ? setup.papers : []);
const uniq = (xs) => [...new Set(xs.filter(Boolean))];
const other = (p) => (p.way === "sold" ? p.buyer : p.seller) || "";
const stop = (s) => (s.endsWith(".") ? s : `${s}.`);
const slash = (d) => (d ? `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}/${d.slice(0, 4)}` : "");
const title = (p) => `${KIND_SAID[p.kind] ?? "Paper"}${p.number ? ` ${p.number}` : ""}`;

export function contextOf(inputs, setup, { business = "", today = null } = {}) {
  // a paper's own lines teach nothing about the next paper: only what the owner's files say, and what they told us
  const own = (rows) => (rows ?? []).filter((r) => !r.paper);
  const rows = own(inputs?.rows), bills = own(inputs?.bills), pos = own(inputs?.pos);
  return { names: uniq([setup?.business, business, ...(setup?.known_as ?? [])]), suppliers: uniq([...bills, ...pos].map((r) => r.supplier)), customers: uniq(rows.map((r) => r.who)),
    codes: uniq([...rows, ...bills, ...pos].map((r) => r.code)), today };
}

/**
 * Which papers another paper proves, worked out from nothing each time, so taking out a purchase order also takes back
 * what stood on it. Then every paper is either tied, kept, or waiting for the owner.
 */
function settle(papers) {
  const out = papers.map((p) => (p.proof === "paper" ? (({ proof, by, ...x }) => ({ ...x, state: "asks" }))(p) : p));
  for (let more = true; more;) {
    more = false;
    for (const [i, p] of out.entries()) {
      if (p.state !== "asks") continue;
      const by = provenBy(p, out);
      if (by) { out[i] = { ...p, state: "tied", proof: "paper", by: by.n }; more = true; }
    }
  }
  return out;
}
const usedOf = (papers) => JSON.stringify(papers.filter(usable).map((p) => [p.n, p.date, p.kind, p.lines]));
const done = (setup, papers, rest) => { const next = settle(papers); return { setup: { ...setup, papers: next }, changed: usedOf(next) !== usedOf(list(setup)), ...rest }; };
const fresh = (p, c) => ({ ...p, state: c.state, problems: c.problems, ties: c.ties, ...(c.state === "tied" ? { proof: "total" } : {}) });
const figures = (p) => JSON.stringify([p.total, p.lines.map((l) => [l.qty, l.cents])]);

export function addPapers(setup, read, ctx, at) {
  let papers = [...list(setup)], seq = Math.max(Number(setup?.paper_seq) || 0, ...papers.map((p) => p.n));
  const added = [], notes = [];
  let not = 0;
  for (const { unread, ...p } of read) {
    // a page that is none of the four kinds is not kept at all: it may be anything
    if (p.kind === "other") { not++; continue; }
    if (!p.lines.length) { notes.push(`I couldn't make out the lines on ${p.file}. Send a flatter, closer photo or the PDF.`); continue; }
    const was = samePaper(papers, p);
    if (was && was.state !== "asks") { notes.push(figures(was) === figures(p) ? `${title(p)} from ${other(p)} is already here.` : `${title(p)} from ${other(p)} is already here with other figures. Take that one out to use this one.`); continue; }
    const one = { ...fresh({ ...p, ...(unread?.length ? { unread } : {}) }, p), n: was?.n ?? ++seq, at };
    if (papers.length - (was ? 1 : 0) >= MAX_PAPERS || papers.reduce((s, x) => s + (x === was ? 0 : x.lines.length), 0) + p.lines.length > MAX_KEPT_LINES) { notes.push(`You have ${plural(papers.length, "paper")} kept, which is all I hold today. Take some out to send more.`); break; }
    papers = was ? papers.map((x) => (x === was ? one : x)) : [...papers, one];
    added.push(one.n);
  }
  const r = done({ ...setup, paper_seq: seq }, papers, {}), now = r.setup.papers.filter((p) => added.includes(p.n)), used = now.filter(usable).length;
  const sent = { read: now.length, used, ask: now.length - used, left: not, notes: uniq(notes) };
  return { ...r, sent, said: sentSaid(sent), log: { what: "paper_read", detail: { papers: now.map((p) => ({ n: p.n, kind: p.kind, number: p.number, from: other(p), lines: p.lines.length, state: p.state })), left_out: read.length - now.length } } };
}

/** The owner has said which way a paper goes: the name on their side of it is one they go by, and settles the next. */
function learn(setup, p, ctx) {
  const name = p.way === "sold" ? p.seller : p.buyer, them = other(p);
  if (!name || !businessKey(name) || isSame(name, them) || ctx.names.some((x) => isSame(x, name))) return setup;
  return { ...setup, known_as: [...(setup.known_as ?? []), name].slice(-MAX_NAMES) };
}

export function answerPaper(setup, asked, ctx, at) {
  const papers = list(setup), n = Number(asked?.n), p = papers.find((x) => x.n === n);
  if (!p) return { say: "That paper isn't here any more. Open Papers again to see what is." };
  if (asked.do === "drop") return done(setup, papers.filter((x) => x !== p), { said: stop(`Taken out: ${title(p)}${other(p) ? ` from ${other(p)}` : ""}`), log: { what: "paper_dropped", detail: { n, kind: p.kind, number: p.number, from: other(p), lines: p.lines.length } } });
  if (asked.do !== "fix" && asked.do !== "keep") return { say: "Not here." };
  if (p.state !== "asks") return { say: "That one is already in use. Take it out to change it." };
  const f = fixPaper(p, asked.fix && typeof asked.fix === "object" ? asked.fix : {}, ctx);
  if (f.bad.length) return { say: f.bad.join(" ") };
  let one = f.paper, next = setup;
  if (one.way && one.way !== p.way) next = learn(setup, one, ctx);
  if (asked.do === "keep" && one.state !== "tied") {
    const needs = !one.lines.length ? "at least one line" : !one.date ? "its date" : !other(one) ? "a name on it" : null;
    if (needs) return { say: `I need ${needs} before I can use it.` };
    if (!one.way) return { say: "Say whether you bought or sold on this one, and I'll use it." };
    one = { ...one, state: "kept", proof: "you", kept_at: at };
  } else one = one.state === "tied" ? { ...one, proof: "total" } : one;
  // a name learned here may answer the same question on the papers beside it
  const names = { ...ctx, names: uniq([...ctx.names, ...(next.known_as ?? [])]) };
  const all = papers.map((x) => {
    if (x === p) return one;
    if (x.way || x.state !== "asks") return x;
    const way = names.names.some((m) => isSame(m, x.buyer)) ? "bought" : names.names.some((m) => isSame(m, x.seller)) ? "sold" : null;
    if (!way) return x;
    const y = fixPaper(x, { way }, names).paper;
    return fresh(y, checkPaper(y, names));
  });
  const said = one.state === "asks" ? "Checked again. It still needs you: what is left is on it." : one.state === "kept" ? stop(`In use on your word: ${title(one)} from ${other(one)}`) : stop(`It adds up now and is in use: ${title(one)} from ${other(one)}`);
  return done(next, all, { said, log: { what: one.state === "kept" ? "paper_kept" : "paper_fixed", detail: { n, kind: one.kind, number: one.number, from: other(one), state: one.state, ...(one.state === "kept" ? { over: one.problems } : {}) } } });
}

// ---------------------------------------------------------------------------------------------------- the screen --
const money = (c) => (c == null ? "" : (c < 0 ? "-" : "") + (Math.abs(c) / 100).toFixed(2));
const box = (name, value, label, cls = "") => `<input name="${name}" value="${esc(value ?? "")}" aria-label="${esc(label)}"${cls ? ` class="${cls}"` : ""} autocomplete="off">`;
const COLS = [["code", "Code"], ["qty", "Quantity"], ["price", "Price"], ["amount", "Amount"]];

function askCard(p) {
  // a packing slip has quantities and no money on it: only what it carries is asked about
  const priced = p.total != null || p.lines.some((l) => l.price || l.cents != null) || !["packing_slip", "delivery"].includes(p.kind), ROWS = priced ? COLS : COLS.slice(0, 2);
  // with nothing printed to prove it, there is nothing to check again: the owner's look is the check
  const unproven = p.problems.length === 1 && /^It (carries no prices|has no amounts)/.test(p.problems[0]);
  const wrong = new Set(p.problems.map((s) => Number(s.match(/^Line (\d+):/)?.[1])).filter(Boolean));
  const cell = (at, k, label, v) => `<td data-l="${label}"${k === "code" ? "" : ' class="ws-num"'}>${box(`line.${at}.${k}`, v, `${label}, line ${at}`)}</td>`;
  const rows = p.lines.map((l) => `<tr${wrong.has(l.at) ? ' class="is-wrong"' : ""}><th scope="row">${l.at}. ${esc(l.what || "No name")}</th>${ROWS.map(([k, w]) => cell(l.at, k, w, k === "amount" ? money(l.cents) : l[k])).join("")}`
    + `<td class="pp-out"><label><input type="checkbox" name="line.${l.at}.out" value="1"> <span>Not on it</span></label></td></tr>`).join("");
  const more = `<tr class="pp-new"><th scope="row"><input name="add.1.what" aria-label="A line I missed: what it is" placeholder="A line I missed" autocomplete="off"></th>${ROWS.map(([k, w]) => `<td data-l="${w}"${k === "code" ? "" : ' class="ws-num"'}>${box(`add.1.${k}`, "", `${w}, a line I missed`)}</td>`).join("")}<td></td></tr>`;
  const table = `<div class="pp-lines"><table class="ws-table"><thead><tr><th scope="col">Line</th>${ROWS.map(([k, w]) => `<th scope="col"${k === "code" ? "" : ' class="ws-num"'}>${w}</th>`).join("")}<th scope="col"><span class="sr-only">Take it off</span></th></tr></thead><tbody>${rows}${more}</tbody></table></div>`;
  const way = p.way ? "" : `<label class="ob-in"><span class="ob-in-l">Which are you on it?</span><select name="way"><option value="">Choose one</option><option value="bought">${esc(p.buyer || "The buyer")}, the buyer</option><option value="sold">${esc(p.seller || "The seller")}, the seller</option></select></label>`;
  const head = [["number", "Number", p.number], ["date", "Date", slash(p.date)], ...p.charges.map((x, i) => [`charge.${i + 1}.amount`, x.what, money(x.cents)]), ...(priced ? [["total", "Total", money(p.total)]] : [])];
  return `<li class="ws-card pp-ask"><header class="ws-card-h"><h3 class="pp-t">${esc(title(p))}</h3><p class="ob-why">${esc(p.file ?? "")}</p></header>`
    + `<form data-paper="${p.n}"><p class="pp-who">${esc(p.way === "sold" ? `${p.kind === "customer_order" ? "From" : "To"} ${p.buyer || "nobody I can read"}` : `From ${p.seller || "nobody I can read"}`)}${p.po ? ` · your order ${esc(p.po)}` : ""}</p>`
    + `<ul class="pp-why">${p.problems.map((x) => `<li>${esc(x)}</li>`).join("")}${p.twice ? "<li>I read it twice and got the same figures both times, so the paper itself may be wrong.</li>" : ""}</ul>`
    + `<div class="pp-head">${way}${head.map(([k, w, v]) => `<label class="ob-in"><span class="ob-in-l">${esc(w)}</span><input name="${esc(k)}" value="${esc(v ?? "")}" autocomplete="off"></label>`).join("")}</div>`
    + (p.lines.length > 12 ? `<details class="pp-fold"><summary>All ${p.lines.length} lines</summary>${table}</details>` : table)
    + `<div class="ws-actions">${unproven ? `<button type="submit" class="ws-btn ws-btn-1" value="keep">It's right, use it</button>` : `<button type="submit" class="ws-btn ws-btn-1" value="fix">Check it again</button><button type="submit" class="ws-btn" value="keep">Use it as it is</button>`}<button type="button" class="ws-btn" data-paper-drop="${p.n}">Take it out</button></div>`
    + `<p class="ow-note" role="status" aria-live="polite" data-paper-said></p></form></li>`;
}

const day = (d) => (d ? new Date(`${d}T00:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" }) : "No date");
const PROOF = (p, papers) => (p.proof === "you" ? "You said yes" : p.proof === "paper" ? `Matches ${title(papers.find((x) => x.n === p.by) ?? {}).toLowerCase()}` : "Adds up to its total");
/** What a kept paper does today. A customer's order and the owner's own packing slip are kept, and nothing reads them yet. */
function use(p, inputs) {
  if (["customer_order", "delivery"].includes(p.kind)) return "Kept here only";
  if (p.kind === "packing_slip") return "Checked against its order and bill";
  const from = [...(inputs?.rows ?? []), ...(inputs?.bills ?? []), ...(inputs?.pos ?? [])];
  return from.some((r) => r.paper && Math.floor((r.line - 9_000_000) / 1000) === p.n) ? "On your map" : "Already in your files, so counted once";
}

const SEND = `<section class="ws-card pp-send" data-drop><header class="ws-card-h"><h2 class="ws-label">Send papers</h2></header><div class="pp-send-b">`
  + `<p class="ws-tool-w">A PDF, a photo, or an email saved as a file. Send the pages of one paper together. Hubris keeps what it reads, not the file.</p>`
  + `<label class="ow-save"><input type="file" accept=".pdf,.eml,application/pdf,message/rfc822,image/*" multiple data-papers hidden><span>Choose papers</span></label></div></section>`;

export function papersScreen({ inputs = null, setup = {}, reads = false, said = "" } = {}) {
  const papers = list(setup), ask = papers.filter((p) => !usable(p)).reverse(), used = papers.filter(usable).sort((a, b) => ((a.date ?? "") < (b.date ?? "") ? 1 : -1)), beside = matchPapers(papers);
  const head = `<p class="om-back"><a href="#business">← Your business</a></p><header class="ws-tool-h"><h1 class="ws-tool-t">Papers</h1><p class="ws-tool-w">Bills, purchase orders and packing slips, read into your business. Each one's lines have to add up to its own total before Hubris uses it. What doesn't add up waits for you.</p></header>`;
  const asks = ask.length ? `<h2 class="ws-label om-group">Needs you · ${ask.length}</h2><ul class="pp-asks">${ask.slice(0, ASKED_AT_ONCE).map(askCard).join("")}</ul>${ask.length > ASKED_AT_ONCE ? `<p class="ow-note">${plural(ask.length - ASKED_AT_ONCE, "more paper")} after these.</p>` : ""}` : "";
  const besides = beside.length ? `<section class="ws-card pp-beside"><header class="ws-card-h"><h2 class="ws-label">Side by side · ${plural(beside.length, "order")}</h2></header><ul>${beside.slice(0, 50).map((m) => `<li><p class="pp-t">Order ${esc(m.po)} · ${esc(m.supplier)}</p>`
    + `<ul class="pp-why">${m.notes.map((x) => `<li>${esc(x.says)}</li>`).join("")}</ul>${m.agree.map((x) => `<p class="ob-why">${esc(x)}</p>`).join("")}</li>`).join("")}</ul></section>` : "";
  const table = used.length ? `<section class="ws-card pp-used"><header class="ws-card-h"><h2 class="ws-label">In use · ${used.length}</h2></header><div class="pp-lines"><table class="ws-table"><thead><tr><th scope="col">Paper</th><th scope="col">Who</th><th scope="col">Date</th><th scope="col" class="ws-num">Total</th><th scope="col">Checked by</th><th scope="col">Where it went</th><th scope="col"><span class="sr-only">Take it out</span></th></tr></thead><tbody>`
    + used.slice(0, LISTED).map((p) => `<tr><th scope="row">${esc(title(p))}</th><td data-l="Who">${esc(other(p))}</td><td data-l="Date">${esc(day(p.date))}</td><td data-l="Total" class="ws-num">${p.total == null ? "" : esc(usd(p.total))}</td><td data-l="Checked by">${esc(PROOF(p, papers))}</td><td data-l="Where it went">${esc(use(p, inputs))}</td><td class="pp-out"><button type="button" class="ws-btn" data-paper-drop="${p.n}">Take it out</button></td></tr>`).join("")
    + `</tbody></table></div>${used.length > LISTED ? `<p class="ow-note">The newest ${LISTED} are shown.</p>` : ""}</section>` : "";
  return `<section class="ob pp" data-room-body="papers">${head}${reads ? SEND : `<p class="ow-note">Reading papers isn't switched on for you yet. Send the export from your software and Hubris reads that.</p>`}`
    + `<p class="ow-said" role="status" aria-live="polite" data-papers-said>${esc(said)}</p>${asks}${besides}${table}</section>`;
}

export function papersCard(setup, reads = false) {
  const papers = list(setup), ask = papers.filter((p) => !usable(p)).length;
  if (!papers.length && !reads) return "";
  const says = !papers.length ? "Send a bill, a purchase order or a packing slip as a PDF, a photo or an email. Hubris reads its lines and checks them against its total."
    : `${plural(papers.length - ask, "paper")} in use.${ask ? ` ${ask} ${ask === 1 ? "needs" : "need"} a look from you.` : ""}`;
  return `<a class="ws-card ob-open" href="#business?papers=1"><span class="ws-label">Papers</span><span class="ob-open-t">${esc(says)}</span><span class="ob-open-go" aria-hidden="true">→</span></a>`;
}
