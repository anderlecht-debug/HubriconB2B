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
/** What the screen shows: its step, its one filled button, and its words, held to the owner's vocabulary. */
function screen(view, o = {}) {
  const html = ownerPage(view, { width: 1120, ...o }), said = text(html);
  assert.doesNotMatch(said.replace(OWN_AI, "").replace(/\brun out\b/g, ""), NEVER_SAY);   // "items about to run out": lib/tool_recipes.js
  assert.doesNotMatch(said, /undefined|NaN|\[object|!|—|–/);
  assert.equal((html.match(/aria-current="step"/g) ?? []).length, view.path.stage === "done" ? 0 : 1);
  return { html, said, main: [...html.matchAll(/<button class="ow-yes"[^>]*>([^<]+)</g)].map((m) => m[1]) };
}

/** Their press on one of the nearest to the last thing they said: the one called name, or the first. */
const press = (ask, view, name = null) => { const g = view.path.gaps.filter((x) => x.near).at(-1), x = g.near.find((y) => !name || y.name === name); return ask({ gap: { do: "open", id: g.id, key: x.key } }); };

test("the whole path: the file, what their books don't say, a gap in their own words, the nearest list pressed and kept, then Today", async () => {
  const { store, ask } = app();
  let r = await ask();
  assert.equal(r.view.path.stage, "file");
  assert.deepEqual(r.view.path.steps.map((s) => s.state), ["here", "next", "next"]);

  r = await ask({ file: { name: "invoices.csv", text: INVOICES } });
  assert.equal(r.view.path.stage, "gap");
  let s = screen(r.view);
  assert.deepEqual(s.main, ["Build this"], "one filled button: the first thing found, with the box under it, plain");
  assert.ok(s.said.includes("What your books don't tell you.") && /still orders, but not |should have ordered by now/.test(s.said));
  assert.match(s.html, /class="up"/, "each is a picture of their own orders, not words alone (Hagen, 2026-12-22)");
  assert.doesNotMatch(s.html.slice(0, s.html.indexOf("data-read")).replace(/<[^>]+>/g, " "), /\$[\d,]+ sold/, "their own sales are not told back to them (Hagen, 2026-12-22)");
  assert.equal((await ask({ map: true })).status, 400, "nothing asks for a yes to the map any more");

  // the words are the owner's; the list, its names and its key are worked out on the server
  r = await ask({ gap: { do: "say", words: "Tell me when a restaurant stops buying fryer oil, I only hear about it months later." } });
  assert.equal(r.view.path.stage, "gap", "nothing is made of it before a press");
  s = screen(r.view);
  // the nearest to it, each said by what it shows, with nothing to turn on
  // whether one of them is it is theirs to say, so it is asked
  assert.ok(/Is it (?:one of these|this one)\?.*Fryer oil watch/.test(s.said) && !/no ready list/.test(s.said) && !s.html.includes('data-own-keep="g:'));
  assert.doesNotMatch(JSON.stringify(r.view.path.gaps), /"own":|"spec":/, "the rule stays on the server");
  r = await press(ask, r.view, "Fryer oil watch");
  const [w] = r.view.path.words;
  assert.match(w.key, /^g:/);
  assert.equal(r.view.path.stage, "built");
  s = screen(r.view);
  assert.deepEqual(s.main, ["Turn it on"]);
  assert.ok(s.said.includes(`${w.name} is ready to turn on.`));
  assert.ok(s.said.includes("“Tell me when a restaurant stops buying fryer oil, I only hear about it months later.”"));

  r = await ask({ own: { do: "keep", key: w.key } });
  assert.equal(r.view.path.stage, "done");
  assert.equal(r.view.path.steps[2].said, w.name);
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
  const words = "Zorp the blim with the glorn.";
  let r = await ask({ gap: { do: "say", words } });
  assert.equal(r.view.path.stage, "gap");
  const s = screen(r.view);
  assert.ok(s.said.includes("There's no ready list for that") && s.said.includes("Your words are kept here as you said them.") && s.said.includes(words));
  assert.ok(r.view.path.found.length > 0, "what Hubris found in their files is there to start from");
  r = await ask({ own: { do: "keep", key: r.view.path.found[0].key } });
  assert.equal(r.view.path.stage, "done");
});

test("what they said on the call counts: with the file in, the nearest to it is there to press with nothing typed", async () => {
  const { ask } = app({ discovery: answersOf({ wish: "Tell me when a restaurant stops buying fryer oil." }) });
  await ask({ file: { name: "invoices.csv", text: INVOICES } });
  let r = await ask();
  assert.equal(r.view.path.stage, "gap");
  assert.ok(screen(r.view).said.includes("Tell me when a restaurant stops buying fryer oil.") && screen(r.view).said.includes("Fryer oil watch"));
  r = await press(ask, r.view, "Fryer oil watch");
  assert.deepEqual([r.view.path.stage, r.view.path.words[0].name], ["built", "Fryer oil watch"]);
});

test("a list that needs a file they haven't sent says which, in place of names it can't have", async () => {
  const { ask } = app();
  await ask({ file: { name: "invoices.csv", text: INVOICES } });
  let r = await ask({ gap: { do: "say", words: "Which suppliers went up on me, and on what?" } });
  assert.match(screen(r.view).said, /It's waiting on your supplier bills/);
  r = await press(ask, r.view, "Suppliers that went up");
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
    [{ steps: {} }, "gap", "Sign in to build it"],
    [{ steps: {}, discovery: { wish: "Tell me when a restaurant stops buying fryer oil." } }, "gap", "Sign in to open it"],
  ]) {
    const path = pathOf({ setup, inputs: { ...base, setup } });
    assert.equal(path.stage, stage);
    const view = { state: "setup", business: "X", path, setup: { welcome: "Welcome, X.", panels: [{ key: "sales", name: "Your sales", done: true, said: "1 line." }, { key: "bank", name: "Your bank and bills", done: false, tools: "", ask: "", why: "" }], built: null, sample: null, found: [] } };
    const s = screen(view, { sitting: true });
    assert.ok(s.main.includes(button) || new RegExp(`>${button}<`).test(s.html), button);
    assert.ok(!s.html.includes("data-own-keep") && !s.html.includes("data-gap-form") && !s.html.includes("data-join="), stage);
  }
});

test("the three steps are always all there, in order, and a closed browser opens on the same one", async () => {
  const { ask } = app();
  await ask({ file: { name: "invoices.csv", text: INVOICES } });
  const { view } = await ask();
  assert.equal(view.path.stage, "gap");
  assert.deepEqual(view.path.steps.map((s) => s.key), PATH.map((p) => p.key));
  assert.deepEqual(view.path.steps.map((s) => s.state), ["done", "here", "next"]);
});

test("what the strip claims is what happened: no gap claimed that nobody said, and a Build that has gone says so", async () => {
  const { ask } = app();
  let r = await ask({ file: { name: "invoices.csv", text: INVOICES } });
  r = await ask({ own: { do: "keep", key: r.view.path.unseen[0].key } });
  assert.equal(r.view.path.stage, "done");
  assert.equal(r.view.path.steps[1].said, "Found in your files");
  // a page left open since presses Build on a list that has gone: it comes back with where they are, and names no room they haven't got
  const stale = await ask({ own: { do: "keep", key: "p:gone" } });
  assert.equal(stale.status, 409);
  assert.equal(stale.view.path.stage, "done");
  assert.ok(!stale.say.includes("Built"));
});

test("Build builds what was shown: the same names, and the next ones are offered without it", async () => {
  const { ask } = app();
  await ask({ file: { name: "invoices.csv", text: INVOICES } });
  let r = await ask({ file: { name: "bills.csv", text: BILLS } });
  const all = r.view.path.unseen;
  assert.ok(all.length >= 2);
  for (const u of all) {
    r = await ask({ own: { do: "keep", key: u.key } });
    assert.equal(r.status, 200, u.key);
    const kept = r.view.path.lists.find((l) => l.name === u.name);
    assert.deepEqual([kept.total, kept.rows.map((x) => x.who)], [u.total, u.rows.map((x) => x.who)], u.key);
    assert.ok(!r.view.path.unseen.some((x) => x.key === u.key));
  }
  assert.ok(!screen(r.view).html.includes("data-unseen"), "nothing left to build, nothing said about it");
});

test("a short, quiet history has nothing to show: the question leads, and nothing is made up", () => {
  const rows = importInvoices("Customer,Invoice No,Invoice Date,Product,Qty,Unit Price,Amount\nAda,1,2026-11-01,Bolt,1,2.00,2.00\nBo,2,2026-11-20,Nut,1,3.00,3.00").rows;
  const p = pathOf({ setup: { steps: {} }, inputs: { rows, bills: [], statement: [], setup: {} } });
  assert.deepEqual([p.stage, p.unseen], ["gap", []]);
  assert.equal(p.map.read.lines, 2);
});

test("words heard and not built stay on the page beside a list that is ready", async () => {
  const { ask } = app();
  await ask({ file: { name: "invoices.csv", text: INVOICES } });
  await press(ask, (await ask({ gap: { do: "say", words: "Tell me when a restaurant stops buying fryer oil, I only hear about it months later." } })).view);
  const r = await ask({ gap: { do: "say", words: "Zorp the blim every single morning." } });
  assert.equal(r.view.path.stage, "built");
  assert.ok(screen(r.view).said.includes("Zorp the blim every single morning."));
});

test("words that became software of their own stay on the page, with the way into it, beside a list or alone", async () => {
  const { ask } = app(), words = "I write the delivery route on a whiteboard every single morning.";
  await ask({ file: { name: "invoices.csv", text: INVOICES } });
  let r = await ask({ gap: { do: "say", words } });
  const g = r.view.path.gaps.at(-1), board = g.near.find((x) => x.kind === "software");
  r = await ask({ gap: { do: "open", id: g.id, key: board.key } });
  assert.match(r.open, /^#business\?app=new/);
  for (const stage of ["gap", "built"]) {
    assert.equal(r.view.path.stage, stage);
    const s = screen(r.view);
    assert.ok(s.said.includes(words), stage);
    assert.match(s.html, /<a class="ws-btn" href="#business\?app=new[^"]+">Try it<\/a>/);
    if (stage === "gap") r = await press(ask, (await ask({ gap: { do: "say", words: "Tell me when a restaurant stops buying fryer oil, I only hear about it months later." } })).view);
  }
});

test("the first answer says there may be reminders to ask for only where software of theirs is switched on", async () => {
  assert.equal("made" in await app().ask(), false); assert.equal((await app({}, { built: { store: {} } }).ask()).made, true);
});

test("on the first day too, no sentence of ours is about their words, and nothing is called built before a press", async () => {
  const { ask } = app();
  await ask({ file: { name: "invoices.csv", text: INVOICES } });
  const r = await ask({ gap: { do: "say", words: "Customers in Ohio who have stopped ordering from us" } });
  assert.equal(r.said, "Kept in your words. Nothing opens until you press it.");
  const s = screen(r.view);
  assert.match(s.said, /Is it (?:one of these|this one)\?.*This one doesn't go by Ohio\./); assert.match(s.html, /data-gap-again="[^"]+" data-words="Customers in Ohio who have stopped ordering from us"/, "and their words go back in the box to change");
  assert.doesNotMatch(s.said, /ready to turn on|Hubris built this|I took|leaves out|you asked for|you meant/);
});
