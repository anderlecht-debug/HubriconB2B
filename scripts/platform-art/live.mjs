#!/usr/bin/env node
/**
 * The working piece of the product on each system's page (BRAND.md v12). Nothing here is drawn or typed: each is what
 * the product's own code answers on the proving ground's invented company, worked out here and written as HTML.
 *
 *   Poneglyph   one customer, and what it links to, down to the lines of the file     lib/ontology.js
 *   Hubris      an owner's sentence, and the list built from it                       lib/owner_gaps.js, lib/own_propose.js
 *   Hermes      a question, and what the connector hands the owner's assistant        lib/mcp/objects.js
 *   Argo        two changes to a shared part, checked on four invented businesses     scripts/argo.mjs, on a copy
 *
 *   node scripts/platform-art/live.mjs        writes drawn/live-*.html (about 5 seconds); then product_pages.py and
 *                                             build-pages.mjs put them on the pages
 *
 * scripts/live.test.mjs asks the product again and fails when a page shows a row it no longer gives.
 */
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { COMPANIES } from "../trial/companies.mjs";
import { runTrial } from "../trial/trial.mjs";
import { THINGS, linksOf, ontologyOf, propertiesOf } from "../../lib/ontology.js";
import { sayGap } from "../../lib/owner_gaps.js";
import { proposeForGaps } from "../../lib/own_propose.js";
import { objects } from "../../lib/mcp/objects.js";
import { propSaid } from "../../lib/tool.js";
import { shown } from "../../lib/tool_page.js";
import { MARK } from "../site-blocks.mjs";

const root = fileURLToPath(new URL("../../", import.meta.url)), OUT = fileURLToPath(new URL("drawn/", import.meta.url));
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

// ---- Hubris -------------------------------------------------------------------------------------------------------
/** What an owner says, in the proving ground's words (scripts/trial/gaps.mjs), and a short name for its tab. */
export const SAID = [
  ["Who went quiet", "I keep a spreadsheet of who hasn't ordered lately"],
  ["Supplier rises", "Norden put fasteners up again and I only saw it when the bill came. Which suppliers went up on me, and on what?"],
  ["One item", "Tell me when a shop stops buying cutting fluid before they're gone for good."],
  ["Who should buy", "Every machine shop I sell to uses carbide inserts. Which ones aren't buying them from me?"],
];
export function built(inputs) {
  const asOf = inputs.rows.reduce((m, r) => (r.when > m ? r.when : m), "");
  return SAID.map(([tab, words]) => {
    const gaps = sayGap([], words, `${asOf}T12:00:00Z`).list;
    const [p] = proposeForGaps({ inputs, asOf, gaps });
    return { tab, words, name: p?.name, how: p?.said, when: p?.when, total: p?.total ?? 0, rows: (p?.rows ?? []).map((r) => ({ who: r.who, says: r.says })) };
  });
}

// ---- Hermes -------------------------------------------------------------------------------------------------------
/** A question an owner puts to their own assistant, the call the assistant makes, and the columns shown here. */
export const ASKED = [
  ["Who is late paying me, and by how long?", { kind: "order", where: [{ property: "open", op: "=", value: true }, { property: "days_past_due", op: ">", value: 0 }], sort: { by: "days_past_due", dir: "desc" }, limit: 5 }, ["account", "order", "total_usd", "days_past_due"]],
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

// ---- Argo --------------------------------------------------------------------------------------------------------
const LATE = "Math.max(0, dayNo(endPaid) - dayNo(o.due))";
/** Two changes to the shared rule for how many days late an invoice is: one says the same thing another way, one doesn't. */
export const CHANGES = [
  ["same", "Write the late-invoice rule a shorter way", LATE, "(endPaid > o.due ? dayNo(endPaid) - dayNo(o.due) : 0)"],
  ["moves", "Count the day an invoice is due as a day late", LATE, "Math.max(0, dayNo(endPaid) - dayNo(o.due) + 1)"],
];
const TRADE = { food: "Food distributor", metals: "Metals supplier", packaging: "Packaging maker", fabrication: "Fabrication shop" };
/** Argo's own check (scripts/argo.mjs), run on a copy of the product with the change made. */
export function checked() {
  return CHANGES.map(([id, change, from, to]) => {
    const dir = mkdtempSync(path.join(tmpdir(), "argo-"));
    try {
      for (const d of ["lib", "data", "scripts"]) cpSync(path.join(root, d), path.join(dir, d), { recursive: true });
      cpSync(path.join(root, "package.json"), path.join(dir, "package.json"));
      const file = path.join(dir, "lib/model.js"), was = readFileSync(file, "utf8");
      if (was.split(from).length !== 2) throw new Error(`the rule Argo's piece changes is not in lib/model.js once: ${from}`);
      writeFileSync(file, was.replace(from, to));
      const out = execFileSync(process.execPath, ["-e", `
        const { COMPANIES, companyOf, readRecord, toolsFor } = await import(${JSON.stringify(path.join(dir, "scripts/argo.mjs"))});
        const { releaseCheck } = await import(${JSON.stringify(path.join(dir, "lib/argo.js"))});
        const { runTool } = await import(${JSON.stringify(path.join(dir, "lib/tool.js"))});
        const rec = readRecord(), found = [], first = {};
        for (const t of COMPANIES) { const c = companyOf(t); for (const f of releaseCheck(toolsFor(rec.tools, c.item), rec.shown[t], c.ont)) found.push({ trade: t, ...f });
          const b = runTool(rec.tools.late_invoices, c.ont).blocks.find((x) => x.block === "table"), at = b.columns.findIndex((x) => x.property === "days_past_due"); first[t] = [b.rows[0].title, b.rows[0].values[at]]; }
        console.log(JSON.stringify({ found, first, names: Object.fromEntries(Object.entries(rec.tools).map(([k, x]) => [k, x.name])) }));`], { encoding: "utf8", maxBuffer: 1e8 });
      const { found, first, names } = JSON.parse(out), moved = found.filter((f) => f.state !== "same");
      return { id, change, first: Object.entries(first).map(([t, [order, days]]) => ({ trade: TRADE[t], order, days })), ran: found.length, moved: moved.length,
        // a list about one item is kept once for each business's own item ("item_lapsed@FRY35"): one row here
        lists: [...new Set(Object.keys(names).map((k) => k.split("@")[0]))].map((tool) => ({ name: names[tool] ?? names[Object.keys(names).find((k) => k.startsWith(`${tool}@`))],
          held: Object.keys(TRADE).map((t) => moved.some((f) => f.tool.split("@")[0] === tool && f.trade === t)) })) };
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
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

/** A row's line, short of its yearly estimate, what a rise has cost so far and its list of item names: the page has room for one line. */
const short = (says) => says.replace(/ \(up [\d.]+%\)\. You've paid .*$/, ".").replace(/ About \$.*$/, "").replace(/ \([^)]*\)\.$/, ".");
/**
 * Words on a page that the product has since put another way, kept until Hagen says yes to the new ones: [the product's, the page's].
 * No figure is ever held here, and scripts/live.test.mjs fails once the product no longer says the first.
 */
export const WAITS = [["what you have paid the most extra for since first", "what costs you the most first"]];
const asOnPage = (how) => WAITS.reduce((s, [now, was]) => s.replace(now, was), how);
export function builtHtml(xs) {
  const id = "hb";
  return frame("built", "Hubris on an invented company: say what is missing and see the list built from it", `<div class="lv-two">
<div class="lv-side"><p class="lv-k">What you said was missing</p><div role="tablist" aria-orientation="vertical" aria-label="What an owner might say">${xs.map((x, i) => tab(id, i, `<span>&ldquo;${esc(x.words)}&rdquo;</span>`, "lv-said")).join("")}</div></div>
<div class="lv-panes">${xs.map((x, i) => pane(id, i, `
<div class="lv-head"><div><p class="lv-tag">Built</p><h3>${esc(x.name)}</h3><p>${esc(asOnPage(x.how))}</p></div><button type="button" class="lv-keep" aria-pressed="false" data-keep="${esc(x.name)}"><span>Keep it</span></button></div>
<p class="lv-k">${n(x.total)} on it now</p>
<ul class="lv-rows">${x.rows.slice(0, 5).map((r) => `<li><b>${esc(r.who)}</b><span>${esc(short(r.says))}</span></li>`).join("")}</ul>${x.total > 5 ? `
<p class="lv-more">And ${n(x.total - Math.min(5, x.rows.length))} more.</p>` : ""}`)).join("\n")}</div></div>
<div class="lv-today" aria-live="polite"><b>Your Today</b><span data-kept data-none="Keep a list and it is worked out again on every file you send.">Keep a list and it is worked out again on every file you send.</span></div>`);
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

const STEPS = ["Tested", "Previewed", "Released"];
export function checkedHtml(xs) {
  const id = "ar", trades = xs[0].first.map((f) => f.trade), was = xs.find((x) => x.moved === 0).first;
  return frame("check", "Argo on invented businesses: pick a change and see which lists it would move", `<div class="lv-pick" role="tablist" aria-label="A change to a shared part">${xs.map((x, i) => tab(id, i, `<small>Change to the late-invoice rule</small>${esc(x.change)}`, "lv-change")).join("")}</div>
<div class="lv-panes">${xs.map((x, i) => pane(id, i, `
<ol class="lv-steps${x.moved ? " is-held" : ""}">${STEPS.map((s, k) => `<li${k ? "" : ' class="is-on"'}>${s}<b>${k ? (x.moved ? "Not reached" : k === 1 ? "Next" : "On a person&#39;s yes") : x.moved ? "Held here" : "Passed"}</b></li>`).join("")}</ol>
<div class="lv-check-g"><div class="lv-scroll" tabindex="0" role="region" aria-label="Every list run again"><table class="lv-grid"><thead><tr><th>${n(x.ran)} runs</th>${trades.map((t) => `<th><span>${esc(t)}</span></th>`).join("")}</tr></thead><tbody>${x.lists.map((l) => `<tr><td>${esc(l.name)}</td>${l.held.map((h) => `<td>${h ? '<b class="is-moved">Moved</b>' : '<i>Same</i>'}</td>`).join("")}</tr>`).join("")}</tbody></table></div>
<div class="lv-why">${x.moved ? `<h3>Held. ${n(x.moved)} lists would show something else.</h3><p>The oldest late invoice in each business, before and after:</p><table><thead><tr><th>Invoice</th><th class="n">Was</th><th class="n">Would be</th></tr></thead><tbody>${x.first.map((f, j) => `<tr><td>${esc(f.trade)}, ${esc(f.order)}</td><td class="n">${n(was[j].days)} days</td><td class="n"><b>${n(f.days)} days</b></td></tr>`).join("")}</tbody></table><p>It goes no further until someone has looked at what moved and said it was meant.</p>` : `<h3>Nothing moved.</h3><p>Every list shows what it showed before, row for row. The change goes on to a preview, then waits for a person&#39;s yes.</p>`}</div></div>`)).join("\n")}</div>`, "Argo", "Run on four invented businesses");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const inputs = await companyInputs();
  const d = { explore: explore(inputs), built: built(inputs), answers: await answers(inputs), checked: checked() };
  if (process.argv.includes("--data")) console.log(JSON.stringify(d, null, 1));
  else for (const [k, html] of [["explore", exploreHtml], ["built", builtHtml], ["answers", answersHtml], ["checked", checkedHtml]]) writeFileSync(path.join(OUT, `live-${k}.html`), html(d[k]) + "\n");
}
