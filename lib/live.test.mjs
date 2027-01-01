// Live connections, the part that joins and the drop folder (docs/build/LIVE.md). The database has its own file,
// lib/live_database.test.mjs, because it runs a real one.
import { test } from "node:test";
import assert from "node:assert/strict";
import { compose, datesOf, isoDates } from "./live.js";
import { LiveError, isPublic, publicAddress } from "./live_net.js";
import { getFile, listFolder, sign } from "./live_folder.js";
import { memoryLiveStore, seal, unseal } from "./live_store.js";
import { readLive } from "./live_run.js";
import { memoryStore } from "./agent_store.js";
import { readAnyFile } from "./owner_route.js";
import { ontologyOf } from "./ontology.js";

const KEY = Buffer.alloc(32, 7).toString("base64url");
const HEAD = "Customer,Invoice No,Invoice Date,Product,Qty,Unit Price,Amount";
const inv = (...rows) => [HEAD, ...rows].join("\n");
const line = (who, no, day, what, qty, each) => [who, no, day, what, qty, each, qty * each].join(",");

/** A folder that answers as S3 does, counting what was asked of it. */
function folder(start = {}) {
  const files = new Map(), got = [];
  let clock = Date.parse("2026-12-01T00:00:00Z");
  const put = (key, text, at = null) => { clock += 60_000; files.set(key, { text, at: at ?? new Date(clock).toISOString(), v: (files.get(key)?.v ?? 0) + 1 }); };
  for (const [k, t] of Object.entries(start)) put(k, t);
  return { put, got, files, reach: {
    async listFolder() { return [...files].map(([key, f]) => ({ key, tag: `${key}@${f.v}`, at: f.at, bytes: f.text.length })); },
    async getFile(_s, key) { got.push(key); return files.get(key).text; },
  } };
}
function setup(f, inputs = {}) {
  const conn = { id: "k1", client_id: "c1", kind: "folder", name: "your drop folder" };
  const store = memoryStore({ clients: { c1: inputs } }), live = memoryLiveStore([{ ...conn, sealed: seal(KEY, conn, { bucket: "b" }) }]);
  let hour = 0;
  const pass = async () => (await readLive({ store, live, key: KEY, read: readAnyFile, reach: f.reach, now: () => new Date(Date.parse("2026-12-02T00:00:00Z") + hour++ * 3600_000) }))[0];
  const lines = async (kind = "invoices") => (await store.input("c1", kind))?.rows ?? [];
  const total = async (kind) => (await lines(kind)).reduce((n, r) => n + r.cents, 0);
  return { store, live, pass, lines, total };
}
const LATER = (h) => new Date(Date.parse("2026-12-02T00:30:00Z") + h * 3600_000).toISOString();

test("a folder is read once, and after that only the file that changed", async () => {
  const f = folder({ "a.csv": inv(line("Acme", "1", "2026-11-01", "Bolt", 10, 2)), "b.csv": inv(line("Bell", "2", "2026-11-02", "Nut", 5, 1)) }), s = setup(f);
  assert.deepEqual((await s.pass()).changed, { invoices: { added: 2, removed: 0 } });
  assert.deepEqual(f.got, ["a.csv", "b.csv"]);
  assert.deepEqual((await s.pass()).changed, {});
  assert.equal(f.got.length, 2, "nothing changed, so nothing was opened");
  f.put("c.csv", inv(line("Acme", "3", "2026-11-03", "Bolt", 1, 2)), LATER(1));
  assert.deepEqual((await s.pass()).changed, { invoices: { added: 1, removed: 0 } });
  assert.deepEqual(f.got.slice(2), ["c.csv"]);
  assert.equal(await s.total(), 2700);
});

test("an invoice sent again is the newest one, not two", async () => {
  const f = folder({ "a.csv": inv(line("Acme", "1", "2026-11-01", "Bolt", 10, 2), line("Acme", "1", "2026-11-01", "Nut", 1, 1)) }), s = setup(f);
  await s.pass();
  f.put("b.csv", inv(line("Acme", "1", "2026-11-01", "Bolt", 8, 2), line("ACME INC.", "2", "2026-11-09", "Bolt", 1, 2)), LATER(1));
  await s.pass();
  assert.equal(await s.total(), 1800);
  assert.equal(new Set((await s.lines()).map((r) => r.who)).size, 1, "one customer, however the second file spells it");
});

test("a file that only holds the last thirty days leaves the older lines, and a voided invoice goes", async () => {
  const f = folder({ "sales.csv": inv(line("Acme", "1", "2026-10-01", "Bolt", 1, 1), line("Acme", "2", "2026-11-05", "Bolt", 1, 2), line("Acme", "3", "2026-11-20", "Bolt", 1, 3)) }), s = setup(f);
  await s.pass();
  f.put("sales.csv", inv(line("Acme", "4", "2026-11-01", "Bolt", 1, 4), line("Acme", "3", "2026-11-20", "Bolt", 1, 3)), LATER(1));
  await s.pass();
  assert.deepEqual((await s.lines()).map((r) => r.invoice), ["1", "4", "3"]);
});

test("lines with no number: two alike in one file stay, the same lines in the next export are not added again", async () => {
  const bills = (...r) => ["Supplier,Bill Date,Product,Qty,Unit Cost,Amount", ...r].join("\n"), one = "Norden,2026-11-01,Resin,2,5,10";
  const f = folder({ "bills-1.csv": bills(one, one) }), s = setup(f);
  await s.pass();
  assert.equal((await s.lines("bills")).length, 2);
  f.put("bills-2.csv", bills(one, one, "Norden,2026-11-08,Resin,1,5,5"), LATER(1));
  await s.pass();
  assert.equal(await s.total("bills"), 2500);
});

test("the owner's own upload: older files fill in around it, a later upload stands and the folder is laid under it", async () => {
  const upload = readAnyFile(inv(line("Acme", "1", "2026-11-01", "Bolt", 9, 9))).rows;
  const f = folder({ "a.csv": inv(line("Acme", "1", "2026-11-01", "Bolt", 1, 1), line("Bell", "2", "2026-11-02", "Nut", 1, 1)) });
  const s = setup(f, { invoices: { name: "mine.csv", rows: upload, at: "2026-12-01T12:00:00Z" } });
  await s.pass();
  assert.equal(await s.total(), 8200, "invoice 1 as the owner sent it, invoice 2 from the folder");
  assert.equal((await s.lines())[0].line, 2, "the uploaded line keeps its own place in the owner's file");
  await s.store.putInput("c1", "invoices", { name: "newer.csv", rows: readAnyFile(inv(line("Acme", "1", "2026-11-01", "Bolt", 5, 5))).rows, at: "2026-12-02T00:30:00Z" });
  await s.pass();
  assert.equal(await s.total(), 2600, "the newer upload's invoice 1, and invoice 2 back from the folder");
});

test("dates day first: known from any file, and a file read the wrong way round before that is read again", async () => {
  const f = folder({ "a.csv": inv(line("Acme", "1", "05/11/2026", "Bolt", 1, 1)) }), s = setup(f);
  await s.pass();
  assert.equal((await s.lines())[0].when, "2026-05-11");
  f.put("b.csv", inv(line("Acme", "2", "25/11/2026", "Bolt", 1, 1)), LATER(1));
  await s.pass();
  assert.deepEqual((await s.lines()).map((r) => r.when), ["2026-11-05", "2026-11-25"]);
  assert.deepEqual(datesOf("Item Code,Date\n13-13-13,2026-01-02"), { d: false, m: false, vague: false }, "a fertiliser code is not a date");
  assert.match(isoDates('Date,"No, te"\n\n25/11/26,"a ""b"""', "d"), /^"Date","No, te"\n\n"2026-11-25","a ""b"""$/);
});

test("a bank statement and a file it can't read bring nothing, say so once, and are not opened again", async () => {
  const f = folder({ "bank.csv": "Date,Description,Amount,Balance\n2026-11-01,CHECK 101,-50.00,950.00\n2026-11-02,DEPOSIT,75.00,1025.00", "notes.csv": "a,b\n1,2", "scan.pdf": "%PDF" }), s = setup(f);
  const r = await s.pass();
  assert.deepEqual(r.changed, {});
  assert.match(r.said, /bank\.csv: It looks like a bank statement/);
  assert.match(r.said, /scan\.pdf: I read CSV and text exports/);
  assert.equal((await s.pass()).said, r.said);
  assert.deepEqual(f.got, ["bank.csv", "notes.csv"], "the PDF is never opened, the rest once");
  assert.equal(s.store.logs.filter((l) => l.what === "live_asks").length, 1);
});

test("one connection failing keeps what it had, says why once, and stops no other", async () => {
  const f = folder({ "a.csv": inv(line("Acme", "1", "2026-11-01", "Bolt", 1, 1)) }), s = setup(f);
  const other = { id: "k2", client_id: "c2", kind: "folder", name: "theirs" };
  s.live.all.set("k2", { ...other, state: {}, said: null, sealed: seal(KEY, other, { theirs: true }) });
  await s.store.putInput("c2", "setup", { rows: {}, at: null });
  const list = f.reach.listFolder;
  f.reach.listFolder = async (x) => { if (!x.theirs) throw new Error("secret-host refused"); return list(x); };
  for (let i = 0; i < 2; i++) {
    const out = await readLive({ store: s.store, live: s.live, key: KEY, read: readAnyFile, reach: f.reach, now: () => new Date("2026-12-03T00:00:00Z") });
    assert.deepEqual(out.map((o) => o.ok), [false, true]);
    assert.doesNotMatch(out[0].said, /secret-host/);
  }
  assert.equal(s.store.logs.filter((l) => l.what === "live_failed").length, 1);
  assert.equal((await s.store.input("c2", "invoices")).rows.length, 1);
  assert.equal(await s.store.input("c1", "invoices"), null, "one business's folder never reaches another");
});

test("read twice after a pass that died before it was written down changes nothing", async () => {
  const f = folder({ "a.csv": inv(line("Acme", "1", "2026-11-01", "Bolt", 1, 1)), "b.csv": "Supplier,Bill Date,Amount\nNorden,2026-11-01,5\nNorden,2026-11-01,5" }), s = setup(f);
  await s.pass();
  s.live.all.get("k1").state = {};
  assert.deepEqual((await s.pass()).changed, {});
});

const shown = async (s, kind) => (await s.lines(kind)).map((r) => [r.src?.f.replace(/^b\//, "") ?? "upload", r.invoice ?? r.bill ?? "-", r.when, r.cents / 100].join(" ")).sort();
const both = async (kind, a, b) => { const f = folder({ "a.csv": a }), s = setup(f); await s.pass(); f.put("b.csv", b, LATER(1)); await s.pass(); return shown(s, kind); };

test("what a number said twice is, and is not", async () => {
  assert.deepEqual(await both("invoices", inv(line("Acme", "100", "2026-11-01", "Bolt", 1, 500)), inv(line("Acme", "100", "2026-11-09", "Bolt", -1, 50))),
    ["a.csv 100 2026-11-01 500", "b.csv 100 2026-11-09 -50"], "a credit naming its invoice does not wipe it");
  assert.deepEqual(await both("invoices", inv(line("Bell", "99", "2026-11-01", "Nut", 1, 5), line("Acme", "100", "2026-11-01", "Bolt", 1, 500)), inv(line("Acme", "100", "2026-11-01", "Washer", 1, 20), line("Cody", "101", "2026-11-02", "Nut", 1, 7))),
    ["a.csv 100 2026-11-01 500", "a.csv 99 2026-11-01 5", "b.csv 100 2026-11-01 20", "b.csv 101 2026-11-02 7"], "an invoice cut in two by the end of one file goes on in the next");
  assert.equal((await both("invoices", inv(line("Acme", "1", "2025-01-05", "Bolt", 1, 1)), inv(line("Acme", "1", "2026-01-05", "Bolt", 1, 1)))).length, 2, "numbers that begin again each year");
  assert.equal((await both("invoices", inv(line("Acme", "1", "2026-11-01", "Bolt", 1, 1)), inv(line("Acme", "2", "2026-11-01", "Bolt", 1, 1)))).length, 2, "two orders alike but for their number");
});

test("a bill corrected in the next export is one bill, with a number or without", async () => {
  const plain = (...r) => ["Supplier,Bill Date,Product,Qty,Unit Cost,Amount", ...r].join("\n"), numbered = (...r) => ["Supplier,Bill No,Bill Date,Product,Amount", ...r].join("\n");
  assert.deepEqual(await both("bills", plain("Norden,2026-11-01,Resin,2,5,10"), plain("Norden Inc,2026-11-01,Resin,2,4,8")), ["b.csv - 2026-11-01 8"]);
  assert.deepEqual(await both("bills", numbered("Norden,B1,2026-11-01,Resin,10"), numbered("Norden,B1,2026-11-03,Hardener,8", "Norden,B1,2026-11-03,Resin,2")), ["b.csv B1 2026-11-03 2", "b.csv B1 2026-11-03 8"]);
});

test("the newest invoice voided goes when the file is sent again", async () => {
  const f = folder({ "sales.csv": inv(line("Acme", "1", "2026-11-01", "Bolt", 1, 1), line("Acme", "2", "2026-11-05", "Bolt", 1, 900)) }), s = setup(f);
  await s.pass();
  f.put("sales.csv", inv(line("Acme", "1", "2026-11-01", "Bolt", 1, 1)), LATER(1));
  await s.pass();
  assert.deepEqual(await shown(s), ["sales.csv 1 2026-11-01 1"]);
  f.put("sales.csv", inv(line("Acme", "3", "2026-10-03", "Bolt", 1, 3)), LATER(2));
  await s.pass();
  assert.deepEqual(await shown(s), ["sales.csv 1 2026-11-01 1", "sales.csv 3 2026-10-03 3"], "October run again after November leaves November");
});

test("the owner's newer upload corrects and adds, and a line it lacks stays", async () => {
  const head = "Supplier,Bill Date,Product,Qty,Unit Cost,Amount", bills = (...r) => readAnyFile([head, ...r].join("\n")).rows;
  const f = folder({ "bills.csv": [head, "Norden,2026-11-01,Resin,2,5,10", "Norden,2026-11-01,Glue,1,3,3", "Norden,2026-11-01,Glue,1,3,3", "Norden,2026-10-01,Resin,2,5,10"].join("\n") }), s = setup(f);
  await s.pass();
  await s.store.putInput("c1", "bills", { name: "mine", rows: bills("Norden Inc,2026-11-01,Resin,2,4,8", "Norden,2026-11-01,Glue,1,3,3", "Other,2026-11-01,Glue,1,4,4"), at: LATER(0) });
  await s.pass();
  assert.deepEqual(await shown(s, "bills"), ["bills.csv - 2026-10-01 10", "bills.csv - 2026-11-01 3", "upload - 2026-11-01 3", "upload - 2026-11-01 4", "upload - 2026-11-01 8"], "the resin at its new price, both lots of glue once each");
  const n = f.got.length;
  await s.pass();
  assert.equal(f.got.length, n, "and nothing is opened again for it");
});

test("an upload of many files joined never erases what a folder brought for the days between them", async () => {
  const sale = (day, no) => line("Acme", String(no), day, "Bolt", 1, 1), days = Array.from({ length: 12 }, (_, i) => `2026-${String(i + 1).padStart(2, "0")}-10`);
  const f = folder({ "year.csv": inv(...days.map((d, i) => sale(d, i + 1)), line("Bell", "50", "2026-03-10", "Nut", 1, 7)) }), s = setup(f);
  await s.pass();
  // January to October and December, sent a file at a time (lib/file_history.js marks what each brought); no November
  const mine = readAnyFile(inv(...days.filter((_, i) => i !== 10).map((d) => sale(d, Number(d.slice(5, 7)))))).rows.map((r, i) => (i ? { ...r, from: { file: "invoices.csv", line: 2 }, ...(i === 10 ? { last: "new" } : {}) } : r));
  await s.store.putInput("c1", "invoices", { name: "invoices.csv and 1 newer file", rows: mine, at: LATER(0) });
  await s.pass();
  assert.deepEqual((await shown(s)).filter((x) => !x.startsWith("upload")), ["year.csv 11 2026-11-10 1", "year.csv 50 2026-03-10 7"]);
  assert.equal(await s.total(), 1900, "every sale once");
});

test("which upload brought a line does not make it another line", async () => {
  const head = "Supplier,Bill Date,Product,Qty,Unit Cost,Amount\nNorden,2026-11-01,Resin,2,5,10", s = setup(folder({ "bills.csv": head }));
  await s.pass();
  await s.store.putInput("c1", "bills", { name: "mine", rows: readAnyFile(head).rows.map((r) => ({ ...r, from: { file: "mine.csv", line: 2 }, last: "new" })), at: LATER(0) });
  await s.pass();
  assert.deepEqual(await shown(s, "bills"), ["upload - 2026-11-01 10"]);
});

test("a file taken out of the folder keeps its lines, and they turn round when a later file proves the dates", async () => {
  const f = folder({ "old.csv": inv(line("Acme", "1", "05/11/2026", "Bolt", 1, 1)) }), s = setup(f);
  await s.pass();
  f.files.delete("old.csv");
  f.put("new.csv", inv(line("Acme", "2", "25/11/2026", "Bolt", 1, 1)), LATER(1));
  await s.pass();
  assert.deepEqual((await shown(s)), ["new.csv 2 2026-11-25 1", "old.csv 1 2026-11-05 1"]);
});

test("one file the wrong way round, or one that can't be opened, does not stop the folder", async () => {
  const f = folder({ "a.csv": inv(line("Acme", "1", "11/20/2026", "Bolt", 1, 1)), "b.csv": inv(line("Acme", "2", "11/05/2026", "Bolt", 1, 1)) }), s = setup(f), get = f.reach.getFile;
  await s.pass();
  f.put("bad.csv", inv(line("Acme", "3", "25/11/2026", "Bolt", 1, 1)), LATER(1));
  assert.match((await s.pass()).said, /b\.csv: I can't tell whether its dates/);
  f.files.delete("bad.csv");
  assert.equal((await s.pass()).said, null);
  f.put("locked.csv", "x", LATER(3)); f.put("c.csv", inv(line("Acme", "4", "12/01/2026", "Bolt", 1, 1)), LATER(3));
  f.reach.getFile = async (x, k) => { if (k === "locked.csv") throw new LiveError("It is not allowed.", { one: true }); return get(x, k); };
  assert.equal((await s.pass()).said, "locked.csv: It is not allowed.");
  assert.deepEqual((await s.lines()).map((r) => r.when), ["2026-11-05", "2026-11-20", "2026-11-25", "2026-12-01"]);
});

test("two stock counts of one day are said, not swapped back and forth", async () => {
  const count = (n) => `SKU,On Hand,Count Date\nA,${n},2026-12-01`, f = folder({ "east.csv": count(5), "west.csv": count(9) }), s = setup(f);
  assert.match((await s.pass()).said, /east\.csv: I hold one stock count at a time/);
  assert.deepEqual((await s.pass()).changed, {});
  assert.deepEqual((await s.lines("stock_count")).map((r) => r.onHand), [9]);
});

test("the same export run again with another time printed on it is no news", async () => {
  const run = (t) => `Report run,${t}\n${inv(line("Acme", "1", "2026-11-01", "Bolt", 1, 1))}`, f = folder({ "a.csv": run("08:00") }), s = setup(f);
  await s.pass();
  f.put("a.csv", run("09:00"), LATER(1));
  assert.deepEqual((await s.pass()).changed, {});
  assert.equal(s.store.logs.filter((l) => l.what === "live_read").length, 1);
});

test("an upload that lands while a pass is saving is never written over", async () => {
  const f = folder({ "a.csv": inv(line("Acme", "1", "2026-11-01", "Bolt", 1, 1)) }), s = setup(f), swap = s.store.swapInput;
  s.store.swapInput = async function (...a) {
    s.store.swapInput = swap;
    await s.store.putInput("c1", "invoices", { name: "mine", rows: readAnyFile(inv(line("Owner", "8", "2026-11-20", "Bolt", 1, 9))).rows, at: LATER(0) });
    return swap.apply(s.store, a);
  };
  assert.match((await s.pass()).said, /came in while I was reading/);
  await s.pass();
  assert.deepEqual(await shown(s), ["a.csv 1 2026-11-01 1", "upload 8 2026-11-20 9"]);
});

test("an invoice the newest receivables report leaves out is not still called open", () => {
  const was = [{ line: 2, invoice: "1", due: "2026-01-01", paid: null, open: true }, { line: 3, invoice: "2", due: "2026-01-01", paid: "2026-01-05", open: false }];
  const r = compose("receivables", [{ id: "a", at: "2026-01-06", rows: was }, { id: "b", at: "2026-02-06", rows: [{ line: 2, invoice: "3", due: "2026-02-01", paid: null, open: true }] }]);
  assert.deepEqual(r.rows.map((x) => x.invoice), ["3", "2"]);
});

test("the map says which file and line a number came from", async () => {
  const f = folder({ "exports/nov.csv": inv(line("Acme", "1", "2026-11-01", "Bolt", 1, 1)) }), s = setup(f);
  await s.pass();
  const ont = ontologyOf(await s.store.inputs("c1"), "2026-11-30");
  assert.equal(ont.source(ont.things("order")[0]).lines[0].line, "b/exports/nov.csv, line 2");
});

test("a login opens only in its own row, with its own key", () => {
  const conn = { id: "k1", client_id: "c1" }, sealed = seal(KEY, conn, { password: "hunter2" });
  assert.doesNotMatch(sealed, /hunter2/);
  assert.deepEqual(unseal(KEY, { ...conn, sealed }), { password: "hunter2" });
  assert.throws(() => unseal(KEY, { ...conn, client_id: "c2", sealed }));
  assert.throws(() => unseal(Buffer.alloc(32, 8).toString("base64url"), { ...conn, sealed }));
  assert.throws(() => seal("short", conn, {}), /32 bytes/);
});

test("an address inside a private network is refused, whatever its name", async () => {
  for (const ip of ["127.0.0.1", "10.1.2.3", "169.254.169.254", "192.168.1.5", "172.20.0.1", "100.64.0.1", "0.0.0.0", "::1", "fd00::1", "fe80::1", "::ffff:10.0.0.1", "2002:a00:1::"]) assert.equal(isPublic(ip), false, ip);
  for (const ip of ["8.8.8.8", "2606:4700::1111"]) assert.equal(isPublic(ip), true, ip);
  await assert.rejects(publicAddress("db.example.com", { find: async () => [{ address: "8.8.8.8", family: 4 }, { address: "10.0.0.5", family: 4 }] }), /private network/);
  await assert.rejects(publicAddress("postgres://reader:hunter2@db.example.com/shop"), (e) => !/hunter2/.test(e.message), "a password pasted into the address is never said back");
});

test("the folder's requests: signed as Amazon's own worked example, paged, and only ever a GET", async () => {
  // docs.aws.amazon.com, "Authenticating Requests: Using the Authorization Header (AWS Signature Version 4)", GET Bucket (List Objects)
  const h = sign({ region: "us-east-1", accessKeyId: "AKIAIOSFODNN7EXAMPLE", secretAccessKey: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY" },
    new URL("https://examplebucket.s3.amazonaws.com/?max-keys=2&prefix=J"), new Date("2013-05-24T00:00:00Z"));
  assert.match(h.authorization, /Signature=34b48302e7b5fa45bde8084f4b7868a86f0a534bc59db6670ed5711ef69dc6f7$/);

  const s = { endpoint: "https://s3.example.com", region: "us-east-1", bucket: "drop", prefix: "hub/", accessKeyId: "a", secretAccessKey: "b" }, asked = [];
  const obj = (k) => `<Contents><Key>${k}</Key><LastModified>2026-12-01T00:00:00.000Z</LastModified><ETag>&quot;e&quot;</ETag><Size>5</Size></Contents>`;
  const send = async (url) => { asked.push(url.href); return url.pathname !== "/drop" ? { status: 200, body: "text" } : url.searchParams.get("continuation-token") ? { status: 200, body: `<R><IsTruncated>false</IsTruncated>${obj("hub/B &amp; C.csv")}</R>` }
    : { status: 200, body: `<R><IsTruncated>true</IsTruncated><NextContinuationToken>t+1=</NextContinuationToken>${obj("hub/a.csv")}</R>` }; };
  assert.deepEqual((await listFolder(s, { send })).map((f) => f.key), ["hub/a.csv", "hub/B & C.csv"]);
  assert.equal(await getFile(s, "hub/B & C.csv", { send }), "text");
  assert.equal(asked.at(-1), "https://s3.example.com/drop/hub/B%20%26%20C.csv");
  await assert.rejects(listFolder(s, { send: async () => ({ status: 403, body: "" }) }), /key was refused/);
  await assert.rejects(listFolder({ ...s, endpoint: "http://s3.example.com" }, { send }), /https/);
});

test("a customer's number under Ref, a file a week in the folder: nothing is lost, the question stands beside it, and the answer mends it", async () => {
  const head = "Customer,Ref,Invoice Date,Product,Qty,Unit Price,Amount", week = (k) => [head, line("Acme", "C-100", `2026-10-${String(5 + k * 7).padStart(2, "0")}`, "Bolt", k + 1, 10), line("Bell", "C-101", `2026-10-${String(6 + k * 7).padStart(2, "0")}`, "Bolt", k + 2, 10)].join("\n");
  const f = folder({ "w0.csv": week(0) }), s = setup(f);
  await s.pass();
  let usd = 30;
  for (let k = 1; k < 4; k++) {
    f.put(`w${k}.csv`, week(k), LATER(k)); usd += (2 * k + 3) * 10;
    const r = await s.pass();
    assert.equal(await s.total(), usd * 100, `file ${k}`);
    assert.match(r.said, /is Ref the invoice number\? C-100 stands on more than one day/);
  }
  // the same file under its own name, a week later: the week before it stays
  f.put("w3.csv", week(4).replace("2026-10-33", "2026-11-02").replace("2026-10-34", "2026-11-03"), LATER(9)); usd += 110;
  await s.pass();
  assert.equal(await s.total(), usd * 100, "a file kept up under one name");
  const [c] = await s.live.connections("c1");
  assert.deepEqual(c.state.numbers.map(({ kind, heading }) => ({ kind, heading })), [{ kind: "invoices", heading: "Ref" }]);
  // said not to be: nothing more is asked, and nothing changes
  await s.store.putInput("c1", "setup", { rows: { numbers: { invoices: { ref: { heading: "Ref", is: false } } } }, at: LATER(10) });
  assert.equal((await s.pass()).said, null);
  assert.equal(await s.total(), usd * 100);
  assert.ok((await s.lines()).every((r) => r.invoice == null));
});

test("said to be the invoice's number, what stood under Ref is used again without the folder being read again", async () => {
  const head = "Customer,Ref,Invoice Date,Product,Qty,Unit Price,Amount";
  const f = folder({ "a.csv": [head, line("Acme", "2001", "2026-10-05", "Bolt", 1, 10)].join("\n"), "b.csv": [head, line("Acme", "2001", "2026-10-08", "Bolt", -1, 10), line("Acme", "2002", "2026-10-09", "Nut", 1, 10)].join("\n") }), s = setup(f);
  assert.match((await s.pass()).said, /2001 stands on more than one day/);
  await s.store.putInput("c1", "setup", { rows: { numbers: { invoices: { ref: { heading: "Ref", is: true } } } }, at: LATER(10) });
  const opened = f.got.length;
  assert.equal((await s.pass()).said, null);
  assert.equal(f.got.length, opened);
  assert.deepEqual((await s.lines()).map((r) => r.invoice).sort(), ["2001", "2001", "2002"]);
});

test("an invoice under its own number again, two weeks on: both count and it is asked beside the folder; a day or a week off it is that invoice", async () => {
  const file = (day, qty, no = "102", what = "Pin") => inv(line("Dell Works", no, day, what, qty, 10), line("Bell", `9${qty}`, day, "Nut", 1, 1));
  for (const [day, asks, is, left] of [["2026-11-02", 0], ["2026-11-09", 0], ["2026-11-16", 1, true, [3000]], ["2026-11-16", 1, false, [3000, 5000]]]) {
    const f = folder({ "a.csv": file("2026-11-02", 5) }), s = setup(f);
    await s.pass();
    f.put("b.csv", file(day, 3), LATER(1));
    const r = await s.pass(), [c] = await s.live.connections("c1"), dell = async () => (await s.lines()).filter((x) => x.who === "Dell Works").map((x) => x.cents).sort();
    assert.equal(c.state.pairs?.length ?? 0, asks, day);
    assert.deepEqual(await dell(), asks ? [3000, 5000] : [3000], day);
    if (!asks) continue;
    assert.match(r.said, /One number stands on two days for the same customer or supplier.*both count/);
    assert.equal(c.state.pairs[0].say, "Dell Works, 102: $50.00 on Nov 2, 2026 and $30.00 on Nov 16, 2026. One, or two?");
    await s.store.putInput("c1", "setup", { rows: { pairs: { invoices: { [c.state.pairs[0].key]: is } } }, at: LATER(2) });
    assert.equal((await s.pass()).said, null);
    assert.deepEqual(await dell(), left);
  }
});

test("a file kept up under one name throws nothing away: what its older version said comes back when the column is not the number", async () => {
  const head = "Customer,Ref,Invoice Date,Product,Qty,Unit Price,Amount", week = (k) => [head, line("Acme", "C-100", `2026-10-0${1 + k}`, "Bolt", k + 1, 10)].join("\n");
  const f = folder({ "now.csv": week(0) }), s = setup(f);
  await s.store.putInput("c1", "setup", { rows: { numbers: { invoices: { ref: { heading: "Ref", is: true } } }, pairs: {} }, at: LATER(0) });
  await s.pass();
  for (let k = 1; k < 3; k++) { f.put("now.csv", week(k), LATER(k)); await s.pass(); }
  await s.store.putInput("c1", "setup", { rows: { numbers: { invoices: { ref: { heading: "Ref", is: false } } } }, at: LATER(5) });
  await s.pass();
  assert.equal(await s.total(), 6000);
});
