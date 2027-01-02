/**
 * A filled document (lib/document.js fillDocument) drawn as the page that prints: black on white, the owner's own
 * business at the top and Hubricon nowhere on it. Beside it, on screen only, what to know before it goes and the lines
 * of the owner's own file it rests on.
 *
 *   documentScreen(filled, { back, source, more })   the screen's HTML; source: ont.source of the thing it is about;
 *                                              back: null for a page with its own way back; more: another way out, drawn
 *                                              under Print (lib/get_out.js)
 *   messageOf(filled)                          the same document as words, for a phone's own share sheet
 *   documentsScreen(list, { back, name, notes, said })   many filled ones on one screen, printed together, each from a new
 *                                  page (lib/owner_paperwork.js). A block { block: "said", label, words } is words the
 *                                  owner typed once for all of them
 *
 * What the owner types into a blank stays on the page in front of them until they leave it: it is printed, not kept.
 * Pure: strings in, a string out.
 */
import { percent } from "./owner_words.js";
import { propSaid } from "./tool.js";
import { withUnit } from "./unit_said.js";
import { dueSaid } from "./past_due.js";
import { bare } from "./ai_words.js";
import { isStamp, timeSaid } from "./day_time.js";
import { READ_IT } from "./ai_gate.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const MONTH = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const daySaid = (iso) => (/^\d{4}-\d{2}-\d{2}$/.test(iso ?? "") ? `${MONTH[+iso.slice(5, 7) - 1]} ${+iso.slice(8, 10)}, ${iso.slice(0, 4)}` : isStamp(iso) ? `${daySaid(iso.slice(0, 10))}, ${timeSaid(iso)}` : String(iso ?? ""));
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const num = (c) => (c.type === "number" ? ' class="ws-num"' : "");
const NAMED = ["item", "what"]; // the columns that say what a line is of
/** A code or an invoice number stays in one piece, up to a length that leaves the item room; a day breaks only between words. */
const cell = (c, v) => (c.type === "number" ? "ws-num" : ["code", "order"].includes(c.property) && String(v ?? "").length <= 24 ? "dc-one" : c.type === "date" ? "dc-day" : "");

/** A value as a page prints it: money to the cent, and past it where a price each runs past it ($0.0425 a bolt). */
export function printed(v, { type = null, unit = null, label = "" } = {}) {
  if (v == null || v === "") return "";
  if (typeof v === "boolean") return v ? "Yes" : "No";
  if (type === "date") return daySaid(v);
  if (type === "month" && /^\d{4}-\d{2}$/.test(v)) return `${MONTH[+v.slice(5, 7) - 1]} ${v.slice(0, 4)}`;
  if (typeof v !== "number") return String(v);
  if (unit === "$") return `${v < 0 ? "-" : ""}$${Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 6 })}`;
  if (unit === "%") return percent(v);
  const n = v.toLocaleString("en-US", { maximumFractionDigits: 10 });
  return unit === "days" ? `${n}${v === 1 ? " day" : " days"}` : withUnit(n, unit, label);
}

/** A table of lines. totals: its closing rows, in one group with the last line, because a browser that prints keeps a group
 *  on one sheet and nothing less: the total never lands on a sheet by itself. On a phone each line is stacked, its name
 *  first (dc-name), each figure under its own label (data-l). foot: a grid's one closing row, a figure under each column. */
function table(cols, rows, gap, totals = [], foot = null) {
  const name = Math.max(0, cols.findIndex((c) => NAMED.includes(c.property)));
  const row = (r) => `<tr>${r.map((v, i) => `<td class="${[cell(cols[i], v), i === name ? "dc-name" : cols[i].property === "code" ? "dc-code" : ""].filter(Boolean).join(" ")}"${NAMED.includes(cols[i].property) ? "" : ` data-l="${esc(cols[i].label)}"`}>${v == null || v === "" ? gap(cols[i]) : esc(printed(v, cols[i]))}</td>`).join("")}</tr>`;
  const lines = rows.map(row);
  const close = totals.length ? `<tbody class="dc-close">${lines.pop()}${totals.map((t) => `<tr class="${sum(t)}"><th scope="row" colspan="${cols.length - 1}">${esc(t.label)}</th><td class="ws-num"><b>${figure(t)}</b></td></tr>`).join("")}</tbody>` : "";
  return `<table class="dc-table"><thead><tr>${cols.map((c) => `<th scope="col"${num(c)}>${esc(c.label)}</th>`).join("")}</tr></thead>${lines.length ? `<tbody>${lines.join("")}</tbody>` : ""}${close}${foot ? `<tbody class="dc-foot">${row(foot)}</tbody>` : ""}</table>`;
}

const blank = (label, hint) => `<span class="dc-slot" contenteditable="plaintext-only" role="textbox" aria-label="${esc(label)}" data-hint="${esc(hint)}" data-doc-slot></span>`;

function list(b) {
  if (b.waits) return `<section class="dc-part"><h3>${esc(b.name)}</h3><p>This fills once Hubris has your ${esc(b.waits)}.</p></section>`;
  const figures = b.figures.length ? `<dl class="dc-figures">${b.figures.map((f) => `<div><dt>${esc(f.label)}</dt><dd>${f.value == null ? "None" : esc(printed(f.value, { unit: f.unit }))}</dd></div>`).join("")}</dl>` : "";
  const tables = b.tables.map((t) => {
    if (!t.rows.length) return "<p>None.</p>";
    const cols = t.columns.map((c) => ({ ...c, label: c.label ?? cap(propSaid(c.property)) }));
    return table(cols, t.rows, () => "", [], t.foot) + (t.total > t.rows.length ? `<p class="dc-more">The first ${t.rows.length} of ${t.total.toLocaleString("en-US")}.</p>` : "");
  }).join("");
  return `<section class="dc-part">${b.name ? `<h3>${esc(b.name)}</h3>` : ""}${b.said ? `<p class="dc-said">${esc(b.said)}</p>` : ""}${b.counted ? `<p>${esc(dueSaid({ dueTo: b.counted.to, asOf: b.counted.files }, daySaid))}</p>` : ""}${figures}${tables}</section>`;
}

const sum = (b) => (b.late ? "dc-late" : "dc-total"), figure = (b) => (b.value == null ? blank(b.label, "write it in") : esc(printed(b.value, b)));

function part(b) {
  if (b.block === "facts") return `<dl class="dc-facts">${b.facts.map((f) => `<div><dt>${esc(f.label)}</dt><dd>${esc(printed(f.value, f))}</dd></div>`).join("")}</dl>`;
  if (b.block === "lines") return table(b.columns, b.rows, (c) => (c.must ? blank(c.label, "write it in") : ""), b.totals);
  if (b.block === "total") return `<p class="${sum(b)}"><span>${esc(b.label)}</span> <b>${figure(b)}</b></p>`;
  if (b.block === "said") return `<p class="dc-blank"><span class="dc-k">${esc(b.label)}</span> <span class="dc-said">${esc(b.words)}</span></p>`;
  if (b.block === "blank") return `<p class="dc-blank${b.ruled ? " is-ruled" : ""}${b.tall ? " is-tall" : ""}"><span class="dc-k">${esc(b.label)}</span> ${blank(b.label, b.hint)}</p>`;
  return list(b);
}

/**
 * The document as words, for the phone's own share sheet: what the page prints, a line each. A box the owner types in
 * is named by its place on the page, and assets/owner-app.js puts in what they typed: {{gap 0}} is one the document
 * needs, {{slot 1}} one whose line is left off while it is empty, as it is on paper.
 */
export function messageOf(filled) {
  let n = 0;
  const out = [`${[filled.title, filled.number].filter(Boolean).join(" ")} from ${filled.business}`];
  for (const b of filled.blocks) {
    if (b.block === "facts") out.push(...b.facts.map((f) => `${f.label}: ${printed(f.value, f)}`));
    else if (b.block === "lines") for (const r of b.rows) {
      const said = r.map((v, i) => [b.columns[i], v == null || v === "" ? (b.columns[i].must ? `{{gap ${n++}}}` : "") : printed(v, b.columns[i])]).filter(([, v]) => v);
      const words = said.filter(([c]) => c.type !== "number").map(([, v]) => v), figures = said.filter(([c]) => c.type === "number").map(([c, v]) => `${c.label} ${v}`);
      out.push("", ...[words.join(", "), figures.join(", ")].filter(Boolean));
    }
    else if (b.block === "total") out.push("", `${b.label}: ${b.value == null ? `{{gap ${n++}}}` : printed(b.value, b)}`);
    else if (b.block === "said") out.push(`${b.label}: ${b.words}`);
    else if (b.block === "blank") out.push(`${b.label}: {{slot ${n++}}}`);
  }
  return out.join("\n");
}

/** The totals straight after a table of lines go into the table, as its last rows. */
const joined = (blocks) => blocks.reduce((out, b) => {
  const last = out.at(-1);
  if (b.block === "total" && last?.block === "lines" && last.rows.length && last.columns.length > 1) out[out.length - 1] = { ...last, totals: [...(last.totals ?? []), b] };
  else out.push(b);
  return out;
}, []);

/** What the foot of every sheet says, from what is on the page: "Purchase order PO-1 to Coil Co, June 13, 2026, 60 lines". */
function footOf(filled) {
  const facts = filled.blocks.flatMap((b) => (b.block === "facts" ? b.facts : [])), of = (...labels) => facts.find((f) => labels.includes(f.label));
  const who = of("To", "For"), day = of("Date", "Invoice date"), due = of("Due"), lines = filled.blocks.filter((b) => b.block === "lines").reduce((t, b) => t + b.rows.length, 0);
  const when = day ? daySaid(day.value) : due ? `due ${daySaid(due.value)}` : filled.number || filled.undated ? "" : `through ${daySaid(filled.as_of)}`;
  return [`${[filled.title, filled.number].filter(Boolean).join(" ")}${who ? ` ${who.label.toLowerCase()} ${who.value}` : ""}`, when, lines ? `${lines.toLocaleString("en-US")} ${lines === 1 ? "line" : "lines"}` : ""].filter(Boolean).join(", ");
}

/** Where the document's own thing comes from, in one line. */
function from(filled, source) {
  if (!filled.thing) return `Your files, through ${daySaid(filled.as_of)}.`;
  if (source?.file === "entered in Hubris") return `${filled.ai ? "Entered in Hubris by your AI, with your yes" : "Entered in Hubris"}${source.day ? `, ${daySaid(source.day)}` : ""}.`;
  const lines = (source?.lines ?? []).map((l) => l.line);
  return source?.file ? `${cap(source.file)}${lines.length ? `, ${lines.length === 1 ? "line" : "lines"} ${lines.join(", ")}${source.of > lines.length ? ` and ${source.of - lines.length} more` : ""}` : ""}.` : "Your files.";
}

/** The name the browser gives the saved PDF. */
const fileOf = (filled) => [filled.document, filled.number, filled.thing?.account ?? filled.as_of].filter(Boolean).join(" ");
/**
 * Said over a paper and never printed on it: which of its words, amounts and days their AI filled, each named once by its field.
 * One entered before Hubris kept who wrote what says that instead.
 */
const MOST_NAMED = 12;
function byAi(filled) {
  const xs = filled.ai ?? [], one = (x) => `${esc(x.label)} ${typeof x.value === "string" && x.type !== "date" ? `“${esc(bare(x.value))}”` : esc(printed(x.value, x))}`;
  if (xs.length) return `<p class="by-ai-w dc-ai" data-ai-on-paper>Your AI filled in ${xs.slice(0, MOST_NAMED).map(one).join(", ")}${xs.length > MOST_NAMED ? ` and ${(xs.length - MOST_NAMED).toLocaleString("en-US")} more` : ""}. ${READ_IT}</p>`;
  return filled.unknown ? `<p class="by-ai-w dc-ai" data-ai-on-paper>${filled.unknown === "proposal" ? "This was added from a proposal you said yes to, so the words may be your AI's." : "This was kept before Hubris said who wrote what, so it may be your AI's words."} ${READ_IT}</p>` : "";
}
/** The page itself, as it prints. */
const paper = (filled) => `${byAi(filled)}<article class="dc-paper${filled.wide ? " is-wide" : ""}" data-doc="${esc(fileOf(filled))}"${filled.blocks.some((b) => b.block === "list") && !filled.ai ? "" : " data-goes-out"} aria-label="${esc([filled.title, filled.number].filter(Boolean).join(" "))}"><table class="dc-frame" role="presentation"><thead><tr><td></td></tr></thead><tfoot><tr><td>${esc(footOf(filled))}</td></tr></tfoot><tbody><tr><td>`
  + `<header class="dc-head"><div><p class="dc-biz">${esc(filled.business)}</p>${filled.from ? `<p class="dc-said">${esc(filled.from)}</p>` : ""}</div><div class="dc-what"><h1>${esc(filled.title)}</h1>${filled.number ? `<p>${esc(filled.number)}</p>` : filled.undated ? "" : `<p>Through ${esc(daySaid(filled.as_of))}</p>`}</div></header>`
  + `${joined(filled.blocks).map(part).join("")}</td></tr></tbody></table></article>`;

export function documentsScreen(list, { back = "#business", backTo = "Back", name = "", notes = [], more = "" } = {}) {
  const shop = list.length > 0 && list.every((d) => d.reader === "shop"), head = shop ? "Before you print" : "Before they go";
  return `<div class="dc"><p class="om-back"><a href="${esc(back)}">← ${esc(backTo)}</a></p><div class="dc-desk">`
    + `<div class="dc-stack" data-doc="${esc(name)}">${list.map(paper).join("")}</div>`
    + `<aside class="ws-card dc-side" aria-label="${head}"><header class="ws-card-h"><h2 class="ws-label">${head}</h2></header><div class="dc-side-b">${notes.length ? `<ul class="dc-notes">${notes.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}`
    + `<button type="button" class="ws-btn ws-btn-1" data-doc-print>Print or save as PDF</button><p>${shop ? "Print them for the shop." : "Hubris sends them to no one. You print them, or save them and send them yourself."}</p>${more}</div></aside></div></div>`;
}

export function documentScreen(filled, { back = "#business", backSaid = null, source = null, more = "" } = {}) {
  const notes = filled.notes.length ? `<ul class="dc-notes">${filled.notes.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : "<p>Nothing to fix in what Hubris read.</p>";
  const typed = filled.blocks.some((b) => b.block === "blank") ? '<p>Press a dotted box to type in it. What you type prints, and is not kept.</p>' : "";
  const shop = filled.reader === "shop", head = shop ? "Before you print" : "Before it goes";
  return `<div class="dc">${back == null ? "" : `<p class="om-back"><a href="${esc(back)}">← ${esc(backSaid ?? (filled.thing ? "Back" : "Poneglyph"))}</a></p>`}<div class="dc-desk">`
    + paper(filled)
    + `<aside class="ws-card dc-side" aria-label="${head}"><header class="ws-card-h"><h2 class="ws-label">${head}</h2></header><div class="dc-side-b">${notes}${typed}`
    + `<button type="button" class="ws-btn ws-btn-1" data-doc-print>Print or save as PDF</button>${filled.thing ? `<div class="dc-share"><button type="button" class="ws-btn" data-doc-share="${esc(messageOf(filled))}">Share as a message</button><p>Its words and figures as text, sent from your own phone.</p></div>` : ""}${more}<p>${shop ? "Print it for the shop." : "Hubris sends it to no one. You print it, or save it and send it yourself."}</p>`
    + `<h3 class="ws-label">Where this comes from</h3><p>${esc(from(filled, source))}</p></div></aside></div></div>`;
}
