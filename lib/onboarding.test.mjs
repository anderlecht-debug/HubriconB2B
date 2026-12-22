// Onboarding (lib/onboarding.js, lib/onboarding_page.js): the one path from the first file to the first list kept, over
// the real route on Henderson Supply, the invented distributor. Each step is finished by what happened, and nothing the
// owner can meet on the way (a gap no file answers, a browser closed, a setup sitting) leaves them without a next step.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { memoryStore } from "./agent_store.js";
import { answersOf } from "./demo.js";
import { importInvoices } from "./importer.js";
import { mapOf, PATH, pathOf } from "./onboarding.js";
import { NEVER_SAY, OWN_AI } from "./owner.js";
import { ownerPage } from "./owner_page.js";
import { handleOwner } from "./owner_route.js";

const T0 = new Date("2026-11-30T14:00:00.000Z"), at = T0.toISOString(), ID = "c1";
const read = (f) => readFileSync(new URL(`../scripts/fixtures/henderson/MADE-UP-henderson-${f}.csv`, import.meta.url), "utf8");
const INVOICES = read("invoice-lines"), BILLS = read("supplier-bills"), ROWS = importInvoices(INVOICES).rows;
const text = (html) => html.replace(/<[^>]+>/g, " ").replace(/&#39;/g, "'").replace(/\s+/g, " ");

function app(client = {}) {
  const store = memoryStore({ clients: { [ID]: client } });
  const table = (name) => { const q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: name === "clients" ? { company_name: "Henderson Supply", contact_name: "Dale Henderson" } : null, error: null }), then: (a, b) => Promise.resolve({ data: name === "client_users" ? [{ client_id: ID }] : [], error: null }).then(a, b) }; return q; };
  const db = { auth: { getUser: async () => ({ data: { user: { id: "u1", email: "dale@example.com" } }, error: null }) }, from: table };
  const deps = { env: { SUPABASE_URL: "x", SUPABASE_SERVICE_ROLE_KEY: "x" }, db, makeStore: () => store, now: () => T0 };
  const ask = async (body) => {
    const res = await handleOwner(new Request("https://www.hubricon.com/api/owner", { method: body ? "POST" : "GET", headers: { authorization: "Bearer t", "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined }), deps);
    return { status: res.status, ...(await res.json()) };
  };
  return { store, ask };
}
/** What the screen shows: its step, its one filled button, and its words, held to the owner's vocabulary. */
function screen(view, o = {}) {
  const html = ownerPage(view, { width: 1120, ...o }), said = text(html);
  assert.doesNotMatch(said.replace(OWN_AI, ""), NEVER_SAY);
  assert.doesNotMatch(said, /undefined|NaN|\[object|!|—|–/);
  assert.equal((html.match(/aria-current="step"/g) ?? []).length, view.path.stage === "done" ? 0 : 1);
  return { html, said, main: [...html.matchAll(/<button class="ow-yes"[^>]*>([^<]+)</g)].map((m) => m[1]) };
}

test("the whole path: the file, the map said to be theirs, a gap in their own words, the list built from it kept, then Today", async () => {
  const { store, ask } = app();
  let r = await ask();
  assert.equal(r.view.path.stage, "file");
  assert.deepEqual(r.view.path.steps.map((s) => s.state), ["here", "next", "next", "next"]);
  assert.equal((await ask({ map: true })).status, 422, "no map before a file");

  r = await ask({ file: { name: "invoices.csv", text: INVOICES } });
  assert.equal(r.view.path.stage, "map");
  let s = screen(r.view);
  assert.deepEqual(s.main, ["Yes, this is my business"]);
  assert.ok(s.said.includes("Is this your business?"));

  r = await ask({ map: true });
  assert.equal(r.view.path.stage, "gap");
  assert.equal(store.inputsOf[ID].setup.steps.map_at, at);
  s = screen(r.view);
  assert.deepEqual(s.main, ["Tell Hubris"], "one filled button: the lists found in their files wait beside it, plain");
  assert.ok(s.html.includes('class="ow-save" type="button" data-own-keep="p:'));

  // the words are the owner's; the list, its names and its key are worked out on the server
  r = await ask({ gap: { do: "say", words: "Tell me when a restaurant stops buying fryer oil, I only hear about it months later." } });
  assert.equal(r.view.path.stage, "built");
  const [w] = r.view.path.words;
  assert.match(w.key, /^g:/);
  s = screen(r.view);
  assert.deepEqual(s.main, ["Keep"]);
  assert.ok(s.said.includes("“Tell me when a restaurant stops buying fryer oil, I only hear about it months later.”"));

  r = await ask({ own: { do: "keep", key: w.key } });
  assert.equal(r.view.path.stage, "done");
  assert.equal(r.view.path.steps[3].said, w.name);
  s = screen(r.view);
  assert.deepEqual(s.main, ["Open Today"]);
  assert.ok(s.html.includes("ow-install"), "the app on their phone, once there is something to be told about");
  r = await ask({ open: true });
  assert.notEqual(r.view.state, "setup");
  assert.deepEqual(r.view.yours.lists.map((l) => l.name), [w.name]);
});

test("the map is what the files hold: every kind with its count, one by name, and bills add the suppliers", () => {
  const inputs = { rows: ROWS, bills: [], statement: [], setup: {} };
  const by = Object.fromEntries(mapOf(inputs).kinds.map((k) => [k.kind, k]));
  assert.equal(by.customer.count, new Set(ROWS.map((r) => r.who)).size);
  assert.equal(by.item.count, new Set(ROWS.map((r) => r.code ?? r.what)).size);
  const spend = new Map();
  for (const r of ROWS) spend.set(r.who, (spend.get(r.who) ?? 0) + r.cents);
  assert.ok(spend.has(by.customer.example), "one of their own customers");
  assert.ok(!by.supplier, "nothing listed that no file holds");
  assert.ok(Object.values(by).every((k) => k.count > 0 && !/\d{4}-\d{2}-\d{2}/.test(k.example)), "a day is said as a person says it");
});

test("a gap their files can't answer is kept in their words, and never leaves them stuck", async () => {
  const { ask } = app();
  await ask({ file: { name: "invoices.csv", text: INVOICES } });
  await ask({ map: true });
  const words = "I write the delivery route on a whiteboard every single morning.";
  let r = await ask({ gap: { do: "say", words } });
  assert.equal(r.view.path.stage, "gap");
  const s = screen(r.view);
  assert.ok(s.said.includes("What you told us is kept. Your files can't answer it yet.") && s.said.includes(words));
  assert.ok(r.view.path.found.length > 0, "what Hubris found in their files is there to start from");
  r = await ask({ own: { do: "keep", key: r.view.path.found[0].key } });
  assert.equal(r.view.path.stage, "done");
});

test("what they said on the call counts: with the map confirmed, the list built from it is ready with nothing typed", async () => {
  const { ask } = app({ discovery: answersOf({ wish: "Tell me when a restaurant stops buying fryer oil." }) });
  await ask({ file: { name: "invoices.csv", text: INVOICES } });
  const r = await ask({ map: true });
  assert.equal(r.view.path.stage, "built");
  assert.equal(r.view.path.words[0].from, "discovery");
  assert.ok(screen(r.view).said.includes("fryer oil"));
});

test("a list that needs a file they haven't sent says which, in place of names it can't have", async () => {
  const { ask } = app();
  await ask({ file: { name: "invoices.csv", text: INVOICES } });
  await ask({ map: true });
  const r = await ask({ gap: { do: "say", words: "Which suppliers went up on me, and on what?" } });
  assert.equal(r.view.path.stage, "built");
  assert.ok(r.view.path.words[0].needs);
  const s = screen(r.view);
  assert.ok(s.said.includes(`It needs ${r.view.path.words[0].needs} to show anything.`) && !s.said.includes("The names on it are your own"));
  const sent = await ask({ file: { name: "bills.csv", text: BILLS } });
  assert.equal(sent.view.path.words[0].needs ?? null, null, "and fills once the file is in");
});

test("a setup sitting sees every step, and what only the owner's own sign-in may do is one button that opens it", () => {
  const base = { rows: ROWS, bills: [], statement: [], received: {}, own: [] };
  for (const [setup, stage, button] of [
    [{ steps: { map_at: at } }, "gap", "Sign in to say it"],
    [{ steps: { map_at: at }, discovery: { wish: "Tell me when a restaurant stops buying fryer oil." } }, "built", "Sign in to keep it"],
  ]) {
    const path = pathOf({ setup, inputs: { ...base, setup } });
    assert.equal(path.stage, stage);
    const view = { state: "setup", business: "X", path, setup: { welcome: "Welcome, X.", panels: [{ key: "sales", name: "Your sales", done: true, said: "1 line." }, { key: "bank", name: "Your bank and bills", done: false, tools: "", ask: "", why: "" }], built: null, sample: null, found: [] } };
    const s = screen(view, { sitting: true });
    assert.ok(s.main.includes(button), stage);
    assert.ok(!s.html.includes("data-own-keep") && !s.html.includes("data-gap-form") && !s.html.includes("data-join="), stage);
  }
});

test("the four steps are always all there, in order, and a closed browser opens on the same one", async () => {
  const { ask } = app();
  await ask({ file: { name: "invoices.csv", text: INVOICES } });
  await ask({ map: true });
  const { view } = await ask();
  assert.equal(view.path.stage, "gap");
  assert.deepEqual(view.path.steps.map((s) => s.key), PATH.map((p) => p.key));
  assert.deepEqual(view.path.steps.map((s) => s.state), ["done", "done", "here", "next"]);
});

test("what the strip claims is what happened: a map asked about again when the customers change, joins counted, no gap claimed that nobody said", async () => {
  const { store, ask } = app();
  const lines = INVOICES.trim().split(/\r?\n/);
  await ask({ file: { name: "invoices.csv", text: INVOICES } });
  await ask({ map: true });
  // the same customers in a newer export: the yes still stands
  let r = await ask({ file: { name: "invoices.csv", text: INVOICES } });
  assert.equal(r.view.path.stage, "gap");
  // a file that brings in a customer nobody had seen: another map, so it is asked about again
  const more = [lines[0], "99001,2026-11-20,Somebody Else Entirely,C-9901,SAL04,\"Salsa, 1 gal, 4 ct\",3,49.40,148.20,Net 30,2026-12-20,"].join("\n");
  r = await ask({ file: { name: "wrong.csv", text: more } });
  assert.equal(r.view.path.stage, "map");
  assert.ok(!store.inputsOf[ID].setup.steps.map_at);
  await ask({ map: true });
  // that file taken back out changes the customers too
  r = await ask({ take_out: { kind: "invoices" } });
  assert.equal(r.status, 200);
  assert.equal(r.view.path.stage, "map");
  r = await ask({ map: true });
  assert.equal(r.view.path.stage, "gap");
  // a list started from the files, with no gap said, says so
  r = await ask({ own: { do: "keep", key: r.view.path.found[0].key } });
  assert.equal(r.view.path.stage, "done");
  assert.equal(r.view.path.steps[2].said, "Started from your files");
  // a page left open since presses Keep on a list that has gone: it comes back with where they are, and names no room they haven't got
  const stale = await ask({ own: { do: "keep", key: "p:gone" } });
  assert.equal(stale.status, 409);
  assert.equal(stale.view.path.stage, "done");
  assert.ok(!stale.say.includes("Built"));

  const map = mapOf({ rows: ROWS, bills: [], statement: [], setup: {} }).kinds.find((k) => k.kind === "customer").count;
  const who = [...new Set(ROWS.map((x) => x.who))];
  const setup = { steps: { map_at: at }, aliases: { customer: { [who[1]]: who[0] } } };
  const p = pathOf({ setup, inputs: { rows: ROWS, bills: [], statement: [], setup } });
  assert.equal(p.steps[1].said, `${mapOf({ rows: ROWS, bills: [], statement: [], setup }).kinds.find((k) => k.kind === "customer").count} customers, confirmed`);
  assert.equal(p.steps[1].said, `${map - 1} customers, confirmed`);
});

test("words heard and not built stay on the page beside a list that is ready", async () => {
  const { ask } = app();
  await ask({ file: { name: "invoices.csv", text: INVOICES } });
  await ask({ map: true });
  await ask({ gap: { do: "say", words: "Tell me when a restaurant stops buying fryer oil, I only hear about it months later." } });
  const r = await ask({ gap: { do: "say", words: "I write the delivery route on a whiteboard every single morning." } });
  assert.equal(r.view.path.stage, "built");
  assert.ok(screen(r.view).said.includes("I write the delivery route on a whiteboard every single morning."));
});
