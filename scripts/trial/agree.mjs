/**
 * Does every screen say the same of one customer? What they owe, what of it is past due, the day of their last order, how often they
 * order and whether they have gone quiet (lib/rhythm.js),
 * read off each place an owner meets them and set side by side: their page, search, the printed statement, the past due
 * lists (by customer, by invoice, and in search), Today, the note it has ready for them, the downloads, and the connector their own AI reads through
 * (docs/build/ONTOLOGY.md, "What an order is" and "What is owed").
 *
 *   saysOf(byKind, { asOf }) -> [{ who, owes: { place: dollars }, late: {...}, last: {...}, usual: {...}, longest: {...}, stands: {...}, away: {...} }]
 *   monthsOf(byKind)         -> [{ who: "2026-11", sold: { place: dollars } }]     what was sold each month, wherever months are added up
 *   apart(says, truth?)      -> the ones where two places differ, or differ from truth(who) -> { owes, late, last }
 *
 *   node scripts/trial/agree.mjs [--seeds 911,912]     every invented company, about a minute; exits 1 when any two differ
 *
 * It reads what each place shows and works nothing out itself. Every company in it is invented.
 */
import { fileURLToPath } from "node:url";
import { assemble } from "../../lib/agent_store.js";
import { ask } from "../../lib/ask.js";
import { importBills } from "../../lib/bill_import.js";
import { answersOf, chargesCompany, truthOf } from "../../lib/charges_company.mjs";
import { DOCUMENTS, fillDocument } from "../../lib/document.js";
import { workOf } from "../../lib/gap_work.js";
import { kindOut, listOut } from "../../lib/get_out.js";
import { importInvoices } from "../../lib/importer.js";
import { namesLine } from "../../lib/line_names.js";
import { everyGap } from "../../lib/map_gaps.js";
import { query as mcpQuery } from "../../lib/mcp/data.js";
import { objects } from "../../lib/mcp/objects.js";
import { customersTable } from "../../lib/customers_table.js";
import { asOfOf } from "../../lib/model.js";
import { dayLong } from "../../lib/day_said.js";
import { ontologyOf } from "../../lib/ontology.js";
import { readOwn } from "../../lib/own.js";
import { asksIn } from "../../lib/own_asks.js";
import { targetsOf } from "../../lib/paperwork.js";
import { returnsCompany } from "../../lib/returns_company.mjs";
import { joinedRows } from "../../lib/resolve.js";
import { thingTop } from "../../lib/thing_top.js";
import { gapOn } from "../../lib/today_press.js";
import { propSaid, runTool } from "../../lib/tool.js";
import { STILL, recipe } from "../../lib/tool_recipes.js";
import { accountView } from "../../lib/owner_account.js";
import { treeFrom } from "../../lib/tree_data.js";
import { COMPANIES as TRADES, companyOf } from "../argo.mjs";
import { COMPANIES } from "./companies.mjs";
import { World } from "./world.mjs";

const SEAT = { full: true, costs: true, prices: true };
const plain = (html) => String(html).replace(/<[^>]+>/g, " ").replace(/&#39;|&#x27;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const round = (v) => Math.round((v ?? 0) * 100) / 100, money = (s) => Number(String(s).replace(/[$,]/g, ""));
const MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" "), dayIn = (s) => { const m = /([A-Z][a-z]{2}) (\d{1,2}), (\d{4})/.exec(s ?? ""); return m ? `${m[3]}-${String(MONTHS.indexOf(m[1]) + 1).padStart(2, "0")}-${m[2].padStart(2, "0")}` : null; };
const daysOf = (s) => (/\d/.test(s ?? "") ? Number(/\d+/.exec(s)[0]) : null);
/** A dollar figure said whole over a thousand dollars is right to the dollar. */
const close = (a, b) => (typeof a === "number" && typeof b === "number" ? Math.abs(a - b) <= (Math.abs(a) >= 999 || Math.abs(b) >= 999 ? 0.51 : 0.005) : a === b);

/** today: the day it is read on, where that is later than the files' last day. */
export async function saysOf(byKind, { most = Infinity, today = null } = {}) {
  const inputs = { ...assemble(byKind), ...(today ? { today } : {}) }, asOf = asOfOf(inputs), ont = ontologyOf(inputs, asOf), pays = ont.things("order").some((o) => o.open != null), dues = ont.things("order").some((o) => o.due), ctx = { hubris: async () => ({ inputs: Object.values(byKind) }), now: () => new Date(`${today ?? asOf}T18:00:00Z`) };
  const says = (words) => { const a = ask(words, { inputs, ont, today: today ?? asOf, seat: SEAT }); return { ...a, said: [a.say ?? []].flat().map((p) => (typeof p === "string" ? p : p.t)).join("") }; };
  const byWho = (rows, who, usd) => { const m = new Map(); for (const r of rows) { const k = ont.same("customer", who(r)); m.set(k, round((m.get(k) ?? 0) + usd(r))); } return m; };
  const list = (inputs2) => runTool(recipe("late_invoices", inputs2).tool, ont, { whole: true }).blocks.find((b) => b.block === "table"), at = (t, p) => t.columns.findIndex((c) => c.property === p);
  const customers = kindOut(ont, "customer").tables[0], sheet = new Map(customers.rows.map((r) => [ont.same("customer", r[at(customers, "account")]), r]));
  const late = dues ? { list: list({ by: "customer" }), invoices: list({}) } : null, lateBy = late && byWho(late.list.rows, (r) => r.values[0], (r) => r.values[at(late.list, "late_usd")]), lateIn = late && byWho(late.invoices.rows, (r) => r.values[at(late.invoices, "account")], (r) => r.values[at(late.invoices, "past_due_usd")]);
  const kept = { ...inputs, own: [readOwn({ name: "Who owes you past due", asked: "who owes me past due", every: "day", recipe: "late_invoices", inputs: { by: "customer" } }, { rows: inputs.rows }).own] }, file = dues ? listOut(kept, { tool: "Who owes you past due" }, { seat: SEAT, ont }).tables[0] : null, col = (p) => file.columns.findIndex((c) => c.label.toLowerCase() === propSaid(p).toLowerCase()), lateFile = file && byWho(file.rows, (r) => r[0], (r) => r[col("late_usd")]);
  const whole = dues && pays ? says("who owes us past due") : null, lateSaid = whole?.rows && byWho(whole.rows, (r) => r.title, (r) => r.cells[1]);
  const gaps = everyGap({ inputs, ont }).list, query = async (q) => (await mcpQuery(ctx, { limit: 200, ...q })).data.rows;
  const accounts = (await mcpQuery(ctx, { table: "accounts", fields: ["account", "last_order"], limit: 1 })).data, query1 = () => accounts;
  const yearAgo = `${Number(asOf.slice(0, 4)) - 1}${asOf.slice(4)}`;   // the stretch search answers for when none is said
  // the customers table under the map, as it is drawn, and who is called quiet on Today and in search
  const joined = joinedRows(inputs), tree = treeFrom({ rows: joined.rows, setup: joined.setup ?? {}, asOf: ont.asOf }), rowOf = new Map([...customersTable(tree).matchAll(/<tr data-state="[^"]*"[^>]*>(.*?)<\/tr>/g)].map((m) => { const cells = [...m[1].matchAll(/<t[hd][^>]*>(.*?)<\/t[hd]>/g)].map((c) => plain(c[1])); return [ont.same("customer", cells[0]), { state: plain(/ws-state">([^<]*)/.exec(m[1])[1]), last: dayIn(cells[2]), usual: daysOf(cells[3]) }]; }));
  // the table stands under the map, whose line on the same screen says how many names wait for a word
  const waits = namesLine(ont.doubts.names.length);
  const quietNow = new Set(runTool(recipe("gone_quiet", { days: 7 }).tool, ont, { whole: true }).blocks.find((b) => b.block === "table").rows.map((r) => r.key)), told = says("who has stopped ordering"), quietSaid = new Set((told.rows ?? []).map((r) => r.key));
  const out = [], sent = ont.things("return").length > 0, about = (xs) => Boolean(xs?.length), paper = kindOut(ont, "customer").notes, noted = (html) => /data-doubt/.test(html);
  for (const c of ont.things("customer").slice(0, most)) {
    const who = c.account, key = c._key, x = { who, owes: {}, late: {}, last: {}, back: {}, notes: { last: {}, back: {} } }, top = thingTop(ont, ont, "customer", key, {}), page = plain(top), asked = says(`when did ${who} last order`);
    x.last.page = dayIn(/Last ordered (.{0,14})/.exec(page)?.[1]);
    x.last.search = asked.state === "answer" ? dayIn(asked.said) : asked.said;
    x.last.download = sheet.get(key)[at(customers, "last_order")];
    const ai = await objects(ctx, { kind: "customer", key });
    x.last.connector = ai.data.objects[0].last_order;
    x.last.query = (await query({ table: "accounts", where: [{ field: "account", op: "=", value: who }], fields: ["account", "last_order"] }))[0]?.last_order ?? null;
    x.last.orders = ont.linked(c, "places").reduce((d, o) => (o.date > d ? o.date : d), "") || null;
    const quiet = gaps.find((g) => g.kind === "quiet" && g.on.key === key);
    if (quiet) x.last.today = quiet.seen[0];
    // how often they order, and where they stand
    const row = rowOf.get(key), entry = (await query({ table: "accounts", where: [{ field: "account", op: "=", value: who }], fields: ["account", "usual_gap_days", "stands"] }))[0], got = ai.data.objects[0], own = accountView({ name: tree.accounts.find((a) => ont.same("customer", a.name) === key)?.name, inputs: joined, tree }), tile = /Last ordered [A-Z][a-z]{2} \d+, \d{4} (.{0,140})/.exec(page)?.[1] ?? "";
    if (c.last_order) {
      x.last.table = row?.last ?? null;
      x.usual = { page: daysOf(/they usually order every (\d+ days?)/.exec(tile)?.[1]) ?? daysOf(/past their usual (\d+)/.exec(tile)?.[1]), table: row?.usual ?? null, download: sheet.get(key)[at(customers, "usual_gap_days")] ?? null, connector: got.usual_gap_days ?? null, query: entry?.usual_gap_days ?? null, drawn: daysOf(/orders every (\d+) days/.exec(own?.see)?.[1]) };
      if (asked.state === "answer") x.usual.search = daysOf(/order about every (\d+ days?)/.exec(asked.said)?.[1]);
      if (quiet) x.usual.today = quiet.pic[0][0] === "Usually every" ? quiet.pic[0][2] : null;
      // where they keep no steady pace each says the longest they had gone instead, and never a pace
      const most = c.usual_gap_days == null && c.longest_gap_days != null ? /(?:longest they had gone before was|longest between their last 9 orders was|longest they have gone is) (\d+ days?)/ : null;
      if (most) x.longest = { page: daysOf(most.exec(tile)?.[1]), download: sheet.get(key)[at(customers, "longest_gap_days")] ?? null, connector: got.longest_gap_days ?? null, drawn: daysOf(/longest it (?:had gone before was|has gone is) (\d+) days/.exec(own?.see)?.[1]), ...(asked.state === "answer" ? { search: daysOf(most.exec(asked.said)?.[1]) } : {}), ...(quiet ? { today: quiet.pic[0][2] } : {}) };
      x.stands = { table: row?.state === "Too few orders to say" ? null : row?.state ?? "no row", download: sheet.get(key)[at(customers, "stands")] ?? null, connector: got.stands ?? null, query: entry?.stands ?? null };
      const away = (s) => s === "Gone quiet" || s === "Stopped ordering";
      x.away = { page: /\d+ days? late: they|no steady pace: the longest (?:they had gone before|between their last 9 orders) was/.test(tile), table: away(row?.state), connector: away(got.stands), drawn: own?.state === "slipping" || own?.state === "lost" };
      // the list is of those still worth a call, so it is asked only of those
      if (c.days_since_order <= STILL) { x.away.list = quietNow.has(key); if (told.state === "answer" && quietNow.size <= (told.rows?.length ?? 0)) x.away.search = quietSaid.has(key); }
      if (quiet) x.away.today = true;
    }
    // whether each says that it rests on a name nobody has said for sure (lib/line_names.js); the last two are read by the rest and shown by none
    x.notes.last = { page: noted(top), table: Boolean(waits), search: about(asked.doubts), download: about(paper), connector: about(ai.data.doubts), query: about(query1(who).doubts), orders: true, today: about(quiet?.doubts) };
    // every row Today can have about them carries what their page does, and the words it has ready for them name a day only where it is sure
    const rows = [...gaps.filter((g) => g.on.thing === "customer" && g.on.key === key), ...["quiet", "talk", "unpaid"].map((k) => gapOn(ont, k, { kind: "customer", key })).filter(Boolean)];
    // only a row about how often they order rests on those names: money owed, or another item they stopped buying, does not
    if (x.notes.last.page) x.bare = [...new Set(rows.filter((g) => ["quiet", "talk"].includes(g.kind) && !about(g.doubts)).map((g) => g.kind))];
    const written = rows.map((g) => workOf(g, { inputs, ont, person: "Sam", business: "A business" })?.note?.body ?? "").find((s) => /Your last order was|Thanks for your order of/.test(s));
    if (written) x.last.email = written.includes(dayLong(c.last_order, asOf)) ? c.last_order : written;
    if (sent) {
      const s = says(`what did ${who} send back`), worth = /worth (\$[\d,.]*\d)/.exec(s.said);
      x.back.search = worth ? money(worth[1]) : /^Nothing came back/.test(s.said) ? 0 : s.said;
      x.back.returns = round(ont.things("return").filter((r) => ont.same("customer", r.account) === key && r.date > yearAgo).reduce((t, r) => t + (r.amount_usd ?? 0), 0));
      x.notes.back = { search: about(s.doubts), returns: about(kindOut(ont, "return").notes) };
    }
    if (pays) {
      const said = /(Owes you|You owe them) (Nothing|-?\$[\d,.]*\d)/.exec(page), put = (m) => (m == null ? null : m);
      x.owes.page = said ? (said[2] === "Nothing" ? 0 : money(said[2]) * (said[1] === "You owe them" ? -1 : 1)) : null;
      const s = says(`what does ${who} owe us`).said, owes = / owes you (\$[\d,.]*\d)/.exec(s), back = /You owe them (\$[\d,.]*\d)/.exec(s);
      x.owes.search = owes ? money(owes[1]) : back ? -money(back[1]) : /nothing unpaid|owes you nothing/.test(s) ? 0 : s;
      const paper = fillDocument(DOCUMENTS.statement, ont, { key, business: "A business" }), total = (label) => paper.blocks?.find((b) => b.block === "total" && (b.label === label || b.label.startsWith(`${label},`)))?.value;
      x.owes.statement = put(paper.say ? 0 : total("Left to pay"));
      const batch = targetsOf("statement", "customer", [key], ont).targets[0];
      if (batch) x.owes.batch = batch.owed;
      x.owes.download = round(sheet.get(key)[at(customers, "open_usd")]);
      x.owes.connector = round(ai.data.objects[0].open_usd);
      x.owes.unpaid = round((ai.data.unpaid ?? []).reduce((t, o) => t + o.left_usd, 0));
      x.owes.query = round((await query({ table: "orders", where: [{ field: "account", op: "=", value: who }, { field: "open", op: "=", value: true }], measures: [{ op: "sum", field: "left_usd" }] }))[0]?.left_usd_sum ?? (await query({ table: "orders", where: [{ field: "account", op: "=", value: who }, { field: "open", op: "=", value: true }], measures: [{ op: "sum", field: "left_usd" }] })).flatMap((r) => Object.entries(r).filter(([k, v]) => k !== "cites" && typeof v === "number").map(([, v]) => v))[0]);
      if (dues) {
        x.late.list = lateBy.get(key) ?? 0; x.late.invoices = lateIn.get(key) ?? 0; x.late.download = lateFile.get(key) ?? 0;
        // the list in search opens with the most owed: one further down is asked for by name
        const one = says(`what does ${who} owe past due`).said, is = / is late on (\$[\d,.]*\d)/.exec(one);
        x.late.search = is ? money(is[1]) : /nothing past due/.test(one) ? 0 : one;
        if (lateSaid?.has(key)) x.late.searched = lateSaid.get(key);
        x.late.page = said?.[2] === "Nothing" ? 0 : money(/(\$[\d,.]*\d) of it past due/.exec(page)?.[1] ?? 0);
        x.late.statement = paper.say ? 0 : total("Past due") ?? 0;
        x.late.today = round(gapOn(ont, "unpaid", { kind: "customer", key })?.worth);
        const row = gaps.find((g) => g.kind === "unpaid" && g.on.key === key);
        if (row) x.late.row = round(row.worth);
        const told = /They also owe you (\$[\d,]+) past due/.exec(quiet?.says ?? "");
        if (told) x.late.quiet = money(told[1]) === Math.round(x.late.list) ? x.late.list : money(told[1]);
      }
    }
    out.push(x);
  }
  return out;
}

/** What was sold in each month, read off each place that adds it up: search, the list of months, and the lists by item and by customer. */
export function monthsOf(byKind) {
  const inputs = assemble(byKind), asOf = asOfOf(inputs), ont = ontologyOf(inputs, asOf), usd = "amount_usd", out = new Map();
  const put = (month, place, v) => { const x = out.get(month) ?? out.set(month, { who: month, sold: {} }).get(month); x.sold[place] = round((x.sold[place] ?? 0) + (v ?? 0)); };
  const list = asksIn("sales month by month", { inputs })[0].raw.tool, grid = (tool) => runTool({ filters: [], ...tool }, ont, { whole: true }).blocks.find((b) => b.block === "pivot");
  for (const g of grid(list).groups) put(g.at, "months", g.values[0]);
  for (const by of ["item", "customer"]) { const g = grid(recipe("month_by_month", { by }).tool); for (const x of g.groups) x.values.forEach((v, i) => put(g.across[i].at, by, v)); }
  const said = ask("sales by month", { inputs, ont, today: asOf, seat: SEAT });
  for (const r of said.rows ?? []) { const [m, y] = r.cells[0].split(" "); put(`${y}-${String(MONTHS.indexOf(m.slice(0, 3)) + 1).padStart(2, "0")}`, "search", r.cells[1]); }
  for (const r of inputs.rows) if (r.when <= asOf) put(r.when.slice(0, 7), "lines", (r.cents ?? 0) / 100);
  // each place shows the months it has room for: one is judged where it says a figure at all, a month with nothing sold said as none
  return [...out.values()].filter((x) => x.sold.months != null || x.sold.item != null);
}

/** unsaid: with the owner's answers still to come, what is not true is held only where it is shown with no note. */
/** Where two places differ, in words: "Two Bills Closets, owes: page 127, search 92". */
export function apart(says, truth = null, { unsaid = false } = {}) {
  const out = [];
  for (const x of says) {
    const known = truth?.(x.who);
    if (x.bare?.length) out.push(`${x.who}: their page has a note, and Today's row has none (${x.bare.join(", ")})`);
    for (const of of ["owes", "late", "last", "usual", "longest", "stands", "away", "back", "sold"]) {
      if (!x[of]) continue;
      const t = known && of in known ? known : null;
      // unsaid: only what is not so and has no note beside it
      const all = Object.entries(x[of]).filter(([k, v]) => !unsaid || !x.notes?.[of]?.[k] || close(v, t[of])), first = t && all.length ? t[of] : all[0]?.[1];
      if (all.some(([, v]) => !close(v, first))) out.push(`${x.who}, ${of}: ${all.map(([k, v]) => `${k} ${v}`).join(", ")}${t ? `; in truth ${t[of]}` : ""}`);
    }
  }
  return out;
}

/** The same business once its owner has said what each name they were asked about is: { byKind, asked: [{ what, as, right }] }. */
export function answered(byKind, raw) {
  const asked = [], said = {};
  let now = byKind;
  for (;;) {
    const names = ontologyOf(assemble(now)).doubts.names;
    if (!names.length) return { byKind: now, asked };
    const answers = answersOf(raw, names), at = `${raw.at(-1).when}T00:00:00.000Z`;
    for (const x of names) { asked.push({ what: x.what, as: x.as, right: answers[x.key] }); said[x.key] = { as: answers[x.key], at }; }
    now = { ...byKind, setup: file("setup", { ...byKind.setup.rows, line_names: { ...said } }) };
  }
}

const file = (kind, rows, setup) => ({ kind, name: `${kind}.csv`, rows, ...(setup ? { setup } : {}) });
const kinds = ({ rows, bills, setup, sheet, pos }) => Object.fromEntries([["invoices", rows], ["bills", bills], ["setup", setup], ["stock_count", sheet], ["purchase_orders", pos]].filter(([, r]) => r).map(([k, r]) => [k, file(k, r)]));
/** Every invented company there is: { name, byKind, truth? }. */
export function* companies(seeds = [911, 912]) {
  for (const shop of ["goods", "freight", "service", "labor", "delivery", "terms", "riders"]) for (const numbers of [true, false]) for (const codes of [true, false]) for (const bills of shop === "goods" ? [true, false] : [false]) {
    const c = chargesCompany({ shop, numbers, codes, bills });
    yield { name: `${shop}, ${numbers ? "" : "no "}numbers, ${codes ? "" : "no "}codes, ${bills ? "" : "no "}bills`, byKind: kinds({ rows: importInvoices(c.csv).rows, bills: c.billsCsv && importBills(c.billsCsv).rows, setup: {} }), raw: c.raw, truth: (who) => truthOf(c.raw, who, c.asOf) };
  }
  for (const numbers of [true, false]) yield { name: `returns, ${numbers ? "" : "no "}numbers`, byKind: kinds({ rows: returnsCompany({ numbers }).rows, setup: {} }) };
  for (const t of TRADES) yield { name: t, byKind: kinds(companyOf(t).inputs) };
  for (const [k, c] of Object.entries(COMPANIES)) for (const seed of seeds) { const f = new World(c, { seed }).advanceTo(29).files(30, "full"); yield { name: `${k} ${seed}`, byKind: kinds({ rows: importInvoices(f.invoices).rows, bills: importBills(f.bills).rows, setup: {} }) }; }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const i = process.argv.indexOf("--seeds"), only = process.argv.indexOf("--only");
  let read = 0, wrong = 0;
  const names = { asked: 0, off: 0, most: 0 };
  for (const c of companies(i > 0 ? process.argv[i + 1].split(",").map(Number) : undefined)) {
    if (only > 0 && !c.name.startsWith(process.argv[only + 1])) continue;
    // as the files are, with nothing answered: what isn't so has to say what it rests on. Then with the owner's answers: all of it is so
    const said = c.raw ? answered(c.byKind, c.raw) : null;
    if (said) { names.asked += said.asked.length; names.off += said.asked.filter((x) => x.as !== x.right).length; names.most = Math.max(names.most, said.asked.length); }
    for (const [when, byKind, how] of [["", c.byKind, { unsaid: Boolean(c.raw) }], ...(said?.asked.length ? [[", answered", said.byKind, {}]] : [])]) {
      const says = [...await saysOf(byKind)], months = monthsOf(byKind), bad = [...apart(says, c.truth, how), ...apart(months)], open = c.truth ? apart(says, c.truth).length : 0, of = [...says, ...months].reduce((t, x) => t + [x.owes, x.late, x.last, x.usual, x.longest, x.stands, x.away, x.back, x.sold].reduce((n, o) => n + Object.keys(o ?? {}).length, 0), 0);
      read += of; wrong += bad.length;
      console.log(`${c.name}${when}: ${says.length} customers, ${of} figures and days read, ${bad.length ? `${bad.length} apart` : how.unsaid ? (open ? `${open} not so, each with its note` : "all so") : "all the same"}${!when && said ? `; asked about ${said.asked.length}${said.asked.length ? `: ${said.asked.map((x) => `${x.what} (${x.as}${x.as === x.right ? "" : `, is ${x.right}`})`).join(", ")}` : ""}` : ""}`);
      for (const b of bad.slice(0, 12)) console.log(`  ${b}`);
    }
  }
  console.log(`names asked about: ${names.asked}, ${names.off} of them read wrong at first, at most ${names.most} at one business`);
  console.log(`${read.toLocaleString("en-US")} figures and days read, ${wrong} apart`);
  process.exit(wrong ? 1 : 0);
}
