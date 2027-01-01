// A mid-size business's whole export sent in one go (lib/owner_route.js readBody, assets/owner-app.js packed): squeezed
// on the way, unpacked with a stop on it, held to the checks a plain one meets, and read from the database once a
// request (lib/agent_store.js carefulStore). Every business, person and figure is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync, gzipSync } from "node:zlib";
import { Stale, carefulStore, memoryStore, supabaseStore } from "./agent_store.js";
import { parseCsv } from "./bank.js";
import { fakeDb } from "./checkout_fakes.mjs";
import { handleOwner, readBody } from "./owner_route.js";
import { startSession } from "./sign_in_server.js";
import { memorySignInStore } from "./sign_in_fakes.mjs";

const A = "11111111-1111-4111-8111-111111111111", AT = "2026-11-29T08:00:00.000Z", NOW = () => new Date("2026-11-30T18:00:00Z");
const ENV = { SUPABASE_URL: "x", SUPABASE_SERVICE_ROLE_KEY: "x" };
const CSV = `Invoice No,Invoice Date,Customer,Product,Qty,Amount\n${Array.from({ length: 400 }, (_, i) => `${1000 + i},2026-${String(1 + (i % 11)).padStart(2, "0")}-15,"Harlow ${i % 7}, Inc",Plate ${i % 13},${1 + (i % 5)},${10 + i}.50`).join("\n")}\n`;
const FILE = { file: { name: "all.csv", text: CSV } };

async function rig({ role = null, made = null } = {}) {
  const user = { id: "ua", email: "ada@marlow.example" };
  const db = fakeDb({ clients: [{ id: A, company_name: "Marlow Fabrication", contact_name: "Ada Marlow" }], client_users: role ? [] : [{ user_id: "ua", client_id: A }],
    business_people: role ? [{ id: "p1", client_id: A, user_id: "ua", email: user.email, name: "Ada", role, sees_costs: false, sees_prices: true, removed_at: null }] : [] }, { users: [user] });
  const store = made ? made(db) : memoryStore({ clients: { [A]: {} } }), signIn = memorySignInStore({ users: db.users });
  const cookie = (await startSession(signIn, { userId: "ua", now: NOW() })).cookie.split(";")[0];
  const send = async (body, { squeezed = false, headers = {} } = {}) => {
    const r = await handleOwner(new Request("https://hubricon.com/api/owner", { method: "POST", headers: { cookie, origin: "https://hubricon.com", "sec-fetch-site": "same-origin", "content-type": squeezed ? "application/gzip" : "application/json", ...headers },
      body: Buffer.isBuffer(body) ? body : squeezed ? gzipSync(JSON.stringify(body)) : JSON.stringify(body) }), { env: ENV, db, makeStore: () => store, signIn: () => signIn, now: NOW });
    return { status: r.status, body: await r.json() };
  };
  return { send, store, db };
}
const posted = (body, type = "application/gzip") => new Request("https://hubricon.com/api/owner", { method: "POST", headers: { "content-type": type }, body });

test("a squeezed file reads the same as a plain one", async () => {
  const plain = await rig(), small = await rig();
  const a = await plain.send(FILE), b = await small.send(FILE, { squeezed: true });
  assert.equal(a.status, 200, a.body.say);
  assert.equal(b.body.read.lines, 400);
  // each stage carries the time it really took (lib/passage.js), which no two runs share: every one is there, and all else is equal
  const clock = [], timeless = (r) => JSON.parse(JSON.stringify(r), (k, v) => (k === "ms" ? (clock.push(v), "timed") : v));
  assert.deepEqual(timeless(b), timeless(a));
  assert.ok(clock.length > 0 && clock.every((n) => Number.isFinite(n) && n >= 0), JSON.stringify(clock));
  assert.deepEqual(small.store.inputsOf[A].invoices, plain.store.inputsOf[A].invoices);
});

test("one that unpacks past the stop is refused in plain words, and stopped as it unpacks", async () => {
  // 300 MB of nothing in 300 KB: held whole it would be all of that, and it is not
  const bomb = gzipSync(Buffer.alloc(300_000_000, 32)), { send, store } = await rig();
  assert.ok(bomb.length < 400_000);
  const before = process.memoryUsage().arrayBuffers, r = await send(bomb, { squeezed: true });
  assert.equal(r.status, 413);
  assert.match(r.body.say, /larger than I take in one go\. Send it as two files, each covering part of the dates\./);
  assert.ok(process.memoryUsage().arrayBuffers - before < 150_000_000);
  assert.equal(store.inputsOf[A].invoices, undefined);
  // the stop is on what it unpacks to and on what was sent, whatever the request says its size is
  assert.equal((await readBody(posted(gzipSync(JSON.stringify({ a: "x".repeat(500) }))), { unpacked: 100 })).status, 413);
  assert.equal((await readBody(posted(gzipSync(JSON.stringify({ a: CSV }))), { squeezed: 100 })).status, 413);
  assert.deepEqual(await readBody(posted(gzipSync(JSON.stringify({ a: "é€😀".repeat(30_000) })))), { body: { a: "é€😀".repeat(30_000) } });
});

test("a broken squeezed file is said to be one, and changes nothing", async () => {
  const { send, store } = await rig(), whole = gzipSync(JSON.stringify(FILE));
  for (const body of [Buffer.from("not squeezed at all"), whole.subarray(0, whole.length - 200), gzipSync("{ not json"), gzipSync(Buffer.from([0x22, 0xff, 0xfe, 0x22]))]) {
    const r = await send(body, { squeezed: true });
    assert.deepEqual([r.status, r.body.say], [400, "I couldn't open that file. Try it again."]);
  }
  assert.equal((await readBody(new Request("https://hubricon.com/api/owner", { method: "POST", headers: { "content-type": "application/gzip" } }))).status, 400);
  assert.equal(store.inputsOf[A].invoices, undefined);
});

test("squeezed or not, it must come from our own page, from someone signed in who may send a file", async () => {
  const owner = await rig(), sales = await rig({ role: "sales" });
  for (const squeezed of [false, true]) {
    assert.equal((await owner.send(FILE, { squeezed, headers: { origin: "https://elsewhere.example", "sec-fetch-site": "cross-site" } })).status, 403);
    assert.equal((await owner.send(FILE, { squeezed, headers: { cookie: "" } })).status, 401);
    assert.equal((await sales.send(FILE, { squeezed })).status, 403);
  }
  assert.equal(owner.store.inputsOf[A].invoices, undefined);
  assert.equal(sales.store.inputsOf[A].invoices, undefined);
});

test("one request reads the business's files out of the database once, and sees its own saves", async () => {
  let reads = 0;
  const { send, db } = await rig({ made: (db) => supabaseStore({ ...db, from: (t) => { const q = db.from(t); if (t !== "hubris_inputs") return q; const { select } = q; q.select = function (cols, ...a) { if (/\brows\b/.test(cols ?? "")) reads++; return select.call(this, cols, ...a); }; return q; } }) });
  const r = await send(FILE);
  assert.equal(r.status, 200, r.body.say);
  assert.equal(reads, 1);
  reads = 0;
  const again = await send({ file: { name: "week.csv", text: `Invoice No,Invoice Date,Customer,Product,Qty,Amount\n9001,2026-11-20,Zeller Tool,Plate 1,1,5.00\n` } });
  assert.equal(again.status, 200, again.body.say);
  assert.equal(reads, 1);
  assert.equal(db.tables?.hubris_inputs?.find((x) => x.kind === "invoices")?.rows.length ?? 401, 401);
  assert.match(again.body.read.notes.join(" "), /401 in all/);
});

for (const [name, make] of [["memory", () => memoryStore({ clients: { [A]: { setup: { n: 0 }, invoices: { name: "a.csv", rows: [{ line: 2, who: "Harlow", when: "2026-11-01", what: "Nut", cents: 100 }], at: AT } } } })],
  ["database", () => supabaseStore(fakeDb({ hubris_inputs: [{ client_id: A, kind: "invoices", name: "a.csv", rows: [{ line: 2, who: "Harlow", when: "2026-11-01", what: "Nut", cents: 100 }], updated_at: AT }, { client_id: A, kind: "setup", name: null, rows: { n: 0 }, updated_at: AT }] }))]]) {
  test(`${name}: what was read is held until a save, and a save another got to first is refused and read afresh`, async () => {
    const store = make(), mine = carefulStore(store), theirs = carefulStore(store);
    const first = await mine.inputs(A);
    assert.equal(await mine.inputs(A), first, "nothing saved: the same inputs, so work done on them is not done again");
    await mine.putInput(A, "setup", { rows: { n: 1 }, at: AT });
    const second = await mine.inputs(A);
    assert.notEqual(second, first);
    assert.deepEqual([second.setup, second.setupAt], [{ n: 1 }, (await store.inputs(A)).setupAt]);
    await theirs.inputs(A);
    await theirs.putInput(A, "setup", { rows: { n: 2 }, at: AT });
    assert.equal((await mine.inputs(A)).setup.n, 1, "held as it was read");
    await assert.rejects(mine.putInput(A, "setup", { rows: { n: 9 }, at: AT }), Stale);
    assert.equal((await mine.inputs(A)).setup.n, 2, "after a refusal it is read afresh");
    // a save that compares for itself is held to the same, and its own is seen
    const was = (await mine.inputs(A)).setupAt;
    assert.equal(await mine.swapInput(A, "setup", { rows: { n: 3 }, at: AT, was }), true);
    assert.equal((await mine.inputs(A)).setup.n, 3);
    assert.equal(await theirs.swapInput(A, "setup", { rows: { n: 8 }, at: AT, was: (await theirs.inputs(A)).setupAt }), false);
    assert.equal((await theirs.inputs(A)).setup.n, 3);
    await theirs.putInput(A, "setup", { rows: { n: 4 }, at: AT });
    mine.readAgain(A);
    assert.equal((await mine.inputs(A)).setup.n, 4);
  });
}

test("the browser squeezes a large body, leaves a small one alone, and says so before sending one that is too large", async () => {
  const src = readFileSync(new URL("../assets/owner-app.js", import.meta.url), "utf8");
  const from = src.indexOf("const SEND_MOST"), to = src.indexOf("async function api(");
  const packed = (scope) => new Function("globalThis", "CompressionStream", `${src.slice(from, to)}; return { packed, SEND_MOST };`)(scope, scope.CompressionStream);
  const on = packed({ CompressionStream }), off = packed({});
  assert.equal((await on.packed({ a: 1 })).type, "application/json");
  const big = { file: { name: "all.csv", text: CSV.repeat(100) } }, went = await on.packed(big);
  assert.equal(went.type, "application/gzip");
  assert.deepEqual(JSON.parse(gunzipSync(Buffer.from(went.body)).toString()), big);
  assert.equal((await off.packed(big)).type, "application/json", "small enough to go as it is, in an older browser");
  assert.equal(await off.packed({ file: { text: "x".repeat(off.SEND_MOST) } }), null);
  // what no squeezing makes small
  let s = 7, noise = "";
  while (noise.length < 8_000_000) { let part = ""; for (let i = 0; i < 1000; i++) part += (s = (Math.imul(s, 1103515245) + 12345) >>> 0).toString(36); noise += part; }
  assert.equal(await on.packed({ file: { text: noise } }), null);
  assert.match(src, /if \(body && !sent\) return \{ status: 413, data: \{ say: TOO_BIG \} \};/);
});

test("a long file's rows are read once for every importer that asks, and one caller's list is not another's", () => {
  const a = parseCsv(CSV.repeat(20)), b = parseCsv(CSV.repeat(20));
  a.length = 0;
  assert.ok(b.length > 8000);
  assert.equal(parseCsv(CSV.repeat(20)).length, b.length);
});
