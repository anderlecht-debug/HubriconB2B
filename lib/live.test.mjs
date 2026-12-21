// Live connections, the part that joins and the drop folder (docs/build/LIVE.md). The database has its own file,
// lib/live_database.test.mjs, because it runs a real one.
import { test } from "node:test";
import assert from "node:assert/strict";
import { datesOf, isoDates, layer } from "./live.js";
import { isPublic, publicAddress } from "./live_net.js";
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
  const store = memoryStore({ clients: { c1: inputs } }), live = memoryLiveStore([{ ...conn, sealed: seal(KEY, conn, {}) }]);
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
  assert.match(r.said, /bank\.csv: That is a bank statement/);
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

test("an invoice the newest receivables report leaves out is not still called open", () => {
  const src = { c: "k", f: "ar.csv" }, was = [{ line: 2, invoice: "1", due: "2026-01-01", paid: null, open: true }, { line: 3, invoice: "2", due: "2026-01-01", paid: "2026-01-05", open: false }];
  const r = layer("receivables", was, [{ line: 2, invoice: "3", due: "2026-02-01", paid: null, open: true }], { src });
  assert.deepEqual(r.rows.map((x) => x.invoice), ["2", "3"]);
});

test("the map says which file and line a number came from", async () => {
  const f = folder({ "exports/nov.csv": inv(line("Acme", "1", "2026-11-01", "Bolt", 1, 1)) }), s = setup(f);
  await s.pass();
  const ont = ontologyOf(await s.store.inputs("c1"), "2026-11-30");
  assert.equal(ont.source(ont.things("order")[0]).lines[0].line, "exports/nov.csv, line 2");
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
