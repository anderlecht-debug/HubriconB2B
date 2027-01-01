// Every figure a file is said to have moved, set beside what it really moved (docs/build/TOGETHER.md). Two invented companies send
// their files in several orders: the first of each kind, this week's again, the same one twice, a bill corrected, a count
// and an order sheet that take the last one's place. The truth is counted here from the lines as they are kept before and
// after, never by the code that said it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { stagesIn } from "../../assets/together.js";
import { lastDay } from "../../lib/last_day.js";
import { ontologyOf } from "../../lib/ontology.js";
import { namedLists, ownResult } from "../../lib/own.js";
import { stagesOf } from "../../lib/passage_page.js";
import { listRows } from "../../lib/work.js";
import { appOf, listen } from "./serve.mjs";

const SOLD = (r) => [r.who, r.invoice, r.code, r.what, r.when, r.qty, r.cents, r.paid, r.due, r.open];
/** What each kind is made of. A line that gives money back is a return or a credit on the map, and never a line of an order (lib/line_kinds.js). */
const RAW = { supplier_bill: ["bills", (r) => [r.supplier, r.bill, r.code, r.what, r.when, r.qty, r.cents]], purchase_order: ["pos", (r) => [r.supplier, r.po, r.code, r.what, r.ordered, r.qty, r.received]], order_line: ["rows", SOLD, (r) => !(r.cents < 0)], return: ["rows", SOLD, (r) => r.cents < 0] };
/** Which line it is, whatever it says now: whose, on which paper and for what, and its day only where the paper has no number. */
const WHICH = { supplier_bill: (r) => [r.supplier, r.bill || r.when, r.code, r.what], purchase_order: (r) => [r.supplier, r.po || r.ordered, r.code, r.what], order_line: (r) => [r.who, r.invoice || r.when, r.code, r.what], return: (r) => [r.who, r.invoice || r.when, r.code, r.what] };
const bag = (xs) => { const m = new Map(); for (const x of xs) m.set(x, (m.get(x) ?? 0) + 1); return m; };
/** How many of these are in one and not in the other, each as often as it is there. */
const extra = (a, b) => { const left = bag(b); let n = 0; for (const x of a) { const k = left.get(x) ?? 0; if (k) left.set(x, k - 1); else n++; } return n; };
const flat = (x) => JSON.stringify(Object.entries(x).filter(([k]) => k !== "_cite"));

async function company(key, fresh) {
  const app = await appOf({ key, day: 12, lists: !fresh, fresh }), { server, url } = await listen(app, 0), base = url.slice(0, -1), cookie = (await fetch(base + "/")).headers.get("set-cookie").split(";")[0];
  const send = async (name, text, { redated = false, picks = null } = {}) => {
    const seen = [], r = await fetch(`${base}/api/owner`, { method: "POST", headers: { cookie, origin: base, "content-type": "application/json", "x-watch": "1" }, body: JSON.stringify({ file: { name, text, ...(picks ? { picks } : {}) } }) });
    const end = (r.headers.get("content-type") ?? "").startsWith("application/x-ndjson") ? await stagesIn(r, (x) => seen.push(x)) : { status: r.status, data: await r.json() };
    // a number that comes back more than a week off is asked about line by line, and here every one is the old one put right
    if (redated && end.status === 422 && !picks) { assert.ok(end.data.pick.fixes.length, end.data.say); return send(name, text, { redated, picks: Object.fromEntries(end.data.pick.fixes.map((f) => [`fix_${f.line}`, "yes"])) }); }
    assert.equal(end.status, 200, `${name}: ${end.data.say}`);
    return { ...Object.fromEntries(seen.map((x) => [x.stage, x])), kept: end.data.moved };
  };
  // a due day is counted to today, which the server puts beside the files
  const inputs = async () => ({ ...structuredClone(await app.store.inputs(app.id).catch(() => ({}))), today: app.now().toISOString().slice(0, 10) });
  return { send, inputs, file: async (f) => (await fetch(`${base}/files/${f}`)).text(), app, hand: async (act) => { const r = await fetch(`${base}/api/owner`, { method: "POST", headers: { cookie, origin: base, "content-type": "application/json" }, body: JSON.stringify({ act }) }); assert.equal(r.status, 200, (await r.clone().json()).say); }, stop: () => { server.closeAllConnections?.(); server.close(); } };
}

/** One file sent, and every figure said of it checked. Returns what was said, in words. */
async function check(co, name, text, o) {
  const was = await co.inputs(), said = await co.send(name, text, o), is = await co.inputs(), day = lastDay(is.rows, is.today) || null;
  const A = ["rows", "bills", "pos", "sheet"].some((k) => was[k]?.length) ? ontologyOf(was, day) : null, B = ontologyOf(is, day), at = (k) => `${name}, ${k}`;
  for (const k of said.map.kinds) {
    if (RAW[k.kind]) {
      const [file, sign, one = () => true] = RAW[k.kind], of = (x) => (x[file] ?? []).filter(one), a = of(was).map((r) => JSON.stringify(sign(r))), b = of(is).map((r) => JSON.stringify(sign(r)));
      assert.equal(k.now, b.length, at(`${k.kind} now`));
      assert.equal(k.news + k.touched, extra(b, a), at(`${k.kind} new or changed`));
      assert.equal(k.touched, extra(a, b) - Math.max(0, a.length - b.length + k.news), at(`${k.kind} changed`));
      const which = (rows) => (rows ?? []).map((r) => JSON.stringify(WHICH[k.kind](r)));
      assert.equal(k.news, extra(which(of(is)), which(of(was))), at(`${k.kind} new`));
      const no = k.kind === "supplier_bill" ? "bill" : "po";
      if (k.docs) assert.equal(k.docs.now, new Set(is[file].map((r) => `${r.supplier}|${r[no]}`)).size, at(`${k.kind} papers`));
      continue;
    }
    const a = new Map((A?.things(k.kind) ?? []).map((x) => [x._key, flat(x)])), b = B.things(k.kind);
    assert.equal(k.now, b.length, at(`${k.kind} now`));
    assert.equal(k.news, b.filter((x) => !a.has(x._key)).length, at(`${k.kind} new`));
    assert.equal(k.touched, b.filter((x) => a.has(x._key) && a.get(x._key) !== flat(x)).length, at(`${k.kind} changed`));
  }
  const ends = lastDay(was.rows, was.today);
  for (const l of said.lists.rows) {
    const own = namedLists(is.own).find((o) => o.name === l.name), shown = (i, d) => ownResult(own, i, d, { files: true, max: 1e6 }).rows.map((x) => (x.on ? x.on.key : x.who));
    assert.equal(l.n, shown(is, day).length, at(`${l.name} today`));
    if (l.start) { assert.deepEqual([l.on, l.off, l.changed], [0, 0, undefined]); continue; }
    const a = new Set(shown(was, ends)), b = new Set(shown(is, day)), usd = (i) => new Map((listRows(own, i)?.rows ?? []).map((r) => [r.key, r.usd])), ua = usd(was), ub = usd(is);
    assert.equal(l.on, [...b].filter((x) => !a.has(x)).length, at(`${l.name} came on`));
    assert.equal(l.off, [...a].filter((x) => !b.has(x)).length, at(`${l.name} went off`));
    assert.equal(l.changed ?? 0, [...ub].filter(([k, v]) => ua.has(k) && Math.round((ua.get(k) ?? 0) * 100) !== Math.round((v ?? 0) * 100)).length, at(`${l.name} changed`));
  }
  assert.deepEqual(said.map.kinds, said.kept.map.kinds, "what is kept is what was said");
  return Object.fromEntries(stagesOf({ kind: said.read.kind, first: said.beside.first, began: said.map.began, name, ...said }).map((s) => [s.key, s.line]).concat([["rows", said.lists.rows]]));
}

const po = (was, n) => `PO Number,Supplier,Order Date,Item,Qty,Received Date\n${was.bills.slice(0, n).map((b, i) => `MU${i},${b.supplier},2026-06-0${1 + (i % 5)},${b.what.replace(/,/g, " ")},${10 + i},`).join("\n")}\n`;
const owed = (was, n) => `Customer,Invoice No,Invoice Date,Due Date,Amount,Open Balance\n${was.rows.slice(-n).map((r) => `${r.who.replace(/,/g, " ")},${r.invoice},${r.when},2026-07-01,100.00,100.00`).join("\n")}\nMade-Up Newcomer,ZZ9,2026-06-01,2026-07-01,50.00,50.00\n`;
const count = (was, n) => `Product Code,Product,On Hand,Date\n${[...new Map(was.rows.filter((r) => r.code).map((r) => [r.code, r])).values()].slice(0, n).map((r, i) => `${r.code},${r.what.replace(/,/g, " ")},${20 + i},2026-06-10`).join("\n")}\n`;

test("a new client's first file of each kind is said to have moved only what was in it", async () => {
  const co = await company("corvale", true);
  try {
    const first = await check(co, "MADE-UP-invoices.csv", await co.file("invoices.csv"));
    assert.match(first.map, /customers.* are on it now/);
    const bills = await check(co, "MADE-UP-bills.csv", await co.file("bills.csv"));
    assert.match(bills.map, /1,098 supplier bill lines from 317 bills and 15 items/, "lines are not called bills, and an item only they name is new");
    const orders = await check(co, "MADE-UP-orders.csv", po(await co.inputs(), 2));
    assert.match(orders.map, /^2 purchase order lines from 2 orders are on it now\./);
    const unpaid = await check(co, "MADE-UP-unpaid.csv", owed(await co.inputs(), 2));
    assert.doesNotMatch(unpaid.map, /\d{3}/, `two lines moved a few things: ${unpaid.map}`);
    await check(co, "MADE-UP-count.csv", count(await co.inputs(), 5));
    // the next of a kind takes the last one's place, and says which one: never "the first of its kind" a second time
    const orders2 = await check(co, "MADE-UP-orders-2.csv", po(await co.inputs(), 3).replace(",10,\n", ",11,2026-06-09\n"));
    assert.equal(orders2.beside, "It takes the place of MADE-UP-orders.csv: 1 changed, 1 new.");
    const count2 = await check(co, "MADE-UP-count-2.csv", count(await co.inputs(), 6).replace(",20,", ",3,").replaceAll("2026-06-10", "2026-06-17"));
    assert.equal(count2.beside, "It takes the place of MADE-UP-count.csv: 1 changed, 1 new.");
    const unpaid2 = await check(co, "MADE-UP-unpaid-2.csv", owed(await co.inputs(), 2).replace("ZZ9", "ZZ10"));
    assert.equal(unpaid2.beside, "It takes the place of MADE-UP-unpaid.csv: 1 new, 1 not in this one.");
    await check(co, "MADE-UP-bills-next.csv", await co.file("next-bills.csv"));
  } finally { co.stop(); }
});

test("bills before invoices, and the same file twice", async () => {
  const co = await company("ashgrove", true);
  try {
    await check(co, "MADE-UP-bills.csv", await co.file("bills.csv"));
    await check(co, "MADE-UP-invoices.csv", await co.file("invoices.csv"));
    const again = await check(co, "MADE-UP-invoices.csv", await co.file("invoices.csv"));
    assert.match(again.map, /^Nothing on it moved\./);
  } finally { co.stop(); }
});

for (const key of ["ashgrove", "corvale"]) test(`${key}, with lists on: who came on, who went off and whose amount changed are three different things`, async () => {
  const co = await company(key, false);
  try {
    const week = await co.file("next-invoices.csv"), [head, ...lines] = week.trim().split("\n");
    await check(co, "MADE-UP-week.csv", week);
    await check(co, "MADE-UP-bills.csv", await co.file("next-bills.csv"));
    // the same customers buy again on the last day there is, so amounts move and few names do
    const later = [head, ...lines.slice(0, 60).map((l, i) => l.replace(/2026-0[56]-\d\d/, "2026-06-13").replace(/,([A-Z]?\d{4,}),/, `,L${i},`))].join("\n") + "\n";
    const { rows } = await check(co, "MADE-UP-later.csv", later);
    const prices = rows.find((l) => l.name === "Customers this quarter");
    assert.ok(prices.changed > 0, "some stayed on it with another amount");
    if (key === "corvale") assert.deepEqual([prices.n, prices.on, prices.off], [51, 0, 0], "the same 51 are on it, so none came on");
    const paid = [head, ...lines.slice(0, 40)].join("\n") + "\n";
    await check(co, "MADE-UP-again.csv", paid);
  } finally { co.stop(); }
});

test("orders and bills sent again under another day are the lines they were, changed, and not new ones", async () => {
  const co = await company("corvale", false);
  try {
    const week = await co.file("next-invoices.csv"), [head, ...lines] = week.trim().split("\n"), on = (l) => l.replace(/2026-0[56]-\d\d/, "2026-06-12");
    await check(co, "MADE-UP-week.csv", week);
    await check(co, "MADE-UP-redated.csv", [head, ...lines.slice(0, 59).map(on)].join("\n") + "\n", { redated: true });
    const bills = await co.file("next-bills.csv");
    await check(co, "MADE-UP-bills.csv", bills);
    await check(co, "MADE-UP-bills-redated.csv", bills.split("\n").map(on).join("\n"), { redated: true });
  } finally { co.stop(); }
});

test("what the owner did by hand since the last file is never said to be the next file's doing", async () => {
  const co = await company("corvale", true), kept = (name, of, property, value, show) => co.app.keep({ name, asked: "x", tool: { name, of, where: [{ property, op: "=", value }], blocks: [{ id: "rows", block: "table", show }] } });
  try {
    const sales = await co.file("invoices.csv");
    await check(co, "MADE-UP-invoices.csv", sales);
    await kept("Made-up shops", "customer", "kind", "Made-up shop", ["account", "spend_usd"]);
    await kept("Quotes open", "quote", "status", "open", ["account", "total_usd"]);
    const who = (await co.inputs()).rows[0].who.toLowerCase();
    await co.hand({ name: "edit", kind: "customer", key: who, args: { property: "kind", value: "Made-up shop" } });
    await co.hand({ name: "log_quote", kind: "customer", key: who, args: { date: "2026-06-10", total_usd: 900 } });
    const { rows } = await check(co, "MADE-UP-invoices.csv", sales);
    assert.deepEqual(rows.map((l) => [l.name, l.n, l.on, l.off, l.changed ?? 0]), [["Made-up shops", 1, 0, 0, 0], ["Quotes open", 1, 0, 0, 0]]);
  } finally { co.stop(); }
});

test("lines dated ahead are said, with their days, and whether they count yet is what the map does with them", async () => {
  const co = await company("corvale", true), { today = "2026-06-13" } = await co.inputs(), on = (n) => new Date(Date.parse(today) + n * 86400000).toISOString().slice(0, 10);
  const line = (sent) => stagesOf(sent.kept, {}).find((x) => x.name === "Laid on your map").line, sold = async () => ontologyOf(await co.inputs()).things("customer").reduce((n, c) => n + Math.round(c.spend_usd * 100), 0);
  const sales = (...days) => ["Customer,Invoice No,Invoice Date,Product Code,Product,Qty,Unit Price,Amount", ...days.map((d, i) => `MADE-UP Shop,${d}${i},${d},Z-1,Made-up peg,1,5,5`)].join("\n");
  const orders = (...days) => ["PO Number,Supplier,Item Code,Description,Qty,Order Date,Received Date", ...days.map((d, i) => `Q${i},MADE-UP Supply,Z-1,Made-up peg,4,${d},`)].join("\n");
  try {
    assert.doesNotMatch(line(await co.send("MADE-UP-a.csv", sales(on(-9), on(-8)))), /ahead/);
    assert.match(line(await co.send("MADE-UP-b.csv", sales(on(-7), on(200)))), / 1 line is dated ahead \(\w{3} \d+, 20\d\d\)\. It is on your map and in its totals already\.$/);
    assert.match(line(await co.send("MADE-UP-c.csv", sales(on(210), on(220), on(230)))), / 3 lines are dated ahead \(\w{3} \d+, 20\d\d to \w{3} \d+, 20\d\d\)\. They are on your map and in its totals already\.$/);
    assert.equal(await sold(), 7 * 500);
    assert.match(line(await co.send("MADE-UP-p.csv", orders(on(-3), on(40)))), / 1 line is dated ahead \(.+\)\. It isn't counted until its day comes\.$/);
    const held = await co.inputs(), then = (day) => ontologyOf({ ...held, today: day }).things("purchase_order").length;
    assert.deepEqual([then(on(0)), then(on(40))], [1, 2]);
  } finally { co.stop(); }
});

test("a number we can't place is asked about before a line is kept, and a corrected line under any of its names is counted once", async () => {
  const co = await company("corvale", true), sheet = (h, ...ls) => [`Customer,${h},Invoice Date,Product Code,Product,Qty,Unit Price,Amount`, ...ls].join("\n");
  const post = async (body) => { const r = await co.app.fetch(new Request("http://127.0.0.1/api/owner", { method: "POST", headers: { cookie: (await co.app.fetch(new Request("http://127.0.0.1/"))).headers.get("set-cookie").split(";")[0], origin: "http://127.0.0.1", "content-type": "application/json" }, body: JSON.stringify(body) })); return { status: r.status, data: await r.json() }; };
  const sum = async () => (await co.inputs()).rows.reduce((n, r) => n + r.cents, 0);
  try {
    await co.send("MADE-UP-a.csv", sheet("Invoice No", "MADE-UP Shop,7001,2026-06-01,Z-1,Made-up peg,2,50,100", "MADE-UP Shop,7002,2026-06-02,Z-1,Made-up peg,2,40,80"));
    await co.send("MADE-UP-b.csv", sheet("Inv #", "MADE-UP Shop,7001,2026-06-01,Z-1,Made-up peg,2,50,100", "MADE-UP Shop,7002,2026-06-02,Z-1,Made-up peg,1,48,48"));
    assert.equal(await sum(), 14800, "corrected, and counted once");
    const file = { name: "MADE-UP-c.csv", text: sheet("Docket", "MADE-UP Shop,7001,2026-06-01,Z-1,Made-up peg,2,50,100", "MADE-UP Shop,7002,2026-06-02,Z-1,Made-up peg,1,30,30") };
    const asked = await post({ file });
    assert.equal(asked.status, 422);
    assert.deepEqual([asked.data.pick.numbers, asked.data.pick.headings], [true, ["Docket"]]);
    assert.equal(await sum(), 14800, "nothing is kept until they say");
    const told = await post({ file: { ...file, picks: { invoice: "Docket", numbers: "yes" } } });
    assert.equal(told.status, 200, told.data.say);
    assert.equal(await sum(), 13000);
  } finally { co.stop(); }
});

test("a rep's initials under Ref, and a bill put right with no number on it, are asked about and never miscount", async () => {
  const co = await company("corvale", true), cookie = (await co.app.fetch(new Request("http://127.0.0.1/"))).headers.get("set-cookie").split(";")[0];
  const post = async (body) => { const r = await co.app.fetch(new Request("http://127.0.0.1/api/owner", { method: "POST", headers: { cookie, origin: "http://127.0.0.1", "content-type": "application/json" }, body: JSON.stringify(body) })); return { status: r.status, data: await r.json() }; };
  try {
    const file = { name: "MADE-UP-ref.csv", text: ["Customer,Ref,Invoice Date,Product,Qty,Amount", ...[1, 2, 3].map((m) => `MADE-UP Mill,KM,2026-0${m}-03,Made-up peg,1,${m}00`)].join("\n") }, asked = await post({ file });
    assert.equal(asked.status, 422);
    assert.match(asked.data.say, /under Ref, KM stands on 3 different days/);
    assert.deepEqual([asked.data.pick.headings, asked.data.pick.also], [["Ref"], { invoice: "" }]);
    assert.equal((await post({ file: { ...file, picks: { numbers: "yes" } } })).status, 200);
    assert.equal(ontologyOf(await co.inputs()).things("order").length, 3, "three orders, not one");
    const bill = (c) => ({ name: "MADE-UP-bill.csv", text: `Vendor,Date,Description,Total\nMADE-UP Plover,2026-05-25,Made-up foam,${c}\nMADE-UP Keller,2026-05-26,Made-up pin,350.00\n` }), sum = async () => (await co.inputs()).bills.reduce((t, r) => t + r.cents, 0);
    assert.equal((await post({ file: bill("450.00") })).status, 200);
    const again = await post({ file: bill("500.00") });
    assert.equal(again.status, 422);
    // with no number on it, the file is asked about as a picture of its days (lib/file_picture.js)
    assert.match(again.data.say, /Does this file hold every bill from May 25, 2026 to May 26, 2026\?/);
    assert.deepEqual([again.data.pick.whole.from, again.data.pick.whole.to], ["2026-05-25", "2026-05-26"]);
    assert.equal(await sum(), 80000, "nothing is kept until they say");
    assert.equal((await post({ file: { ...bill("500.00"), picks: { whole: "yes" } } })).status, 200);
    assert.equal(await sum(), 85000);
  } finally { co.stop(); }
});

test("a bare name with a Co and an Inc on the map is counted as neither, and asked about", async () => {
  const co = await company("corvale", true), sheet = (...ls) => ["Customer,Invoice No,Invoice Date,Product Code,Product,Qty,Unit Price,Amount", ...ls.map((w, i) => `"${w}",${w.length}${i},2026-06-0${i + 1},Z-1,Made-up peg,1,5,5`)].join("\n");
  try {
    await co.send("MADE-UP-a.csv", sheet("MADE-UP Fab Co", "MADE-UP Fab Inc."));
    const got = await co.send("MADE-UP-b.csv", sheet("MADE-UP Fab", "MADE-UP Fab", "MADE-UP Fab", "MADE-UP Fab, Inc."));
    const who = got.kept.map.kinds.find((k) => k.kind === "customer");
    assert.deepEqual([who.now, who.news, who.asks], [2, 0, [["MADE-UP Fab", ["MADE-UP Fab Inc.", "MADE-UP Fab Co"]]]]);
    assert.match(stagesOf(got.kept, {}).find((x) => x.name === "Laid on your map").line, /MADE-UP Fab could be MADE-UP Fab Inc\. or MADE-UP Fab Co, so it isn't counted until you say which\./);
    assert.equal((await co.inputs()).rows.filter((r) => r.who === "MADE-UP Fab").length, 3);
  } finally { co.stop(); }
});
