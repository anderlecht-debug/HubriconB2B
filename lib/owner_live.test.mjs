// The owner's switch for a drop folder (lib/owner_live.js, docs/build/LIVE.md), through POST /api/owner, on Henderson
// Supply's made-up invoices and a folder made here. Every business, key and figure is invented; nothing leaves the process.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { handleOwner, readAnyFile } from "./owner_route.js";
import { readLive } from "./live_run.js";
import { memoryStore } from "./agent_store.js";
import { memoryLiveStore, supabaseLiveStore, unseal } from "./live_store.js";
import { MAX_LIVE, liveList, settingsOf } from "./owner_live.js";
import { livePanel } from "./owner_live_page.js";
import { mayInSitting } from "./sitting.js";
import { fakeDb } from "./checkout_fakes.mjs";
import { NOT_YOURS, ROLES } from "./access.js";
import { businessHref } from "./owner_business.js";
import { LiveError } from "./live_net.js";
import { importInvoices } from "./importer.js";

const [head, ...sold] = readFileSync(new URL("../scripts/fixtures/henderson/MADE-UP-henderson-invoice-lines.csv", import.meta.url), "utf8").trim().split("\n");
const cut = (from, to) => [head, ...sold.filter((l) => { const d = l.split(",")[1]; return d >= from && d < to; })].join("\n");
const ROWS = (text) => importInvoices(text).rows.length;
const KEY = Buffer.alloc(32, 7).toString("base64url"), SECRET = "made-up-secret-9f3";
const FOLDER = { address: "https://s3.us-east-2.amazonaws.com/", folder: "acme-exports/daily/", keyId: "AKIAMADEUP", secret: SECRET };

function world({ files = {}, on = true, users = { t1: "c1" }, people = [] } = {}) {
  const store = memoryStore({ clients: { c1: { invoices: { name: "old.csv", rows: importInvoices(cut("2025-01", "2026-08")).rows, at: "2026-08-01T00:00:00Z" } }, c2: {} } });
  const live = memoryLiveStore(), w = { files, store, live, refuse: null, asked: [], at: Date.parse("2026-12-21T15:00:00Z") };
  const db = fakeDb({ clients: [{ id: "c1", company_name: "Henderson Supply" }, { id: "c2", company_name: "Other Works" }], client_users: Object.values(users).map((client_id) => ({ user_id: `u-${client_id}`, client_id })),
    business_people: people.map((p) => ({ id: p.role, client_id: "c1", user_id: p.role, email: `${p.role}@henderson.example`, name: p.role, sees_costs: ROLES[p.role].costs, sees_prices: ROLES[p.role].prices, removed_at: null, ...p })) },
  { sessions: { ...Object.fromEntries(Object.entries(users).map(([t, c]) => [t, { id: `u-${c}`, email: `${c}@owner.example` }])), ...Object.fromEntries(people.map((p) => [p.role, { id: p.role, email: `${p.role}@henderson.example` }])) } });
  const reach = { listFolder: async (s) => { w.asked.push(s); if (w.refuse) throw new LiveError(w.refuse); return Object.entries(w.files).filter(([k]) => k.startsWith(s.prefix)).map(([key, f]) => ({ key, tag: `${f.length}`, at: "2026-12-01T00:00:00Z", bytes: f.length })); },
    getFile: async (_s, k) => w.files[k] };
  w.reach = reach;
  w.call = async (body, { query = "", token = "t1" } = {}) => {
    w.at += 60_000;
    const r = await handleOwner(new Request(`https://www.hubricon.com/api/owner${query}`, { method: body ? "POST" : "GET", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined }),
      { env: { SUPABASE_URL: "x", SUPABASE_SERVICE_ROLE_KEY: "x", HUBRIS_LIVE: on ? "on" : "", HUBRIS_LIVE_OTHER: "on", LIVE_KEY: KEY }, db, makeStore: () => store, makeLive: () => live, reach, now: () => new Date(w.at) });
    return { status: r.status, data: await r.json() };
  };
  w.on = (folder = {}, o) => w.call({ live: { do: "on", folder: { ...FOLDER, ...folder } } }, o);
  w.held = async () => (await store.inputs("c1")).rows.length;
  return w;
}
const AUG = cut("2026-08", "2026-09"), SEP = cut("2026-09", "2026-10");

test("switched off, none of it is there: the app is told nothing and a request is turned away", async () => {
  const w = world({ on: false });
  assert.deepEqual((await w.call(null, { query: "?live=1" })).data, { live: null });
  assert.equal((await w.on()).status, 400);
  assert.equal(w.asked.length, 0);
});

test("a setup sitting can't see it or turn it on", () => {
  assert.equal(mayInSitting("GET", "https://x/api/owner?live=1"), false);
  assert.equal(mayInSitting("POST", "https://x/api/owner", { live: { do: "on" } }), false);
});

test("turned on: opened first, read there and then, its key sealed and in no answer and no log", async () => {
  const w = world({ files: { "daily/aug.csv": AUG, "daily/sep.csv": SEP, "other/x.csv": "no" } }), before = await w.held();
  const r = await w.on();
  assert.equal(r.status, 200, r.data.say);
  assert.equal(await w.held(), before + ROWS(AUG) + ROWS(SEP));
  assert.match(r.data.said, /^It's on\. .* I read its 2 files: [\d,]+ lines of invoices\.$/);
  assert.deepEqual(r.data.live.list.map((c) => [c.name, c.files, c.said]), [["acme-exports/daily", 2, null]]);
  const [conn] = await w.live.connections("c1");
  assert.deepEqual(unseal(KEY, conn), { endpoint: "https://s3.us-east-2.amazonaws.com", region: "us-east-2", bucket: "acme-exports", prefix: "daily/", accessKeyId: "AKIAMADEUP", secretAccessKey: SECRET });
  for (const x of [r.data, conn, await w.store.recent("c1", 50), (await w.call(null, { query: "?live=1" })).data]) assert.doesNotMatch(JSON.stringify(x), /made-up-secret|AKIAMADEUP/);
});

test("a folder that can't be opened is kept nowhere and says why", async () => {
  const w = world(); w.refuse = "The drop folder's key was refused.";
  const r = await w.on();
  assert.deepEqual([r.status, r.data.say, w.live.all.size], [422, "The drop folder's key was refused. Nothing was kept.", 0]);
});

test("the same folder again is the same connection with its new key; a sixth is refused", async () => {
  const w = world({ files: { "daily/aug.csv": AUG } });
  await w.on(); const held = await w.held();
  const again = await w.on({ secret: "another-one" });
  assert.match(again.data.said, /^The new key works\./);
  assert.equal(w.live.all.size, 1);
  assert.equal(await w.held(), held, "nothing counted twice");
  for (let i = 1; i < MAX_LIVE; i++) assert.equal((await w.on({ folder: `acme/${i}` })).status, 200);
  assert.equal((await w.on({ folder: "acme/more" })).status, 422);
  assert.equal((await w.on()).status, 200, "one already on can still be given a new key");
});

test("a large folder is left to the hourly pass, and an empty one says so", async () => {
  const w = world({ files: Object.fromEntries(Array.from({ length: 41 }, (_, i) => [`daily/${i}.csv`, AUG])) }), before = await w.held();
  assert.match((await w.on()).data.said, /41 files in it, so the first read comes within the hour/);
  assert.equal(await w.held(), before);
  assert.match((await w.on({ folder: "acme/none" })).data.said, /empty today/);
});

test("turned off: its key is gone, what it brought stays, and only its own business can do it", async () => {
  const w = world({ files: { "daily/aug.csv": AUG }, users: { t1: "c1", t2: "c2" } });
  const id = (await w.on()).data.live.list[0].id, held = await w.held();
  assert.deepEqual((await w.call(null, { query: "?live=1", token: "t2" })).data, { live: { list: [], others: true } });
  assert.equal((await w.call({ live: { do: "off", id } }, { token: "t2" })).status, 404);
  assert.equal(w.live.all.size, 1);
  const r = await w.call({ live: { do: "off", id } });
  assert.deepEqual([r.status, r.data.live.list, w.live.all.size, await w.held()], [200, [], 0, held]);
  assert.equal((await w.call({ live: { do: "off", id } })).status, 404);
});

test("the owner's own file joins what the folder brought at once, while it is on and after it is off", async () => {
  const w = world({ files: { "daily/aug.csv": AUG } }), old = await w.held();
  const id = (await w.on()).data.live.list[0].id, send = (text) => w.call({ file: { name: "mine.csv", text } });
  assert.equal((await send(SEP)).status, 200);
  assert.equal(await w.held(), old + ROWS(AUG) + ROWS(SEP), "the owner's newest file joins their last one, and the folder's stays");
  await w.call({ live: { do: "off", id } });
  await send(cut("2026-10", "2026-11"));
  assert.equal(await w.held(), old + ROWS(AUG) + ROWS(SEP) + ROWS(cut("2026-10", "2026-11")));
});

test("what the owner types is read as they would have it, and what is wrong is said beside its box", () => {
  const s = (x) => settingsOf({ ...FOLDER, ...x });
  assert.equal(s({ address: "acme.s3.eu-west-1.amazonaws.com" }).settings.endpoint, "https://s3.eu-west-1.amazonaws.com");
  assert.equal(s({ address: "abc.r2.cloudflarestorage.com" }).settings.region, "auto");
  assert.equal(s({ address: "files.example.com:9000" }).settings.endpoint, "https://files.example.com:9000");
  assert.deepEqual([s({ folder: "s3://acme" }).settings.bucket, s({ folder: "s3://acme" }).settings.prefix], ["acme", ""]);
  for (const [x, field] of [[{ address: "http://s3.example.com" }, "address"], [{ address: "" }, "address"], [{ address: "https://me:pw@s3.example.com" }, "address"], [{ folder: "" }, "folder"], [{ folder: "a/../b" }, "folder"], [{ keyId: "" }, "keyId"], [{ secret: "two words" }, "secret"], [{ address: 7 }, "address"]]) {
    const r = s(x); assert.equal(r.field, field, JSON.stringify(x)); assert.doesNotMatch(r.say, /pw/);
  }
});

test("the screen: nothing a folder or its files are called is taken as markup, and a typed secret is never drawn back", () => {
  const list = liveList([{ id: "1", kind: "folder", name: "<img src=x>", read_at: null, said: "<b>", state: {} }]);
  assert.doesNotMatch(livePanel(list), /<img|lv-said"><b>/);
  assert.doesNotMatch(livePanel([], { open: true, typed: { secret: "shh", address: '"><i>' } }), /shh|"><i>/);
});

test("the database is asked for one business's connections, and cuts only its own", async () => {
  const seen = [];
  const q = new Proxy({}, { get: (_t, k) => (k === "then" ? (d) => d({ data: [], error: null }) : (...a) => { seen.push([k, ...a]); return q; }) });
  const live = supabaseLiveStore({ from: (t) => { seen.push(["from", t]); return q; } });
  await live.connections("c1"); assert.ok(seen.some((s) => s[0] === "eq" && s[1] === "client_id" && s[2] === "c1"));
  seen.length = 0; await live.drop("k", "c1");
  assert.deepEqual(seen, [["from", "hubris_connections"], ["delete"], ["eq", "id", "k"], ["eq", "client_id", "c1"]]);
  seen.length = 0; await live.put({ id: "k", client_id: "c1", kind: "folder", name: "n", sealed: "s", state: { files: {} } });
  assert.deepEqual(Object.keys(seen[1][1]), ["id", "client_id", "kind", "name", "sealed", "said"], "what it has read is left as it was");
});

// What a reviewer broke on 2026-12-21, each held here.
const slashed = (text, way) => text.split("\n").map((l, i) => { if (!i) return l; const c = l.split(","), [y, m, d] = c[1].split("-"); c[1] = way === "d" ? `${d}/${m}/${y}` : `${m}/${d}/${y}`; return c.join(","); }).join("\n");
const pass = (w) => readLive({ store: w.store, live: w.live, key: KEY, read: readAnyFile, reach: w.reach, now: () => new Date(w.at += 3600_000) });

test("which way round a folder's dates run stays settled when the owner sends a file or turns on a second folder", async () => {
  const days = async (w) => [...new Set((await w.store.inputs("c1")).rows.filter((r) => r.src?.f.endsWith("early-sep.csv")).map((r) => r.when))].sort();
  for (const next of [(w) => w.call({ file: { name: "oct.csv", text: cut("2026-10", "2026-11") } }), (w) => w.on({ folder: "other/x" })]) for (const old of [1, 2]) {
    const w = world({ files: Object.fromEntries([2, 3].slice(0, old).map((m) => [`daily/old${m}.csv`, slashed(cut(`2026-0${m}-13`, `2026-0${m}-20`), "m")])) });
    await w.on();
    w.files = { "daily/aug.csv": slashed(cut("2026-08-13", "2026-08-21"), "d"), "daily/early-sep.csv": slashed(cut("2026-09-01", "2026-09-06"), "d"), "x/nov.csv": cut("2026-11", "2026-12") };
    await pass(w);
    const before = await days(w); assert.ok(before.length && before.every((d) => d >= "2026-09-01" && d < "2026-09-06"), before.join());
    assert.equal((await next(w)).status, 200);
    assert.deepEqual(await days(w), before);
  }
});

test("a log that can't be written changes nothing the owner did", async () => {
  const w = world({ files: { "daily/aug.csv": AUG } }), error = console.error; console.error = () => {};
  try { const log = w.store.log; w.store.log = async () => { throw new Error("down"); }; const r = await w.on(); w.store.log = log; assert.equal(r.status, 200); assert.equal(r.data.live.list.length, 1); } finally { console.error = error; }
});

test("a file whose joining failed is joined by the hourly pass, even with every folder off", async () => {
  const w = world({ files: { "daily/aug.csv": AUG } }), old = await w.held(), error = console.error; console.error = () => {};
  try {
    await w.call({ live: { do: "off", id: (await w.on()).data.live.list[0].id } });
    const { parts } = w.live; w.live.parts = async () => { throw new Error("down"); };
    await w.call({ file: { name: "sep.csv", text: SEP } }); assert.equal(await w.held(), old + ROWS(SEP));
    w.live.parts = parts; await pass(w);
    assert.equal(await w.held(), old + ROWS(SEP) + ROWS(AUG));
  } finally { console.error = error; }
});

test("turned off while it is being read, it brings nothing more and is not said to be on", async () => {
  const w = world({ files: { "daily/aug.csv": AUG, "daily/sep.csv": SEP } }), before = await w.held(), { getFile } = w.reach;
  w.reach.getFile = async (s, k) => { for (const c of await w.live.connections("c1")) await w.live.drop(c.id, "c1"); return getFile(s, k); };
  const r = await w.on();
  assert.deepEqual([r.data.live.list, await w.held()], [[], before]);
  assert.match(r.data.said, /turned off again/);
});

test("two folders and an upload may hold a file of one name: each row names its own", async () => {
  const w = world({ files: { "daily/sales.csv": AUG } });
  await w.on(); w.files = { "daily/sales.csv": SEP }; await w.on({ folder: "north/daily" });
  assert.deepEqual([...new Set((await w.store.inputs("c1")).rows.map((r) => r.src?.f))], [undefined, "acme-exports/daily/sales.csv", "north/daily/sales.csv"]);
});

test("a name too long or with a stray character is refused, never cut into another folder's", () => {
  for (const x of [{ folder: `acme/${"a".repeat(600)}` }, { folder: "acme/\u0000" }, { folder: "acme/\ud83d" }, { keyId: "k".repeat(201) }]) assert.match(settingsOf({ ...FOLDER, ...x }).say, /Copy it again/);
  const at = (address) => { const { endpoint, region } = settingsOf({ ...FOLDER, address }).settings; return [endpoint.slice(8), region]; };
  assert.deepEqual(at("acme.s3.amazonaws.com"), ["s3.amazonaws.com", "us-east-1"]);
  assert.deepEqual(at("s3.dualstack.us-west-2.amazonaws.com"), ["s3.dualstack.us-west-2.amazonaws.com", "us-west-2"]);
  assert.deepEqual(at("s3-fips.us-east-2.amazonaws.com"), ["s3-fips.us-east-2.amazonaws.com", "us-east-2"]);
});

test("a wrong file taken back out leaves what the folder brought, whether or not another came before it", async () => {
  const wrong = AUG.split("\n").map((l, i) => (i ? l.replace(/,[\d.]+,[\d.]+(,[^,]*,\d{4}-)/, ",9.99,9.99$1") : l)).join("\n");
  for (const first of [false, true]) {
    const w = world({ files: { "daily/aug.csv": AUG } }), sum = async () => (await w.store.inputs("c1")).rows.reduce((n, r) => n + r.cents, 0);
    if (first) await w.store.putInput("c1", "invoices", { name: null, rows: [], at: "2026-08-01T00:00:00Z" });
    await w.on();
    const before = await sum(), held = await w.held();
    assert.equal((await w.call({ file: { name: "wrong.csv", text: wrong } })).status, 200);
    assert.notEqual(await sum(), before);
    const out = await w.call({ take_out: { kind: "invoices" } });
    assert.equal(out.status, 200, out.data.say);
    assert.deepEqual([await sum(), await w.held()], [before, held], first ? "the only file they sent" : "a file that joined another");
    await readLive({ store: w.store, live: w.live, key: KEY, read: readAnyFile, reach: w.reach, now: () => new Date(w.at + 3600_000) });
    assert.equal(await sum(), before, "and the next hourly pass agrees");
  }
});

test("only the owner sees the folder or turns it on or off; a manager's file is still laid together with it", async () => {
  const people = ["manager", "sales", "warehouse"].map((role) => ({ role })), w = world({ files: { "daily/aug.csv": AUG, "daily/sep.csv": SEP }, people });
  const id = (await w.on()).data.live.list[0].id, asked = w.asked.length, held = await w.held();
  for (const { role } of people) for (const [body, o] of [[null, { query: "?live=1" }], [{ live: { do: "on", folder: { ...FOLDER, folder: "theirs" } } }, {}], [{ live: { do: "off", id } }, {}]]) {
    assert.deepEqual(await w.call(body, { ...o, token: role }), { status: 403, data: { say: NOT_YOURS } }, `${role} ${JSON.stringify(body)}`);
  }
  assert.deepEqual([w.asked.length, w.live.all.size], [asked, 1], "nothing opened, nothing turned off");
  assert.equal((await w.call({ file: { name: "oct.csv", text: cut("2026-10", "2026-11") } }, { token: "manager" })).status, 200);
  assert.equal(await w.held(), held + ROWS(cut("2026-10", "2026-11")), "the folder's lines stand beside the manager's file");
});

test("a line a folder brought shows its price to a role that sees prices, and to no other", async () => {
  const w = world({ files: { "daily/aug.csv": AUG }, people: [{ role: "sales" }, { role: "warehouse" }] });
  await w.on();
  const row = (await w.store.inputs("c1")).rows.find((r) => r.src && r.cents > 10000), usd = (row.cents / 100).toLocaleString("en-US", { minimumFractionDigits: 2 });
  const page = async (token) => (await w.call(null, { query: `?business=${encodeURIComponent(businessHref({ thing: "order", key: String(row.invoice) }).slice(10))}`, token })).data.html;
  const sales = await page("sales"), shop = await page("warehouse");
  assert.ok(sales.includes("aug.csv") && shop.includes("aug.csv"), "both are told the file");
  const lines = (html) => html.split("om-lineage")[1].split("</section>")[0];
  assert.ok(lines(sales).includes(usd), "in the lines the order comes from");
  assert.ok(!shop.includes(usd));
});

test("a paper in use is read beside the folder's lines and the owner's file, and kept with neither", async () => {
  const w = world({ files: { "daily/aug.csv": AUG } }), old = await w.held();
  const paper = { n: 1, kind: "sales_invoice", number: "PP-1", seller: "Henderson Supply", buyer: "Paper Test Works", date: "2026-07-20", charges: [], total: 2000, state: "tied", proof: "total", lines: [{ at: 1, code: "B1", what: "Bolt", qty: 10, price: "2.00", cents: 2000 }] };
  await w.store.putInput("c1", "setup", { rows: { papers: [paper] }, at: "2026-12-01T00:00:00Z" });
  assert.equal(await w.held(), old + 1);
  await w.on();
  await w.call({ file: { name: "sep.csv", text: SEP } });
  await pass(w);
  assert.equal(await w.held(), old + ROWS(AUG) + ROWS(SEP) + 1);
  assert.equal((await w.store.inputs("c1")).rows.filter((r) => r.paper).length, 1);
  assert.ok(!(await w.store.input("c1", "invoices")).rows.some((r) => r.paper) && !(await w.live.bodies("c1", "invoices")).some((p) => p.rows.some((r) => r.paper)));
});

test("the two answers about a number stand under the question, not in the corner where Turn it off is", () => {
  const drawn = livePanel(liveList([{ id: "1", kind: "folder", name: "Reports", read_at: null, said: "Is Ref the invoice number?", state: { numbers: [{ kind: "invoices", heading: "Ref" }] } }]));
  const corner = [...drawn.matchAll(/<div class="ow-row">(.*?)<\/div>/g)].map((m) => m[1]).filter((x) => /data-live-off|data-number-is/.test(x));
  assert.equal(corner.length, 1);
  assert.doesNotMatch(corner[0], /data-number-is/);
  assert.equal(drawn.match(/data-number-is=/g).length, 2);
});

test("one number on two days, read from a folder: answered by its two buttons, and what they sent themselves is never lost to it", async () => {
  const H = "Customer,Invoice No,Invoice Date,Product,Qty,Unit Price,Amount", file = (day, qty) => [H, `Dell Works,D-102,${day},Pin,${qty},10,${qty * 10}`, `Bell Farm,D-9${qty},${day},Nut,1,1,1`].join("\n");
  for (const [is, left] of [["yes", [3000]], ["no", [3000, 5000]]]) {
    const w = world({ files: { "daily/a.csv": file("2026-11-02", 5), "daily/b.csv": file("2026-11-20", 3) } }), dell = async () => (await w.store.inputs("c1")).rows.filter((r) => r.who === "Dell Works").map((r) => r.cents).sort();
    // of two files of one moment the later named is the newer
    const [c] = (await w.on()).data.live.list;
    assert.equal(c.pairs.length, 1);
    assert.deepEqual(await dell(), [3000, 5000], "both count until they say");
    const drawn = livePanel([c]), key = /data-pair-is="yes" data-kind="invoices" data-key="([^"]+)"/.exec(drawn)[1];
    assert.match(drawn, /Dell Works, D-102: .*One, or two\?/);
    const r = await w.call({ pair: { kind: "invoices", key, is: is === "yes" } });
    assert.equal(r.status, 200);
    assert.deepEqual([r.data.live.list[0].pairs ?? [], r.data.live.list[0].said], [[], null]);
    assert.deepEqual(await dell(), left);
    assert.equal((await w.call({ pair: { kind: "invoices", key, is: true } })).status, 404, "answered already");
  }
});

test("in a folder where neither column holds over the files, a week in two of them counts once, and the number is asked about", async () => {
  const head = "Customer,No,Doc,Invoice Date,Product,Qty,Unit Price,Amount", week = (k) => ["Dell Works", "Bell Farm", "Ash Mill"].map((who, i) => `${who},J-2${4 + Math.floor(k / 2)}${i},${500 + (k % 2) * 10 + i},2026-11-${String(2 + k * 7 + i).padStart(2, "0")},Pin,${k + 1},10,${k + 1}0`);
  const w = world({ files: { "daily/a.csv": [head, ...week(1), ...week(2)].join("\n"), "daily/b.csv": [head, ...week(0), ...week(1)].join("\n") } });
  await w.on();
  const rows = (await w.store.inputs("c1")).rows.filter((r) => r.src);
  assert.equal(rows.reduce((t, r) => t + r.cents, 0), 3 * (1000 + 2000 + 3000));
  assert.match(JSON.stringify((await w.call(null, { query: "?live=1" })).data), /is (?:No|Doc) the invoice number/);
});

test("one export in a folder read by one column in one file and by another in the next: a week in both counts once", async () => {
  const head = "Customer,No,Doc,Invoice Date,Product,Qty,Unit Price,Amount", week = (k) => ["Dell Works", "Bell Farm", "Ash Mill"].map((who, i) => `${who},J-24${i},INV-${100 + k * 10 + i},2026-11-${String(2 + k * 7 + i).padStart(2, "0")},Pin,${k + 1},10,${k + 1}0`);
  const w = world({ files: { "daily/a.csv": [head, ...week(0)].join("\n"), "daily/b.csv": [head, ...week(0), ...week(1)].join("\n") } });
  await w.on();
  assert.deepEqual((await w.store.inputs("c1")).rows.filter((r) => r.src && r.when < "2026-11-12" && /^(?:INV|J)-/.test(r.invoice)).map((r) => r.invoice).sort(), ["INV-100", "INV-101", "INV-102", "INV-110", "INV-111", "INV-112"]);
});
