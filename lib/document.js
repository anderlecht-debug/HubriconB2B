/**
 * A document Hubris fills from the map (lib/ontology.js; docs/build/DOCUMENTS.md): a quote, a packing list, a report.
 * A tool (lib/tool.js) is a screen the owner works from; a document is a page they print or send themselves. Like a
 * tool it is data, never code, checked against the map, so every business runs the same parts:
 *
 *   { name, title, of?: kind, reader: "customer" | "shop" | "owner", blocks: [block] }
 *
 * of: the kind of thing the document is about (a quote, an order); left out, it is about the whole business.
 * reader: who it is written for. A customer's document may print only what OUTSIDE lists, and may only walk links
 * between those kinds, so no cost, margin or supplier can reach a page that leaves the business; and when it is filled,
 * whatever a link reaches that is another customer's (two customers can share an invoice number) is left off. The shop's
 * (a job sheet) may print only what SHOP lists: it lies on a bench, so no price and no cost.
 *
 * Every block is one of:
 *   facts   { show: [{ property, label }] }     the thing's own properties, each on a line
 *   lines   { path, show: [{ property, label, must?, or? }], goods?, bare? }   a table of what a path of links reaches (no links:
 *                                               the thing itself). must: a gap in it is said, not left out; goods:
 *                                               credits are left off, and how many is said; or: the property read where this
 *                                               one is empty; bare: what to show of the thing itself when the path
 *                                               reaches nothing (a quote logged with a total and no lines); only: a yes/no
 *                                               property that must be yes (open invoices); times: in show, the thing's own
 *                                               number this one is multiplied by (a job's quantity); owed: in show, days late
 *                                               beside what is owed (that number): empty when not late, or nothing is owed
 *                                               (a credit); quiet: left off, unsaid, when empty
 *   total   { property, label, added?, late? }  one figure of the thing's own; added: that column of the lines above, added up;
 *                                               late: only the lines with days in that owed column, and no total with none
 *   blank   { label, hint, ruled?, tall? }      what no file carries, for the owner to type; ruled: prints as a line to
 *                                               write on when left empty, else it is left off; tall: a box to write in
 *   list    { tool, needs? }                    a tool's figures and tables (an owner's document only); needs: the kind
 *                                               of thing it waits for
 *
 *   checkDocument(raw, map)                map: the business's own shape (lib/ontology.js mapShape), for a kind only it has. { document } or { say } (what to fix, in plain words)
 *   fillDocument(document, ont, { key, business })   { document, title, number, business, as_of, thing, blocks, notes }
 *                                          or { say }. notes: what the owner should know before it goes, never printed
 *   DOCUMENTS                              the ones built so far
 *
 * Pure: no clock, no storage, no network. Nothing here sends anything.
 */
import { wordFor } from "./owner_words.js";
import { SHARED } from "./ontology.js";
import { doubtNotes, readsIn } from "./line_names.js";
import { checkTool, runTool } from "./tool.js";
import { recipe } from "./tool_recipes.js";

export const MAX_DOC_BLOCKS = 12;
/** The most lines a document prints. Past it, it is refused: a packing list never leaves lines off in silence. */
export const MAX_DOC_LINES = 500;
export const DOC_BLOCKS = ["facts", "lines", "total", "blank", "list"];

/** What a page that leaves the business may print, by kind of thing. A kind that is not here cannot be reached. */
export const OUTSIDE = {
  customer: ["account", "number", "terms_days"],
  order: ["order", "account", "date", "due", "total_usd", "left_usd", "days_past_due"],
  order_line: ["date", "item", "code", "qty", "unit_price_usd", "amount_usd", "order"],
  quote: ["quote", "account", "date", "item", "what", "total_usd"],
  quote_line: ["quote", "account", "item", "code", "what", "qty", "unit_price_usd", "amount_usd"],
  job: ["job", "account", "item", "what", "qty", "price_usd", "due"],
};
/** What a page for the shop floor may print: what to make, how many, of what and by when. */
export const SHOP = {
  job: ["job", "account", "item", "what", "qty", "due", "order"],
  item: ["item", "code"],
  material: ["item", "qty_per"],
};
const MAY = { customer: OUTSIDE, shop: SHOP };

class Say extends Error {}
const say = (m) => { throw new Say(m); };
const tidy = (s, max) => (typeof s === "string" ? s.replace(/[ \t\r\n]+/g, " ").trim().slice(0, max) : "");
const n = (x) => Number(x).toLocaleString("en-US");

/** A document's spec, checked against the map. { document } or { say }. */
export function checkDocument(raw, map = SHARED) {
  const THINGS = map.kinds, { propertiesOf, linksOf } = map;
  try {
    if (!raw || typeof raw !== "object") say("A document is { name, title, of, reader, blocks }.");
    const name = tidy(raw.name, 60) || say("A document needs a name.");
    const title = tidy(raw.title, 60) || name;
    const outside = Object.hasOwn(MAY, raw.reader ?? "") ? MAY[raw.reader] : raw.reader === "owner" ? null : say("reader is customer, shop or owner."), whose = `a ${raw.reader}'s document`;
    const of = raw.of == null ? null : typeof raw.of === "string" && Object.hasOwn(THINGS, raw.of) ? raw.of : say(`of: "${tidy(String(raw.of), 30)}" is not a kind of thing.`);
    if (outside && !of) say(`A ${raw.reader}'s document is about one thing: name its kind in of.`);
    const mayReach = (kind, where) => (outside && !Object.hasOwn(outside, kind) ? say(`${where}: ${whose} can't carry ${THINGS[kind].plural.toLowerCase()}.`) : kind);
    if (of) mayReach(of, "of");
    const propOf = (kind, x, where) => {
      const p = x?.property;
      if (!kind) say(`${where}: a document about the whole business has no properties of its own; use a list.`);
      if (typeof p !== "string" || !Object.hasOwn(propertiesOf(kind), p)) say(`${where}: ${THINGS[kind].name.toLowerCase()} has no "${tidy(String(p ?? ""), 30)}".`);
      if (outside && !outside[kind].includes(p)) say(`${where}: ${p} stays inside the business; ${whose} can't print it.`);
      const f = propertiesOf(kind)[p];
      const or = x.or == null ? null : propOf(kind, { property: x.or, label: "or" }, where).property;
      return { property: p, label: tidy(x.label, 40) || say(`${where}: ${p} needs a label.`), type: f.type, unit: f.unit ?? null, ...(x.must ? { must: true } : {}), ...(or ? { or } : {}), ...(x.times == null ? {} : { times: numberIn(of, x.times, where) }),
        // its heading says days, so the cell is the bare number
        ...(x.owed == null ? {} : { owed: numberIn(kind, x.owed, where), unit: null }) };
    };
    const numberIn = (kind, p, where) => { const f = propOf(kind, { property: p, label: "times" }, where); return f.type === "number" ? f.property : say(`${where}: ${p} is not a number.`); };
    const showOf = (kind, list, where) => (Array.isArray(list) && list.length && list.length <= 8 ? list : say(`${where}: show is a list of 1 to 8.`)).map((x) => propOf(kind, x, where));
    if (!Array.isArray(raw.blocks) || !raw.blocks.length || raw.blocks.length > MAX_DOC_BLOCKS) say(`A document has 1 to ${MAX_DOC_BLOCKS} blocks.`);
    let above = null; // the last table of lines, for a total added up from it
    const blocks = raw.blocks.map((b, i) => {
      const where = `block ${i + 1}`;
      if (!DOC_BLOCKS.includes(b?.block)) say(`${where}: block is one of ${DOC_BLOCKS.join(", ")}.`);
      if (b.block === "facts") return { block: "facts", show: showOf(of, b.show, where) };
      if (b.block === "total") {
        // added up from the lines above it, so the page's total is the sum of what it prints
        if (b.added) {
          const col = above?.show.find((s) => s.property === b.property && s.type === "number") ?? say(`${where}: there is no column "${tidy(String(b.property), 30)}" above it to add up.`);
          if (b.late != null && !above.show.some((s) => s.property === b.late && s.owed)) say(`${where}: there is no column of days late "${tidy(String(b.late), 30)}" above it.`);
          return { block: "total", kind: above.kind, property: b.property, label: tidy(b.label, 40) || say(`${where}: ${b.property} needs a label.`), type: "number", unit: col.unit, added: true, ...(b.late == null ? {} : { late: b.late }) };
        }
        const t = propOf(of, b, where);
        return t.type === "number" ? { block: "total", ...t } : say(`${where}: a total is a number.`);
      }
      if (b.block === "blank") return { block: "blank", label: tidy(b.label, 40) || say(`${where}: a blank needs a label.`), hint: tidy(b.hint, 120), ruled: b.ruled === true, ...(b.tall ? { tall: true } : {}) };
      if (b.block === "lines") {
        if (!of) say(`${where}: a document about the whole business has no lines of its own; use a list.`);
        const path = b.path ?? [];
        if (!Array.isArray(path) || path.length > 5) say(`${where}: a path is at most 5 links.`);
        let here = of;
        for (const l of path) {
          const next = linksOf(here).find((x) => x.link === l) ?? say(`${where}: from ${THINGS[here].name.toLowerCase()} there is no link "${tidy(String(l), 30)}".`);
          here = mayReach(next.to, where);
        }
        return above = { block: "lines", path: [...path], kind: here, show: showOf(here, b.show, where), goods: b.goods === true, ...(b.only == null ? {} : { only: propertiesOf(here)[b.only]?.type === "yes/no" ? b.only : say(`${where}: only is a yes or no of ${THINGS[here].plural.toLowerCase()}.`) }), ...(b.quiet ? { quiet: true } : {}), ...(b.bare ? { bare: showOf(of, b.bare, where) } : {}) };
      }
      if (outside) say(`${where}: a list can show any part of the business, so ${whose} can't carry one.`);
      const t = checkTool(b.tool);
      if (t.say) say(`${where}: ${t.say}`);
      if (b.needs != null && !Object.hasOwn(THINGS, b.needs)) say(`${where}: needs is a kind of thing.`);
      return { block: "list", tool: t.tool, needs: b.needs ?? null, ...(b.whole ? { whole: true } : {}) };
    });
    return { document: { name, title, of, reader: raw.reader, ...(raw.undated ? { undated: true } : {}), blocks } };
  } catch (e) {
    if (e instanceof Say) return { say: e.message };
    throw e;
  }
}

const empty = (v) => v == null || v === "";

/** A checked document on one business's map, about one thing (key) where its kind is named. */
export function fillDocument(doc, ont, { key = null, business = "" } = {}) {
  const THINGS = ont.kinds, propertiesOf = ont.propertiesOf, x = doc.of ? ont.get(doc.of, key) : null;
  if (doc.of && !x) return { say: `No ${THINGS[doc.of].name.toLowerCase()} "${tidy(String(key ?? ""), 60)}" in your business.` };
  if (!doc.of && !ont.things("customer").length) return { say: "This one fills from your invoices. Send them first." };
  let printed = [];   // the things the last table of lines is made of
  const notes = [], blocks = [], goes = doc.reader === "shop" ? "you print it" : "it goes";
  // the one customer a customer's document is about: anything reached that is not theirs never prints
  const theirs = (r) => doc.reader !== "customer" || (r.account != null && ont.same("customer", r.account) === ont.same("customer", x.account));
  // what of it their AI filled, by the field: named over the paper, each with its value, once (lib/document_page.js)
  const gave = new Map(), give = (r, s, value) => { const p = [s.property, s.or].find((k) => k && r?._ai?.includes(k) && r[k] === value); if (p) gave.set(JSON.stringify([p, value]), { property: p, label: s.label, value, type: s.type, unit: s.unit }); };
  if (!business) notes.push("Your business's name isn't on file, so the top of the page has no name on it.");
  for (const b of doc.blocks) {
    if (b.block === "facts") for (const s of b.show) give(x, s, x[s.property]);
    if (b.block === "facts") blocks.push({ block: "facts", facts: b.show.filter((s) => !empty(x[s.property])).map((s) => ({ ...s, value: x[s.property] })) });
    else if (b.block === "total" && b.added) {
      const { columns = [], rows = [] } = blocks.findLast((y) => y.block === "lines") ?? {}, col = (p) => columns.findIndex((c) => c.property === p), at = col(b.property);
      const counted = b.late ? rows.filter((r) => r[col(b.late)] != null) : rows;
      if (b.late && !counted.length) continue;
      // the credits printed above it come off what is late too (lib/past_due.js), so nobody is told they are behind on more than they owe
      const sum = (xs) => Math.round(xs.reduce((t, v) => t + (Number(v) || 0), 0) * 100) / 100, plain = sum(counted.map((r) => r[at])), off = b.late && b.property === "left_usd" && printed.some((r) => r.left_usd < 0), value = off ? sum(printed.map((r) => r.past_due_usd)) : plain;
      if (b.late && value <= 0) continue;
      blocks.push({ ...b, ...(off ? { label: `${b.label}, credits taken off` } : {}), value });
    } else if (b.block === "total") {
      if (empty(x[b.property])) notes.push(`There is no ${b.label.toLowerCase()} on file for it.`);
      give(x, b, x[b.property]);
      blocks.push({ ...b, value: x[b.property] ?? null });
    } else if (b.block === "blank") blocks.push({ ...b });
    else if (b.block === "lines") {
      const met = b.path.length ? ont.walk({ kind: doc.of, keys: [x._key] }, b.path, { back: true }) : [x], found = b.only ? met.filter((r) => r[b.only] === true) : met;
      if (b.quiet && !found.length) continue;
      if (b.only === "open" && !found.length) return { say: ont.things("order").some((o) => o.open != null) ? `${x._title} has nothing open in your files.${ont.waits ? ` ${ont.waits}` : ""}` : "Hubris can't tell which invoices are paid yet. Send an invoice export with paid dates or balances and this fills." };
      if (b.only === "open") notes.push("What is left to pay is read from your files. A payment they don't show yet is not taken off.", ...(ont.waits ? [ont.waits] : []));
      const bare = b.bare && !found.length, reached = bare ? [x] : found, columns = bare ? b.bare : b.show, all = reached.filter(theirs);
      const read = (r, s) => { const v = (empty(r[s.property]) && s.or ? r[s.or] : r[s.property]) ?? null; if (s.owed) return v > 0 && r[s.owed] > 0 ? v : null; return s.times == null ? v : typeof v === "number" && typeof x[s.times] === "number" ? Math.round(v * x[s.times] * 1e6) / 1e6 : null; };
      if (all.length < reached.length) notes.push(`${n(reached.length - all.length)} ${reached.length - all.length === 1 ? "line is" : "lines are"} left off: another customer has the same number in your files.`);
      if (doc.of === "order" && new Set(all.map((r) => r.date)).size > 1) notes.push("Its lines carry more than one date, so this number may have been used twice. Check the lines before it goes.");
      if (b.goods) notes.push("Hubris reads the lines that carry an amount. If the invoice had one with no amount, write it in.");
      // freight and a fee go on the bill and not in the box; a free sample goes in it
      const rides = (r) => r._is === "charge" || r._is === "deposit", kept = b.goods ? all.filter((r) => !(r.qty < 0) && !(r.amount_usd < 0) && !rides(r)) : all, fees = b.goods ? all.filter(rides).length : 0, credits = all.length - kept.length - fees;
      if (kept.length > MAX_DOC_LINES) return { say: `That one has ${n(kept.length)} lines, more than the ${n(MAX_DOC_LINES)} a page here holds.` };
      if (credits) notes.push(`${n(credits)} ${credits === 1 ? "credit is" : "credits are"} left off: nothing goes in the box for a credit.`);
      if (fees) notes.push(`${n(fees)} ${fees === 1 ? "charge is" : "charges are"} left off: freight and fees go on the invoice.`);
      if (!kept.length) notes.push("There are no lines on it.");
      for (const s of columns.filter((c) => c.must)) {
        const gone = kept.filter((r) => empty(read(r, s))).length;
        if (gone) notes.push(`${n(gone)} of ${n(kept.length)} ${kept.length === 1 ? "line has" : "lines have"} no ${s.label.toLowerCase()} in your files. Write it in before ${goes}.`);
      }
      for (const s of columns.filter((c) => c.owed)) {
        const owing = kept.filter((r) => r[s.owed] > 0), dark = owing.filter((r) => empty(r[s.property])).length;
        if (dark) notes.push(`${n(dark)} of ${n(owing.length)} open ${owing.length === 1 ? "invoice has" : "invoices have"} no due date in your files, so ${dark === 1 ? "it is" : "they are"} not marked late.`);
      }
      // a column nothing fills says nothing, so it is left off, unless a gap in it matters
      const show = columns.filter((s) => s.must || kept.some((r) => !empty(read(r, s))));
      printed = kept;
      for (const r of kept) for (const s of show) if (s.times == null) give(r, s, read(r, s));
      blocks.push({ block: "lines", columns: show, rows: kept.map((r) => show.map((s) => read(r, s))) });
    } else {
      notes.push(...doubtNotes(ont, readsIn({ tool: b.tool })).map((x) => x.text).filter((x) => !notes.includes(x)));
      const r = runTool(b.tool, ont, b.whole ? { whole: true } : {}), counted = JSON.stringify(b.tool).includes('"days_past_due"') ? ont.asOf : null, waits = b.needs && !ont.things(b.needs).length ? THINGS[b.needs].from : null;
      for (const t of r.blocks) if (t.block === "table") for (const y of t.rows) { const on = ont.get(r.of, y.key); if (on?._ai) t.columns.forEach((c, i) => { if (on._ai.includes(c.property) && y.values[i] === on[c.property]) gave.set(JSON.stringify([c.property, on._key]), { property: c.property, label: on._title, value: on[c.property], type: c.type, unit: c.unit }); }); }
      blocks.push({ block: "list", name: r.name, waits, count: r.count, ...(counted ? { counted } : {}), figures: r.blocks.filter((y) => y.block === "figures").flatMap((y) => y.figures),
        tables: r.blocks.filter((y) => y.block === "table").map((t) => ({ columns: t.columns.map((c) => { const said = wordFor(r.of, c.property); return said ? { ...c, label: said } : c; }), total: t.total, rows: t.rows.map((y) => y.values) })) });
    }
  }
  return { document: doc.name, title: doc.title, reader: doc.reader, ...(doc.undated ? { undated: true } : {}), number: x && doc.of !== "customer" ? x[THINGS[doc.of].keyProp ?? Object.keys(propertiesOf(doc.of))[0]] : null,
    business, ...(gave.size ? { ai: [...gave.values()] } : {}), ...(x?._cite && !x._ai && (x._cite.by === "proposal" || (x._cite.by === "action" && (ont.read?.setup?.proposals_kept ?? []).length)) ? { unknown: x._cite.by } : {}), as_of: ont.asOf, thing: x, blocks, notes };
}

// ── the ones built so far ──
const S = (property, label, must = false) => ({ property, label, ...(must ? { must } : {}) });
const P = (property, op, value) => ({ property, op, value });
const recipeTool = (id, inputs) => recipe(id, inputs).tool;

const RAW = {
  quote: {
    name: "Quote", title: "Quote", of: "quote", reader: "customer", blocks: [
      { block: "facts", show: [S("account", "For"), S("date", "Date")] },
      { block: "lines", path: ["quote_has_line"], show: [S("code", "Code"), { ...S("what", "Item"), or: "item" }, S("qty", "Quantity", true), S("unit_price_usd", "Each", true), S("amount_usd", "Amount", true)],
        bare: [S("item", "Item"), S("what", "What it covers"), S("total_usd", "Amount", true)] },
      { block: "total", ...S("total_usd", "Total") },
      { block: "blank", label: "Good until", hint: "the last day this price holds" },
      { block: "blank", label: "Terms", hint: "delivery, payment, anything agreed" },
    ],
  },
  packing_list: {
    name: "Packing list", title: "Packing list", of: "order", reader: "customer", blocks: [
      { block: "facts", show: [S("account", "For"), S("date", "Invoice date")] },
      { block: "blank", label: "Ship to", hint: "the delivery address", ruled: true },
      { block: "lines", path: ["has_line"], goods: true, show: [S("code", "Code"), S("item", "Item"), S("qty", "Quantity", true)] },
      { block: "blank", label: "Packed by", hint: "name and day", ruled: true },
    ],
  },
  statement: {
    name: "Statement", title: "Statement", of: "customer", reader: "customer", blocks: [
      { block: "facts", show: [S("account", "For")] },
      { block: "lines", path: ["places"], only: "open", show: [S("order", "Invoice"), S("date", "Date"), S("due", "Due"), { ...S("days_past_due", "Days late"), owed: "left_usd" }, S("total_usd", "Amount"), S("left_usd", "Left to pay", true)] },
      { block: "total", added: true, late: "days_past_due", ...S("left_usd", "Past due") },
      { block: "total", added: true, ...S("left_usd", "Left to pay") },
    ],
  },
  job_sheet: {
    name: "Job sheet", title: "Job sheet", of: "job", reader: "shop", blocks: [
      { block: "facts", show: [S("account", "For"), S("item", "Item"), S("qty", "How many"), S("due", "Due"), S("order", "Order")] },
      { block: "facts", show: [S("what", "The work")] },
      { block: "lines", path: ["makes", "made_of"], quiet: true, show: [S("item", "Material"), S("qty_per", "For one"), { ...S("qty_per", "For the job", true), times: "qty" }] },
      { block: "blank", label: "Notes", hint: "anything the shop should know", ruled: true, tall: true },
      { block: "blank", label: "Done by", hint: "name and day", ruled: true },
    ],
  },
  price_sheet: {
    name: "New price sheet", title: "Prices", reader: "owner", undated: true, blocks: [
      { block: "list", whole: true, tool: { name: "Your new prices", of: "item", where: [P("list_price_usd", ">", 0)], blocks: [{ id: "rows", block: "table", show: ["code", "item", "list_price_usd"], sort: [{ by: "item", dir: "asc" }] }] } },
    ],
  },
  report: {
    name: "Four-week report", title: "The last four weeks", reader: "owner", blocks: [
      { block: "list", tool: { name: "What went out", of: "order", where: [P("date", ">", "56 days ago")], blocks: [{ id: "figs", block: "figures", figures: [
        { label: "Invoiced, last 4 weeks", measure: { op: "sum", property: "total_usd" }, where: [P("date", ">", "28 days ago")] },
        { label: "The 4 weeks before", measure: { op: "sum", property: "total_usd" }, where: [P("date", "<=", "28 days ago")] },
        { label: "Orders, last 4 weeks", measure: { op: "count" }, where: [P("date", ">", "28 days ago")] },
        { label: "The 4 weeks before", measure: { op: "count" }, where: [P("date", "<=", "28 days ago")] }] }] } },
      { block: "list", tool: { name: "Who bought the most", of: "customer", where: [P("last_4_weeks_usd", ">", 0)],
        blocks: [{ id: "rows", block: "table", show: ["account", "last_4_weeks_usd", "usual_4_weeks_usd", "spend_change_pct"], sort: [{ by: "last_4_weeks_usd", dir: "desc" }], limit: 10 }] } },
      { block: "list", tool: recipeTool("gone_quiet") },
      { block: "list", tool: recipeTool("late_invoices"), needs: "payment" },
      { block: "list", tool: recipeTool("supplier_rises"), needs: "supplier_bill" },
    ],
  },
};

/** Each document built so far, checked: { [id]: document }. */
export const DOCUMENTS = Object.fromEntries(Object.entries(RAW).map(([id, raw]) => {
  const c = checkDocument(raw);
  if (c.say) throw new Error(`the ${id} document: ${c.say}`);
  return [id, c.document];
}));
/** The documents a kind of thing can be printed as (null: the whole business). */
export const documentsOf = (kind = null) => Object.entries(DOCUMENTS).filter(([, d]) => d.of === kind).map(([id, d]) => ({ id, name: d.name }));
