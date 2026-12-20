// The Verdict (docs/history/SPEC.md section 10.5, task 7e), on Henderson Supply's made-up kept-list readings
// (scripts/fixtures/henderson/history.mjs, an invented example): the line in the Hubricon band, one
// ring a month with each sealed call its rosette, the same calls as a list, each call's certificate
// as complete for a miss as for a win, and the proof downloaded with its own checker, which passes
// the same check /verify and verify-proof.mjs run. Only the owner's own sealed calls leave.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PREFIX, build } from "../scripts/fixtures/henderson/make.mjs";
import { historyOf, playHistory } from "../scripts/fixtures/henderson/history.mjs";
import { importInvoices } from "./importer.js";
import { memoryStore } from "./agent_store.js";
import { fakeDb } from "./checkout_fakes.mjs";
import { NEVER_SAY, ownerView } from "./owner.js";
import { README, recordExport, verdictView } from "./owner_verdict.js";
import { handleOwner } from "./owner_route.js";
import { ownerPage } from "./owner_page.js";
import { drawRings } from "./tree.js";
import { readRecord, verifyBundle } from "../assets/verify.js";

const { files } = build();
const A = "11111111-1111-4111-8111-111111111111", B = "22222222-2222-4222-8222-222222222222";
const DEC15 = new Date("2026-12-15T15:00:00Z");
const rows = importInvoices(files[`${PREFIX}invoice-lines.csv`]).rows;
const madeUp = JSON.parse(files[`${PREFIX}calls.json`]);
const text = (html) => html.replace(/<svg[\s\S]*?<\/svg>/g, " ").replace(/<[^>]+>/g, " ").replace(/&#39;/g, "'").replace(/&amp;/g, "&").replace(/&quot;/g, '"');

async function storeAt(until, id = A) {
  const store = memoryStore({ clients: { [id]: { setup: { business: "Henderson Supply", time_zone: "America/Chicago", steps: { opened_at: "2026-09-01T00:00:00Z" } } } } });
  await playHistory(store, id, historyOf(madeUp, { clientId: id, file: `${PREFIX}invoice-lines.csv`, rows }), { until });
  return store;
}
const viewAt = async (store, now) => verdictView({ calls: await store.calls(A), record: await store.record(A), now });

test("the line in the band counts the kept lists' monthly readings and the dollars they brought, from the calls themselves", async () => {
  const v = await viewAt(await storeAt(DEC15.toISOString()), DEC15);
  const landed = madeUp.filter((m) => m.outcome === "landed");
  const proven = landed.reduce((s, m) => s + m.made_usd, 0);
  assert.equal(v.line, null, "no move of Hubris's own is on it");
  assert.deepEqual(v.lists, { read: 6, counted: landed.length, money: `$${proven.toLocaleString("en-US")}`, lead: "From the lists you keep:",
    rest: `counted so far. ${landed.length} of 6 monthly readings counted something.` });
  assert.equal(v.pending, null);
  // on November 20 the readings whose month is not yet read are sealed and not counted
  const nov = await viewAt(await storeAt("2026-11-20T00:00:00Z"), new Date("2026-11-20T12:00:00Z"));
  assert.equal(nov.lists.read, 3, "September's and two of October's are read; the rest wait for their month to be read");
  assert.equal(nov.pending, "3 more are sealed and not graded yet.");
});

test("one ring a month, the newest outside; each call its own rosette on its month, blue-threaded only if it landed; misses stay", async () => {
  const store = await storeAt(DEC15.toISOString());
  const v = await viewAt(store, DEC15);
  // one call a kept list and a month
  assert.deepEqual(v.rings.map((r) => r.tag), ["SEP", "OCT", "NOV", "DEC"]);
  assert.deepEqual(v.rings.map((r) => r.calls.length), [1, 3, 2, 0], "December has no calls: a bare ring");
  const svg = drawRings(v.rings, { size: 520 });
  assert.equal((svg.match(/class="vd-ros/g) ?? []).length, 6);
  assert.equal((svg.match(/var\(--blue/g) ?? []).length, 4, "four landed, four blue threads");
  assert.equal((svg.match(/data-state="missed"/g) ?? []).length, 2, "the two misses are drawn too");
  const record = await store.record(A);
  for (const r of v.rings) for (const c of r.calls) assert.equal(c.fingerprint, record.entries.find((e) => e.entry_key === `called:${c.id}`).leaf);
  assert.equal(drawRings(v.rings, { size: 520 }), svg, "the same Record draws the same rings");
});

test("the list, newest first, and a certificate as complete for a miss as for a win", async () => {
  const v = await viewAt(await storeAt(DEC15.toISOString()), DEC15);
  assert.deepEqual(v.list.map((c) => c.list), [...madeUp].reverse().map((m) => m.list));
  for (const c of v.list) assert.match(c.words, new RegExp(`^Count what your list "${c.list}" brought from `));
  const win = v.certs.find((c) => c.state === "landed"), miss = v.certs.find((c) => c.state === "missed");
  for (const c of [win, miss]) {
    assert.match(c.fingerprint, /^[0-9a-f]{64}$/);
    assert.match(c.sealed, /^[A-Z][a-z]{2} \d{1,2}, 2026, \d{1,2}:\d{2} [AP]M$/);
    assert.ok(c.made && c.grade && c.window && c.how && c.file, `${c.verdict}: every part of the certificate`);
  }
  assert.equal(miss.made, "$0");
  assert.match(win.how, /^Counted on your (invoices|supplier bills): /);
  // what the sealed calls brought in sits at the foot of Built (2026-12-19; a tab of its own from 2026-12-18, at the foot
  // of Today from 2026-12-12): its line, its two doors, then every call listed open, each opening its certificate; no rings
  const page = ownerPage({ ...ownerView({ inputs: null, owner: { setup: { business: "Henderson Supply", steps: { opened_at: "x" } } }, now: DEC15 }), verdict: v }, { room: "built", width: 1120 });
  assert.ok(page.includes('class="ow-tab is-here" href="#built"') && !page.includes('href="#verdict"') && !page.includes('href="#record"'));
  assert.ok(page.includes('<section class="ow-yours" data-room-body="built"><h1 class="ow-greeting">Built</h1>'));
  assert.ok(page.includes('<section class="ow-record" data-record aria-labelledby="ow-record-h"><p class="ow-tag" id="ow-record-h">WHAT IT BROUGHT IN</p><p class="vd-line" data-record-lists>From the lists you keep: <b class="ow-money">$4,576</b> counted so far.'));
  assert.ok(page.includes(`<p class="ow-tag ow-record-k">EVERYTHING SEALED · ${v.list.length}</p><ol class="vd-list">`));
  assert.ok(page.indexOf("data-download>") < page.indexOf('<ol class="vd-list">'), "the two doors above the list");
  for (const c of v.certs) assert.ok(page.includes(`<div class="vd-cert" id="cert-${c.id}" hidden>`) && page.includes(`data-vd-open="${c.id}"`) && !page.includes(`data-vd-call="${c.id}"`));
  assert.ok(page.includes(">Download the proof<") && page.includes('href="/verify"') && page.includes("This file is yours. It carries its own checker."));
  assert.doesNotMatch(text(page), NEVER_SAY, text(page).match(NEVER_SAY)?.[0]);
  assert.doesNotMatch(text(page), /!/);
});

test("before anything is built or sealed, Built says how it fills, and draws no rings and no calls", () => {
  const v = verdictView({ calls: [], record: null, now: DEC15 });
  assert.equal(v.line, null);
  assert.deepEqual(v.rings, []);
  const page = ownerPage({ ...ownerView({ inputs: null, owner: { setup: { business: "Henderson Supply", steps: { opened_at: "x" } } }, now: DEC15 }), verdict: v }, { room: "built" });
  // what Hubris builds for the owner, since it makes no move of its own (Hagen, 2026-12-19: "Only what owners name or keep")
  assert.match(text(page).replace(/\s+/g, " "), / Built Your lists show here once your invoices are in\. /);
  assert.ok(!page.includes("vd-rings") && !page.includes("vd-list") && !page.includes("data-record"), "no rings, no calls, and no sealed Record to download");
  // a business with calls made before the change still has them, sealed, under what was built
  const sealed = verdictView({ calls: [{ id: "c1", kind: "slipping", state: "out", issued_at: "2026-12-01T15:00:00Z", out_at: "2026-12-02T15:00:00Z", find: { who: "Acme Foods" }, action_text: "A reorder reminder to Acme Foods" }], record: null, now: DEC15 });
  if (sealed.list.length) assert.ok(ownerPage({ ...ownerView({ inputs: null, owner: { setup: { business: "Henderson Supply", steps: { opened_at: "x" } } }, now: DEC15 }), verdict: sealed }, { room: "built" }).includes("data-record"));
});

test("Download the proof: every sealed call, the checker and how to run it, and it checks out", async () => {
  const store = await storeAt(DEC15.toISOString());
  const checker = readFileSync(new URL("../assets/verify-proof.mjs", import.meta.url), "utf8");
  assert.equal(checker, readFileSync(new URL("../scripts/verify-proof.mjs", import.meta.url), "utf8"), "the served checker is the script, byte for byte");
  const zip = recordExport(await store.record(A), { generatedAt: DEC15.toISOString(), checker });
  const s = new TextDecoder("latin1").decode(zip);
  for (const name of ["proof-seal.json", "verify-proof.mjs", "README.txt"]) assert.ok(s.includes(name), name);
  const b = await readRecord(zip);
  const r = verifyBundle(b);
  assert.equal(r.status, "ok", JSON.stringify(r.problems));
  assert.equal(r.entries, 12);
  assert.ok(README.includes("node verify-proof.mjs proof-seal.json"));
  // an empty Record still downloads, and checks out as nothing sealed yet
  const empty = verifyBundle(await readRecord(recordExport(null, { generatedAt: DEC15.toISOString(), checker, clientId: A })));
  assert.notEqual(empty.status, "broken");
});

const ENV = { SUPABASE_URL: "https://x.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "service" };
const db = () => fakeDb({
  clients: [{ id: A, company_name: "Henderson Supply", contact_name: "Dale Henderson" }, { id: B, company_name: "Other Foods", contact_name: "Pat" }],
  client_users: [{ user_id: "ua", client_id: A }, { user_id: "ub", client_id: B }],
}, { sessions: { "tok-a": { id: "ua" }, "tok-b": { id: "ub" } } });

test("the route: ?record=download sends only the signed-in owner's own Record", async () => {
  const store = await storeAt(DEC15.toISOString());
  store.inputsOf[B] = { setup: { business: "Other Foods", steps: { opened_at: DEC15.toISOString() } } };
  const deps = { env: ENV, db: db(), makeStore: () => store, now: () => DEC15 };
  const get = (token) => handleOwner(new Request("https://www.hubricon.com/api/owner?record=download", { headers: { authorization: `Bearer ${token}` } }), deps);
  const mine = await get("tok-a");
  assert.equal(mine.status, 200);
  assert.equal(mine.headers.get("content-type"), "application/zip");
  assert.match(mine.headers.get("content-disposition"), /^attachment; filename="hubricon-proof-2026-12-15\.zip"$/);
  const b = await readRecord(new Uint8Array(await mine.arrayBuffer()));
  assert.equal(b.client_id, A);
  assert.equal(verifyBundle(b).status, "ok");
  const theirs = await readRecord(new Uint8Array(await (await get("tok-b")).arrayBuffer()));
  assert.equal(theirs.entries.length, 0, "another business's owner gets their own, empty Record");
  assert.equal((await get("nobody")).status, 401);
});
