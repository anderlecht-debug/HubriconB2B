// A new client's first screens (lib/onboarding.js, lib/onboarding_page.js), over the real route on Henderson Supply, the invented
// distributor: one file in, the map of their business next, what is missing under it, and each handed to their own LLM. No list of
// ours is offered anywhere on the way.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { memoryStore } from "./agent_store.js";
import { answersOf } from "./demo.js";
import { importInvoices } from "./importer.js";
import { pathOf } from "./onboarding.js";
import { NEVER_SAY, OWN_AI } from "./owner.js";
import { ownerPage } from "./owner_page.js";
import { handleOwner } from "./owner_route.js";
import { LOANED, handKept } from "../scripts/trial/hand_kept.mjs";

const T0 = new Date("2026-11-30T14:00:00.000Z"), ID = "c1";
const read = (f) => readFileSync(new URL(`../scripts/fixtures/henderson/MADE-UP-henderson-${f}.csv`, import.meta.url), "utf8");
const INVOICES = read("invoice-lines"), BILLS = read("supplier-bills"), ROWS = importInvoices(INVOICES).rows;
const text = (html) => html.replace(/<svg[\s\S]*?<\/svg>/g, " ").replace(/<[^>]+>/g, " ").replace(/&#39;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ");

function app(client = {}, more = {}) {
  const store = memoryStore({ clients: { [ID]: client } });
  const table = (name) => { const q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: name === "clients" ? { company_name: "Henderson Supply", contact_name: "Dale Henderson" } : null, error: null }), then: (a, b) => Promise.resolve({ data: name === "client_users" ? [{ client_id: ID }] : [], error: null }).then(a, b) }; return q; };
  const db = { auth: { getUser: async () => ({ data: { user: { id: "u1", email: "dale@example.com" } }, error: null }) }, from: table };
  const deps = { env: { SUPABASE_URL: "x", SUPABASE_SERVICE_ROLE_KEY: "x" }, db, makeStore: () => store, now: () => T0, ...more };
  const ask = async (body) => {
    const res = await handleOwner(new Request("https://www.hubricon.com/api/owner", { method: body ? "POST" : "GET", headers: { authorization: "Bearer t", "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined }), deps);
    return { status: res.status, ...(await res.json()) };
  };
  return { store, ask };
}
/** What the screen shows: its filled buttons and its words, held to the owner's vocabulary, and never a list of ours. */
function screen(view, o = {}) {
  const html = ownerPage(view, { width: 1440, ...o }), said = text(html);
  assert.doesNotMatch(said.replace(OWN_AI, "").replace(/\brun out\b|each run of one unit price/g, ""), NEVER_SAY);   // "items about to run out", and the map's own words for what a price is
  assert.doesNotMatch(said, /undefined|NaN|\[object|!|—|–/);
  assert.doesNotMatch(html, /data-own-keep|data-near=|Is it one of these|ready to turn on|Build this</);
  return { html, said, main: [...html.matchAll(/<(?:button|a) class="ow-yes"[^>]*>([^<]+)</g)].map((m) => m[1]) };
}
/** The same shop, with the sheet it keeps its loaned gauges on sent too: the one kind of thing that is missing (docs/build/GAPS.md). */
const withSheet = () => ({ setup: handKept({ steps: {} }, { rows: ROWS, day: "2026-11-30" }) });
const send = (ask) => ask({ file: { name: "invoices.csv", text: INVOICES } });

test("one file, and the very next screen is the map of their business, with what is missing under it and Build it on each", async () => {
  const { store, ask } = app();
  let r = await ask();
  assert.equal(r.view.path.stage, "file");
  const before = (await store.input(ID, "setup"))?.rows ?? {}; await store.putInput(ID, "setup", { rows: { ...before, ...withSheet().setup }, at: T0.toISOString() });
  r = await send(ask);
  assert.equal(r.view.path.stage, "map");
  const s = screen(r.view), at = (words) => s.said.indexOf(words);
  assert.ok(at("Henderson Supply, mapped") > 0 && at("Henderson Supply, mapped") < at("What's missing"), "their name on it, and the map first");
  assert.ok(s.said.includes(`${ROWS.length.toLocaleString("en-US")} invoice lines read`));
  const spend = Map.groupBy(ROWS, (x) => x.who), top = [...spend].map(([who, l]) => [who, l.reduce((t, x) => t + x.cents, 0)]).sort((a, b) => b[1] - a[1]).slice(0, 3);
  for (const [who] of top) assert.ok(s.said.includes(who), `one of their own by name: ${who}`);
  assert.deepEqual(r.view.path.gaps.map((g) => g.title), [LOANED], "the sheet they work from, and nothing about a customer, a payment or a price");
  assert.deepEqual(s.main, ["Build it"], "one filled button: the first thing missing");
  assert.match(s.html, new RegExp(`aria-label="Build it: ${r.view.path.gaps[0].title.slice(0, 12)}`), "which says what it builds");
  assert.ok(s.html.includes("data-llm") && s.html.includes("data-gap-form"), "the way to connect their LLM, and the box to say one");
  assert.equal((await ask({ map: true })).status, 400, "nothing asks for a yes to the map");
  assert.deepEqual((await store.inputs(ID)).own ?? [], []);
  // their own way in, whenever they like
  assert.notEqual((await ask({ open: true })).view.state, "setup");
});

test("Build it hands the gap over in its own words, kept once; said again or pressed again it is the same one", async () => {
  const { store, ask } = app(withSheet());
  const { view } = await send(ask), g = view.path.gaps[0];
  const r = await ask({ gap: { do: "build", id: g.id } });
  assert.equal(r.status, 200);
  assert.deepEqual([r.give.of, r.give.title, r.give.can, r.give.on, r.give.done], [g.id, g.title, true, false, null]);
  assert.ok(r.give.words.startsWith(g.title.slice(0, 20)), r.give.words);
  assert.equal((await ask({ gap: { do: "build", id: g.id } })).give.id, r.give.id);
  assert.equal((await store.inputs(ID)).setup.gaps.length, 1);
  assert.equal(r.view.path.said.length, 0, "it stands as the gap it is, not a second time as something they said");
});

test("whatever they say is kept in their words, on the page and handed over, and no sentence of ours is about it", async () => {
  const { ask } = app();
  await send(ask);
  for (const words of ["Tell me when a restaurant stops buying fryer oil, I only hear about it months later.", "Zorp the blim with the glorn.", "Customers in Ohio who have stopped ordering from us"]) {
    const r = await ask({ gap: { do: "say", words } });
    assert.equal(r.give.words, words);
    assert.equal(r.view.path.said[0].words, words, "the last one said is first");
    const s = screen(r.view);
    assert.ok(s.said.includes(words));
    assert.doesNotMatch(s.said, /Hubris built this|I took|leaves out|you asked for|you meant|no ready list/);
  }
});

test("what they said on the call is on the page with nothing typed", async () => {
  const { ask } = app({ discovery: answersOf({ wish: "Tell me when a restaurant stops buying fryer oil." }) });
  const { view } = await send(ask);
  assert.deepEqual(view.path.said, [{ id: "call-wish", words: "Tell me when a restaurant stops buying fryer oil.", when: "On the call", mine: true, may: false, by: null }]);
  assert.equal((await ask({ gap: { do: "build", id: "call-wish" } })).give.words, "Tell me when a restaurant stops buying fryer oil.");
});

test("a closed browser opens on the same screen, and a second file is on the map at once", async () => {
  const { ask } = app();
  const one = await send(ask);
  assert.equal((await ask()).view.path.map, one.view.path.map);
  assert.doesNotMatch(text(one.view.path.map), /\d suppliers? and|and \d+ suppliers?/);
  const two = await ask({ file: { name: "bills.csv", text: BILLS } });
  assert.match(text(two.view.path.map), /and \d+ suppliers?\./);
});

test("a setup sitting sees the map and every gap, and what only the owner's own sign-in may do is one button that opens it", () => {
  const setup = { steps: {}, ...handKept({}, { rows: ROWS, day: "2026-11-30" }) }, path = pathOf({ setup, inputs: { rows: ROWS, bills: [], statement: [], received: {}, own: [], setup } });
  const view = { state: "setup", business: "X", path, setup: { welcome: "Welcome, X.", panels: [{ key: "sales", name: "Your sales", done: true, said: "1 line." }, { key: "bank", name: "Your bank and bills", done: false, tools: "", ask: "", why: "" }], built: null, sample: null, found: [] } };
  const s = screen(view, { sitting: true });
  assert.ok(s.html.includes(">Sign in to build it<") && s.html.includes("data-path-signin"));
  assert.ok(!s.html.includes("data-gap-build") && !s.html.includes("data-gap-form"));
});

test("a short, quiet history is still a map, with nothing made up under it and the box to say one", () => {
  const rows = importInvoices("Customer,Invoice No,Invoice Date,Product,Qty,Unit Price,Amount\nAda,1,2026-11-01,Bolt,1,2.00,2.00\nBo,2,2026-11-20,Nut,1,3.00,3.00").rows;
  const p = pathOf({ setup: { steps: {} }, inputs: { rows, bills: [], statement: [], setup: {} } });
  assert.deepEqual([p.stage, p.gaps, p.said], ["map", [], []]);
  assert.match(text(p.map), /2 invoice lines read, Nov 1, 2026 to Nov 20, 2026: 2 customers and 2 items\. The biggest: Bo and Ada\. A longer history shows more\./);
});

test("the first answer says there may be reminders to ask for only where software of theirs is switched on", async () => {
  assert.equal("made" in await app().ask(), false); assert.equal((await app({}, { built: { store: {} } }).ask()).made, true);
});
