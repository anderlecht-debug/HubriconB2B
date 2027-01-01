// A file that waits on an answer (lib/waiting.js, docs/build/TOGETHER.md). Four weeks of invoices sent and not answered are not
// kept, and nothing may read as though they were: Today says they wait, and every place that says what somebody owes, or that
// nothing is open, says the day the invoices reach. Invented companies, the signed-in product, no model.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ownerPage } from "../../lib/owner_page.js";
import { ontologyOf } from "../../lib/ontology.js";
import { readFile } from "../../lib/formats.js";
import { businessFile } from "../../lib/owner_business.js";
import { waitMark, waitingView, withWait, withoutWait } from "../../lib/waiting.js";
import { hubrisOf } from "../../lib/mcp/data.js";
import { appOf } from "./serve.mjs";

const AT = "http://127.0.0.1:9", WHO = ["Ash Mill", "Bay Cab", "Cole Fab", "Dell Works"];
const later = (day, n) => new Date(Date.parse(day) + n * 86400000).toISOString().slice(0, 10);
const HEAD = ["Customer", "Invoice Date", "Due Date", "Paid Date", "Product", "Qty", "Unit Price", "Amount", "Ref"];
const csv = (rows, head = HEAD) => [head, ...rows].map((r) => r.join(",")).join("\n");
/** A week: four customers, one a day, their own number under Ref. Only the first week is paid. */
const week = (k) => WHO.map((who, i) => { const day = later("2026-04-06", k * 7 + i), qty = k + i + 2; return [who, day, later(day, 30), k ? "" : later(day, 5), "Bolt", qty, 10, qty * 10, `C-10${i}`]; });
const text = (k) => csv(week(k)), owedOf = (inputs) => ontologyOf(inputs).things("customer").reduce((t, c) => t + (c.open_usd ?? 0), 0);

async function company() {
  const app = await appOf({ fresh: true, today: "2026-06-15" }), cookie = (await app.fetch(new Request(`${AT}/`))).headers.get("set-cookie").split(";")[0];
  const call = async (method, q, body) => { const r = await app.fetch(new Request(`${AT}/api/owner${q}`, { method, headers: { cookie, origin: AT, "content-type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) })); return { status: r.status, data: await r.json() }; };
  return { app, call, file: (name, t, picks) => call("POST", "", { file: { name, text: t, ...(picks ? { picks } : {}) } }), inputs: () => app.store.inputs(app.id),
    today: async () => (await call("GET", "")).data.view, screen: async (q) => (await call("GET", `?business=${encodeURIComponent(q)}`)).data };
}
const plain = (html) => html.replace(/<[^>]+>/g, " ").replace(/&#39;/g, "'").replace(/\s+/g, " ");
const REACH = "Your invoices reach Apr 9, 2026. 3 more files are waiting on an answer.";

test("weeks sent and not answered: Today says they wait, and nothing says a customer owes nothing without the day the invoices reach", async () => {
  const co = await company();
  assert.equal((await co.file("week 1.csv", text(0))).status, 200);
  assert.equal((await co.call("POST", "", { open: true })).status, 200);
  assert.equal((await co.today()).waiting, undefined);
  assert.doesNotMatch(ownerPage(await co.today(), { room: "business" }), /ow-reach/);
  for (const k of [1, 2, 3]) assert.equal((await co.file(`week ${k + 1}.csv`, text(k))).status, 422);
  assert.equal(owedOf(await co.inputs()), 0, "none of them is kept");

  const view = await co.today(), page = plain(ownerPage(view));
  assert.equal(view.waiting.line, "Your invoices from Apr 13 to Apr 30 are waiting on one answer.");
  assert.match(page, /Your invoices from Apr 13 to Apr 30 are waiting on one answer\. Nothing in them is counted yet\. Send week 2\.csv, week 3\.csv and week 4\.csv again and answer there\. Send them again/);
  // every room but Today, where the line above stands, says how far the invoices reach
  assert.equal(view.waiting.reach, REACH);
  for (const room of ["business", "built"]) assert.ok(plain(ownerPage(view, { room })).includes(REACH), room);
  assert.match(plain(ownerPage(view, { room: "wiring" })), /are waiting on one answer/);

  // a customer's own page, an answer to a question, and what their own AI is told
  const key = ontologyOf(await co.inputs()).things("customer")[0]._key, top = plain((await co.screen(`thing=customer&key=${encodeURIComponent(key)}`)).html);
  assert.match(top, /Every invoice through Apr 9, 2026 is marked paid\. A file you sent isn't in yet\./);
  assert.doesNotMatch(plain((await co.screen(`thing=customer&key=${encodeURIComponent(key)}&doc=statement`)).html), /statement/i, "there is no statement to a customer");   // off every screen, 2026-12-31
  assert.ok(plain((await co.screen("q=who owes me money")).html).includes(REACH), "an answer");
  const ctx = { hubris: async () => ({ inputs: Object.entries(await co.inputs()).filter(([k]) => ["rows", "setup"].includes(k)).map(([k, rows]) => ({ kind: k === "rows" ? "invoices" : k, name: "a.csv", rows })) }), now: () => new Date("2026-06-15T12:00:00Z") };
  await hubrisOf(ctx);
  assert.equal(ctx.waits, REACH, "their own AI");
});

test("answered weeks later: with numbers each waiting file goes in with nothing asked again, in any order, and what is owed is right", async () => {
  // Ref is each invoice's own number, and two customers seen twice are too few to tell: it is asked, not taken without a word
  const co = await company(), two = (k) => week(k).slice(0, 2).map((r, i) => [...r.slice(0, 8), 500 + k * 10 + i]), both = (k) => csv(two(k));
  await co.file("week 1.csv", both(0));
  await co.call("POST", "", { open: true });
  for (const k of [1, 2, 3]) assert.equal((await co.file(`week ${k + 1}.csv`, both(k))).status, 422);
  const { pick } = (await co.file("week 4.csv", both(3))).data;
  assert.equal((await co.today()).waiting.files.length, 3, "the same file sent twice waits once");
  assert.equal((await co.file("week 4.csv", both(3), { ...pick.picks, numbers: "yes", invoice: "Ref" })).status, 200);
  const left = (await co.today()).waiting;
  assert.equal(`${left.line} ${left.help}`, "Your invoices from Apr 13 to Apr 21 are ready to go in. You've answered what I asked. Send week 2.csv and week 3.csv again and they go in.");
  assert.match(left.reach, /2 more files are waiting to be sent again\.$/);
  for (const k of [2, 1]) assert.equal((await co.file(`week ${k + 1}.csv`, both(k))).status, 200, "nothing is asked again");
  assert.equal((await co.today()).waiting, undefined);
  assert.equal(owedOf(await co.inputs()), [1, 2, 3].flatMap(two).reduce((t, r) => t + r[7], 0));
});

test("answered that the column is not the number: none of the waiting files is said to go in, and one file of every sale settles them all", async () => {
  const co = await company();
  await co.file("week 1.csv", text(0));
  await co.call("POST", "", { open: true });
  for (const k of [1, 2, 3]) await co.file(`week ${k + 1}.csv`, text(k));
  const { pick } = (await co.file("week 4.csv", text(3))).data;
  assert.equal((await co.file("week 4.csv", text(3), { ...pick.picks, numbers: "yes" })).status, 422);
  const left = (await co.today()).waiting;
  assert.equal(left.line, "week 2.csv, week 3.csv and week 4.csv weren't added.");
  assert.equal(left.help, "They have no invoice numbers, so Hubris can't tell which of their sales you already have. Send every sale from Apr 6, 2026 to Jun 15, 2026 in one file. With the invoice number column in it, you can send only the new ones after that.");
  assert.equal(left.reach, "Your invoices reach Apr 9, 2026. 3 more files weren't added.");
  const all = csv([0, 1, 2, 3].flatMap(week)), q = (await co.file("all.csv", all)).data.pick;
  assert.equal((await co.file("all.csv", all, { ...q.picks, set: q.set.yes })).status, 200);
  assert.equal((await co.today()).waiting, undefined);
  assert.equal(owedOf(await co.inputs()), [1, 2, 3].flatMap(week).reduce((t, r) => t + r[7], 0));
});

test("the wrong file is left out, and a business that has sent nothing else is still setting up", async () => {
  const co = await company();
  const r = await co.file("odd.csv", csv(week(1).map((x) => [...x.slice(0, 8), x[8]]), ["Aaa", "Bbb", "Ccc", "Ddd", "Eee", "Fff", "Ggg", "Hhh", "Iii"]));
  assert.equal(r.status, 422);
  assert.ok(r.data.pick?.waits, "the columns are asked about, and the file waits");
  const view = await co.today();
  assert.equal(view.state, "setup");
  assert.match(plain(ownerPage(view)), /odd\.csv is waiting on one answer\. Nothing in it is counted yet\./);
  const out = await co.call("POST", "", { wait: { out: [r.data.pick.waits] } });
  assert.equal(out.data.said, "Left out. Nothing of it was kept.");
  assert.equal(out.data.view.waiting, undefined);
  assert.equal(out.data.view.state, "setup");
  // one that can't be read at all waits on nothing
  assert.equal((await co.file("note.txt", "hello there")).status, 422);
  assert.equal((await co.today()).waiting, undefined);
});

test("what a kept file settles: the same file, one put right, or one that holds its days and lines, and nothing else", () => {
  const rows = (from, n) => Array.from({ length: n }, (_, i) => ({ when: later(from, i) })), mark = (name, from, n) => waitMark({ kind: "invoices", name, text: name + from, rows: rows(from, n), at: "2026-06-01T00:00:00Z" });
  const setup = withWait(withWait({ business: "Kestrel" }, mark("export.csv", "2026-05-04", 5)), mark("export.csv", "2026-05-11", 5));
  assert.equal(setup.waiting.length, 2, "one name, two weeks: two files");
  const after = (got) => (withoutWait(setup, { id: "x", kind: "invoices", name: "may.csv", ...got }).waiting ?? []).map((w) => w.from);
  assert.deepEqual(after({ rows: rows("2026-05-01", 31) }), [], "the whole month holds both");
  assert.deepEqual(after({ rows: rows("2026-05-01", 9) }), ["2026-05-11"], "it stops on May 9");
  assert.deepEqual(after({ rows: [{ when: "2026-05-01" }, { when: "2026-05-31" }] }), ["2026-05-04", "2026-05-11"], "too few lines to be them");
  assert.deepEqual(after({ kind: "bills", rows: rows("2026-05-01", 31) }), ["2026-05-04", "2026-05-11"], "another kind of file");
  assert.deepEqual(after({ name: "export.csv", rows: rows("2026-05-11", 5).slice(0, 5) }), ["2026-05-04"], "put right and sent again");
  assert.deepEqual(withoutWait(withoutWait(setup, setup.waiting.map((w) => w.id)), []), { business: "Kestrel" });
  assert.equal(waitingView({ business: "Kestrel" }), null);
  // bills that wait change nothing of what customers owe
  const bills = { setup: withWait({}, waitMark({ kind: "bills", name: "b.csv", text: "b", rows: [{ when: "2026-05-21" }], at: "2026-06-01T00:00:00Z", n: 3 })), rows: rows("2026-05-01", 2) };
  assert.equal(waitingView(bills.setup, bills).line, "Your supplier bills from May 21 are waiting on 3 answers.");
  assert.equal(waitingView(bills.setup, bills).reach, "");
});

test("a file waits until its own lines are in: another customer's month over the same days settles nothing", () => {
  const line = (who, i, usd) => ({ who, when: later("2026-05-04", i), what: "Bolt", cents: usd * 100 }), mine = [0, 1, 2].map((i) => line("Ash Mill", i, 10 + i));
  const setup = withWait({}, waitMark({ kind: "invoices", name: "week.csv", text: "a", rows: mine, at: "2026-06-01T00:00:00Z" }));
  const left = (rows, all = rows) => (withoutWait(setup, { id: "x", kind: "invoices", name: "week.csv", text: "b", rows, all }).waiting ?? []).length;
  const others = Array.from({ length: 31 }, (_, i) => line("Elm Street", i - 3, 5));
  assert.equal(left(others), 1);
  assert.equal(left(others, [...others, ...mine]), 0, "its lines are in, whichever file brought them");
  assert.equal(left(others, [...others, ...mine.slice(1), line("Ash Mill", 0, 99)]), 1, "one stands at another figure than it says");
  assert.equal(left([line("Ash Mill", 0, 99), ...mine.slice(1)]), 0, "and the newer file says that line itself");
  assert.doesNotMatch(JSON.stringify(setup), /Ash|Bolt|1000/, "nothing of a line can be read in the mark");
});

test("supplier bills that wait are said where what they buy is said, and on what leaves the screen", async () => {
  const co = await company(), bill = (d, usd) => ["Norden Steel", d, "Flat bar", 5, usd, usd * 5], heads = ["Vendor", "Bill Date", "Item", "Qty", "Unit Cost", "Amount"];
  await co.file("week 1.csv", text(0));
  await co.call("POST", "", { open: true });
  assert.equal((await co.file("bills.csv", csv([bill("2026-04-08", 10)], heads))).status, 200);
  const quiet = plain((await co.screen("thing=supplier&key=norden%20steel")).html);
  assert.doesNotMatch(quiet, /supplier bills reach/);
  assert.equal((await co.file("bills 2.csv", csv([bill("2026-04-08", 12)], heads))).status, 422);
  const says = /Your supplier bills reach Apr 8, 2026\. bills 2\.csv is waiting on an answer\./;
  for (const q of ["thing=supplier&key=norden%20steel", "thing=item", "q=what did we buy from norden steel in april 2026"]) assert.match(plain((await co.screen(q)).html), says, q);
  assert.doesNotMatch(plain((await co.screen("thing=customer")).html), /supplier bills reach/, "what customers owe has nothing to do with it");
  const inputs = await co.inputs(), named = businessFile(inputs, { thing: "supplier" }, {});
  assert.match(JSON.stringify(await readFile(named.bytes, { apart: true })), /supplier bills reach Apr 8, 2026/, "a download");
  const css = readFileSync(new URL("../../assets/owner.css", import.meta.url), "utf8");
  assert.match(css, /@media print \{[^@]*\.ow-app:has\(\.dc-paper\)[^@]*\.ow-main > \.ow-reach \{ display: none; \}/, "never on paper a customer is given");
});

test("a file that was not added is said by name until a file covers its days, and it never waits on an answer", () => {
  const row = (when, cents = 1000) => ({ who: "Ash Mill", when, what: "Bolt", cents }), got = (name, rows) => ({ kind: "invoices", name, text: name, rows });
  const mark = (name, rows) => ({ ...waitMark({ ...got(name, rows), at: "2026-06-15" }), away: { no: false, beside: false } });
  const setup = withWait(withWait({}, mark("a.csv", [row("2026-04-02"), row("2026-04-20", 2000)])), mark("b.csv", [row("2026-05-03", 3000), row("2026-05-09", 4000)])), view = waitingView(setup);
  assert.equal(view.line, "a.csv and b.csv weren't added.");
  assert.equal(view.help, "They have no invoice numbers, so Hubris can't tell which of their sales you already have. Send every sale from Apr 2, 2026 to May 9, 2026 in one file. With the invoice number column in it, you can send only the new ones after that.");
  assert.deepEqual([view.press, view.out], ["Send that export", "Let it go"]);
  const after = (rows) => waitingView(withoutWait(setup, got("c.csv", rows)))?.line ?? null;
  assert.equal(after([row("2026-04-05", 5), row("2026-04-30", 6)]), view.line, "days that only touch its own");
  assert.equal(after([row("2026-04-01", 5), row("2026-04-30", 6)]), "b.csv wasn't added.");
  assert.equal(after([row("2026-04-01", 5), row("2026-05-30", 6)]), null);
  assert.equal(waitingView(withoutWait(setup, view.files.map((f) => f.id))), null, "let go");
  // beside one that does wait on an answer, each keeps its own words
  const both = waitingView(withWait(setup, waitMark({ ...got("d.csv", [row("2026-06-01")]), at: "2026-06-15" })));
  assert.match(both.line, /waiting on one answer/); assert.match(both.help, /Send d\.csv again and answer there\. a\.csv and b\.csv weren't added\./);
});
