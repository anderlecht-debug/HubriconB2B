#!/usr/bin/env node
/**
 * The working piece of the product on Poneglyph's and Hermes's pages (BRAND.md v12). Nothing here is drawn or typed: each is what
 * the product's own code answers on the proving ground's invented company, worked out here and written as HTML.
 *
 *   Poneglyph   one customer, and what it links to, down to the lines of the file     lib/ontology.js
 *   Hermes      a question, and what the connector hands the owner's assistant        lib/mcp/objects.js
 *
 *   node scripts/platform-art/live.mjs        writes drawn/live-*.html (about 5 seconds); then product_pages.py and
 *                                             build-pages.mjs put them on the pages
 *
 * scripts/live.test.mjs asks the product again and fails when a page shows a row it no longer gives.
 */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { COMPANIES } from "../trial/companies.mjs";
import { runTrial } from "../trial/trial.mjs";
import { THINGS, linksOf, ontologyOf, propertiesOf } from "../../lib/ontology.js";
import { objects } from "../../lib/mcp/objects.js";
import { propSaid } from "../../lib/tool.js";
import { shown } from "../../lib/tool_page.js";
import { MARK } from "../site-blocks.mjs";

const OUT = fileURLToPath(new URL("drawn/", import.meta.url));
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const n = (x) => x.toLocaleString("en-US");

/** The invented company's files, as the signed-in product holds them twelve days in. */
export async function companyInputs() {
  const t = await runTrial({ company: COMPANIES.ashgrove, months: 0, days: 12 });
  return t.live.store.inputs("trial");
}

// ---- Poneglyph ----------------------------------------------------------------------------------------------------
const PROPS = {
  customer: ["number", "orders", "last_order", "usual_gap_days", "days_to_pay", "open_usd"],
  order: ["date", "total_usd", "lines", "units", "due", "open"],
  order_line: ["order", "item", "qty", "unit_price_usd", "amount_usd"],
  item: ["code", "accounts", "last_sold", "last_price_usd", "last_cost_usd", "margin_pct"],
  price: ["unit_price_usd", "from", "to", "times", "current"],
  payment: ["order", "paid", "amount_usd", "days_to_pay", "days_after_due"],
  supplier: ["items", "bills", "spend_usd", "last_bill"],
  supplier_bill: ["date", "item", "qty", "unit_cost_usd", "amount_usd"],
};
const newest = (xs, by) => [...xs].sort((a, b) => (a[by] < b[by] ? 1 : -1))[0];
const cellSaid = (v, f) => f?.unit === "$" && typeof v === "number"
  ? `$${v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  : shown(v, { unit: f?.unit, type: f?.type });

export function explore(inputs) {
  const ont = ontologyOf(inputs), customer = newest(ont.things("customer"), "spend_usd");
  const order = newest(ont.linked(customer, "places"), "date");
  const line = newest(ont.linked(order, "has_line"), "amount_usd");
  const item = ont.linked(line, "line_item")[0], supplier = ont.linked(item, "bought_from")[0];
  const picked = { customer, order, order_line: line, item, price: ont.linked(customer, "pays").find((p) => p.current && p.code === item.code),
    payment: newest(ont.linked(customer, "paid"), "paid"), supplier, supplier_bill: newest(ont.linked(supplier, "sent").filter((b) => b.code === item.code), "date") };
  return Object.entries(picked).map(([kind, x]) => {
    const fields = propertiesOf(kind), src = ont.source(x);
    return { kind, name: THINGS[kind].name, plural: THINGS[kind].plural, count: ont.things(kind).length, key: x._key, title: x._title,
      props: PROPS[kind].map((p) => [cap(propSaid(p)), cellSaid(x[p], fields[p])]),
      links: linksOf(kind).filter((l) => picked[l.to]).map((l) => { const to = ont.linked(x, l.link); return { says: l.says, to: l.to, many: to.length, reaches: to.some((y) => y._key === picked[l.to]._key) }; }).filter((l) => l.reaches),
      file: src.file, of: src.of ?? src.lines.length, lines: src.lines.slice(-3).reverse() };
  });
}

// ---- Hermes -------------------------------------------------------------------------------------------------------
/** A question an owner puts to their own assistant, the call the assistant makes, and the columns shown here. */
export const ASKED = [
  ["What are my last five orders, and who are they for?", { kind: "order", sort: { by: "date", dir: "desc" }, limit: 5 }, ["account", "order", "total_usd", "date"]],
  ["What does Calloway Precision pay me for each item?", { kind: "customer", q: "Calloway Precision", walk: ["pays"], where: [{ property: "current", op: "=", value: true }], sort: { by: "unit_price_usd", dir: "desc" }, limit: 5 }, ["item", "unit_price_usd", "from"]],
  ["Who are my biggest customers?", { kind: "customer", sort: { by: "spend_usd", dir: "desc" }, limit: 5 }, ["account", "spend_usd", "orders", "last_order"]],
];
export async function answers(inputs) {
  const KIND = { rows: "invoices", bills: "bills", sheet: "stock_count", pos: "purchase_orders", setup: "setup" };
  const held = Object.entries(KIND).filter(([k]) => inputs[k]).map(([k, kind]) => ({ kind, name: kind === "invoices" ? inputs.files?.invoices ?? "sales.csv" : null, rows: inputs[k] }));
  const ctx = { hubris: async () => ({ inputs: held }), // read on the day its files end, so the page says the same every day
    now: () => new Date(`${ontologyOf(inputs).asOf}T17:00:00Z`) };
  return Promise.all(ASKED.map(async ([words, args, cols]) => {
    const { data } = await objects(ctx, args), kind = args.walk ? "price" : args.kind, fields = propertiesOf(kind);
    return { words, total: data.total, kind: THINGS[kind].plural.toLowerCase(), cols: cols.map((c) => [cap(propSaid(c)), fields[c].type === "number"]), rows: data.objects.map((o) => cols.map((c) => cellSaid(o[c], fields[c]))) };
  }));
}

// ---- The pages' pieces, as HTML -----------------------------------------------------------------------------------
/** Tabs over panes (assets/enterprise.js, "the working pieces"). Without the script every pane is on the page. */
const tab = (id, i, inner, cls = "", more = "") => `<button type="button" role="tab" id="${id}-t${i}" aria-controls="${id}-p${i}" aria-selected="${i === 0}"${i ? ' tabindex="-1"' : ""} class="${cls}"${more}>${inner}</button>`;
const pane = (id, i, inner) => `<div role="tabpanel" id="${id}-p${i}" aria-labelledby="${id}-t${i}" class="lv-pane${i ? "" : " is-on"}">${inner}</div>`;
const frame = (kind, label, inner, who = "Ashgrove Industrial Supply", note = "An invented company") => `<figure class="lv lv-${kind}" data-lv="${kind}" aria-label="${label}">
<div class="lv-bar">${MARK}<b>${who}</b><span>${note}</span></div>
${inner}
</figure>`;

/** Where each kind sits on the map, in hundredths of its width and height, and the line that joins each pair. */
const AT = { customer: [14, 26], order: [38, 14], payment: [14, 78], price: [38, 62], order_line: [63, 26], item: [63, 74], supplier: [87, 42], supplier_bill: [87, 86] };
const WALK = ["customer", "order", "order_line", "item", "supplier", "supplier_bill"];
export function exploreHtml(xs) {
  const at = Object.fromEntries(xs.map((x, i) => [x.kind, i])), by = (k) => xs[at[k]], id = "pg";
  const pairs = [...new Set(xs.flatMap((x) => x.links.map((l) => [x.kind, l.to].sort().join("|"))))].map((p) => p.split("|"));
  const said = (a, b) => by(a).links.find((l) => l.to === b)?.says ?? "";
  const lines = pairs.map(([a, b]) => `<line data-a="${at[a]}" data-b="${at[b]}" x1="${AT[a][0]}" y1="${AT[a][1]}" x2="${AT[b][0]}" y2="${AT[b][1]}"/>`).join("");
  const verbs = pairs.map(([a, b]) => `<span class="lv-verb" data-a="${at[a]}" data-b="${at[b]}" data-sa="${esc(said(a, b))}" data-sb="${esc(said(b, a))}" style="--x:${(AT[a][0] + AT[b][0]) / 2};--y:${(AT[a][1] + AT[b][1]) / 2}"></span>`).join("");
  const nodes = xs.map((x, i) => tab(id, i, `<b>${esc(x.plural)}</b><i>${n(x.count)}</i>`, "lv-node", ` style="--x:${AT[x.kind][0]};--y:${AT[x.kind][1]}"`)).join("");
  const body = xs.map((x, i) => pane(id, i, `
<div class="lv-head"><span class="lv-tile" aria-hidden="true">${esc(x.name[0])}</span><div><h3>${esc(x.title)}</h3><p>${esc(x.name)}</p></div></div>
<dl class="lv-props">${x.props.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${v}</dd></div>`).join("")}</dl>
<ul class="lv-links">${x.links.map((l) => `<li><button type="button" data-to="${at[l.to]}"><span>${esc(cap(l.says))}</span><b>${esc(l.many === 1 ? by(l.to).name : by(l.to).plural)}</b><i>${n(l.many)}</i></button></li>`).join("")}</ul>
<div class="lv-src"><p>From your file <b>${esc(x.file)}</b></p><div class="lv-scroll" tabindex="0" role="region" aria-label="Lines of ${esc(x.file)}"><table><thead><tr><th>Line</th><th>Item</th><th class="n">Qty</th><th class="n">Each</th></tr></thead><tbody>${x.lines.map((r) => `<tr><td>${n(r.line)}</td><td>${esc(r.what ?? r.item ?? "")}</td><td class="n">${n(r.qty ?? 0)}</td><td class="n">${cellSaid(r.unit_usd ?? r.unit_cost_usd ?? r.cost_usd, { unit: "$" })}</td></tr>`).join("")}</tbody></table></div></div>`)).join("\n");
  return frame("map", "Poneglyph on an invented company: open a customer and follow it to the supplier&#39;s bill", `<div class="lv-map-g">
<div class="lv-graph"><div class="lv-stage" role="tablist" aria-label="Your business"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${lines}</svg>${verbs}${nodes}</div>
<button type="button" class="lv-walk" data-walk="${WALK.map((k) => at[k]).join(",")}">Follow one sale to the supplier&#39;s bill</button></div>
<div class="lv-panes">${body}</div></div>`);
}

export function answersHtml(xs) {
  const id = "hm";
  return frame("ask", "Hermes on an invented company: ask a question and see what it reads", `<div class="lv-ask-q" role="tablist" aria-label="Questions">${xs.map((x, i) => tab(id, i, esc(x.words), "lv-q")).join("")}</div>
<div class="lv-panes">${xs.map((x, i) => pane(id, i, `
<p class="lv-you">${esc(x.words)}</p>
<div class="lv-read"><p class="lv-k">Hermes reads ${n(x.total)} ${esc(x.kind)} from your map</p>
<div class="lv-scroll" tabindex="0" role="region" aria-label="What Hermes reads"><table><thead><tr>${x.cols.map(([c, num]) => `<th${num ? ' class="n"' : ""}>${esc(c)}</th>`).join("")}</tr></thead><tbody>${x.rows.map((r) => `<tr>${r.map((v, j) => `<td${x.cols[j][1] ? ' class="n"' : ""}>${v}</td>`).join("")}</tr>`).join("")}</tbody></table></div>
<p class="lv-more">${x.total > x.rows.length ? `First ${n(x.rows.length)} shown. ` : ""}Your assistant puts it in words.</p></div>`)).join("\n")}</div>`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const inputs = await companyInputs();
  const d = { explore: explore(inputs), answers: await answers(inputs) };
  if (process.argv.includes("--data")) console.log(JSON.stringify(d, null, 1));
  else for (const [k, html] of [["explore", exploreHtml], ["answers", answersHtml]]) writeFileSync(path.join(OUT, `live-${k}.html`), html(d[k]) + "\n");
}
