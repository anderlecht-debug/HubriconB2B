/**
 * A filled document (lib/document.js fillDocument) drawn as the page that prints: black on white, the owner's own
 * business at the top and Hubricon nowhere on it. Beside it, on screen only, what to know before it goes and the lines
 * of the owner's own file it rests on.
 *
 *   documentScreen(filled, { back, source })   the screen's HTML; source: ont.source of the thing it is about
 *   messageOf(filled)                          the same document as words, for a phone's own share sheet
 *
 * What the owner types into a blank stays on the page in front of them until they leave it: it is printed, not kept.
 * Pure: strings in, a string out.
 */
import { propSaid } from "./tool.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const MONTH = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const daySaid = (iso) => (/^\d{4}-\d{2}-\d{2}$/.test(iso ?? "") ? `${MONTH[+iso.slice(5, 7) - 1]} ${+iso.slice(8, 10)}, ${iso.slice(0, 4)}` : String(iso ?? ""));
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const num = (c) => (c.type === "number" ? ' class="ws-num"' : "");

/** A value as a page prints it: money to the cent, and past it where a price each runs past it ($0.0425 a bolt). */
export function printed(v, { type = null, unit = null } = {}) {
  if (v == null || v === "") return "";
  if (typeof v === "boolean") return v ? "Yes" : "No";
  if (type === "date") return daySaid(v);
  if (typeof v !== "number") return String(v);
  if (unit === "$") return `${v < 0 ? "-" : ""}$${Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 6 })}`;
  return `${v.toLocaleString("en-US", { maximumFractionDigits: 10 })}${unit === "%" ? "%" : unit === "days" ? (v === 1 ? " day" : " days") : ""}`;
}

/** Words this long get a line of their own where a phone stacks a row (assets/owner.css .dc-w). */
const WIDE = 14;
/** One cell: on a phone its row is stacked, so it carries its column's name, and says when it needs the whole width. */
const cell = (c, v, wide, gap) => {
  const cls = c.type === "number" ? "ws-num" : wide ? "dc-w" : "";
  return `<td${cls ? ` class="${cls}"` : ""} data-l="${esc(c.label)}">${v == null || v === "" ? gap(c) : esc(printed(v, c))}</td>`;
};
const table = (cols, rows, gap) => { const wide = cols.map((c, i) => rows.some((r) => printed(r[i], c).length > WIDE)); return `<div class="dc-wide"><table class="dc-table"><thead><tr>${cols.map((c) => `<th scope="col"${num(c)}>${esc(c.label)}</th>`).join("")}</tr></thead>`
  + `<tbody>${rows.map((r) => `<tr>${r.map((v, i) => cell(cols[i], v, wide[i], gap)).join("")}</tr>`).join("")}</tbody></table></div>`; };

const blank = (label, hint) => `<span class="dc-slot" contenteditable="plaintext-only" role="textbox" aria-label="${esc(label)}" data-hint="${esc(hint)}" data-doc-slot></span>`;

function list(b) {
  if (b.waits) return `<section class="dc-part"><h3>${esc(b.name)}</h3><p>This fills once Hubris has your ${esc(b.waits)}.</p></section>`;
  const figures = b.figures.length ? `<dl class="dc-figures">${b.figures.map((f) => `<div><dt>${esc(f.label)}</dt><dd>${f.value == null ? "None" : esc(printed(f.value, { unit: f.unit }))}</dd></div>`).join("")}</dl>` : "";
  const tables = b.tables.map((t) => {
    if (!t.rows.length) return "<p>None.</p>";
    const cols = t.columns.map((c) => ({ ...c, label: cap(propSaid(c.property)) }));
    return table(cols, t.rows, () => "") + (t.total > t.rows.length ? `<p class="dc-more">The first ${t.rows.length} of ${t.total.toLocaleString("en-US")}.</p>` : "");
  }).join("");
  return `<section class="dc-part"><h3>${esc(b.name)}</h3>${figures}${tables}</section>`;
}

function part(b) {
  if (b.block === "facts") return `<dl class="dc-facts">${b.facts.map((f) => `<div><dt>${esc(f.label)}</dt><dd>${esc(printed(f.value, f))}</dd></div>`).join("")}</dl>`;
  if (b.block === "lines") return table(b.columns, b.rows, (c) => (c.must ? blank(c.label, "write it in") : ""));
  if (b.block === "total") return `<p class="dc-total"><span>${esc(b.label)}</span> <b>${b.value == null ? blank(b.label, "write it in") : esc(printed(b.value, b))}</b></p>`;
  if (b.block === "blank") return `<p class="dc-blank${b.ruled ? " is-ruled" : ""}"><span class="dc-k">${esc(b.label)}</span> ${blank(b.label, b.hint)}</p>`;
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
    else if (b.block === "blank") out.push(`${b.label}: {{slot ${n++}}}`);
  }
  return out.join("\n");
}

/** Where the document's own thing comes from, in one line. */
function from(filled, source) {
  if (!filled.thing) return `Your files, through ${daySaid(filled.as_of)}.`;
  if (source?.file === "entered in Hubris") return `Entered in Hubris${source.day ? ` on ${daySaid(source.day)}` : ""}.`;
  const lines = (source?.lines ?? []).map((l) => l.line);
  return source?.file ? `${cap(source.file)}${lines.length ? `, ${lines.length === 1 ? "line" : "lines"} ${lines.join(", ")}${source.of > lines.length ? ` and ${source.of - lines.length} more` : ""}` : ""}.` : "Your files.";
}

export function documentScreen(filled, { back = "#business", source = null } = {}) {
  const who = filled.thing?.account ?? null;
  // the name the browser gives the saved PDF
  const file = [filled.document, filled.number, who ?? filled.as_of].filter(Boolean).join(" ");
  const notes = filled.notes.length ? `<ul class="dc-notes">${filled.notes.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : "<p>Nothing to fix in what Hubris read.</p>";
  const typed = filled.blocks.some((b) => b.block === "blank") ? '<p>Press a dotted box to type in it. What you type prints, and is not kept.</p>' : "";
  return `<div class="dc"><p class="om-back"><a href="${esc(back)}">← ${filled.thing ? "Back" : "Your business"}</a></p><div class="dc-desk">`
    + `<article class="dc-paper" data-doc="${esc(file)}" aria-label="${esc(filled.title)}"><table class="dc-frame" role="presentation"><thead><tr><td></td></tr></thead><tfoot><tr><td>${esc([filled.title, filled.number].filter(Boolean).join(" "))}</td></tr></tfoot><tbody><tr><td>`
    + `<header class="dc-head"><p class="dc-biz">${esc(filled.business)}</p><div><h1>${esc(filled.title)}</h1>${filled.number ? `<p>${esc(filled.number)}</p>` : `<p>Through ${esc(daySaid(filled.as_of))}</p>`}</div></header>`
    + `${filled.blocks.map(part).join("")}</td></tr></tbody></table></article>`
    + `<aside class="ws-card dc-side" aria-label="Before it goes"><header class="ws-card-h"><h2 class="ws-label">Before it goes</h2></header><div class="dc-side-b">${notes}${typed}`
    + `<button type="button" class="ws-btn ws-btn-1" data-doc-print>Print or save as PDF</button>${filled.thing ? `<div class="dc-share"><button type="button" class="ws-btn" data-doc-share="${esc(messageOf(filled))}">Share as a message</button><p>Its words and figures as text, sent from your own phone.</p></div>` : ""}<p>Hubris sends it to no one. You print it, or save it and send it yourself.</p>`
    + `<h3 class="ws-label">Where this comes from</h3><p>${esc(from(filled, source))}</p></div></aside></div></div>`;
}
