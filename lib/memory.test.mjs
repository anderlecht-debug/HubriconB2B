// What Hubris remembers (lib/memory.js; docs/build/MEMORY.md): the owner's words and documents, kept as said and found
// again with where each came from. Every company, sentence and document below is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MAX_ALL, MAX_DOCUMENT, MAX_DOCUMENTS, MAX_NOTES, aboutThing, forget, keepDocument, keepNote, passagesOf, recall } from "./memory.js";
import { actAnswer, businessParams, businessScreen, memoryAnswer } from "./owner_business.js";
import { mayInSitting } from "./sitting.js";
import { handleOwner } from "./owner_route.js";
import { memoryStore } from "./agent_store.js";
import { seatOf } from "./access.js";
import { fakeDb } from "./checkout_fakes.mjs";

const at = "2026-10-05T15:00:00.000Z", later = "2026-11-09T15:00:00.000Z";
const TEXT = readFileSync(new URL("../scripts/fixtures/memory/MADE-UP-how-we-run.txt", import.meta.url), "utf8");
const Q = JSON.parse(readFileSync(new URL("../scripts/fixtures/memory/MADE-UP-questions.json", import.meta.url), "utf8"));
const told = () => {
  let memory = keepDocument(null, { name: "How we run.txt", text: TEXT, at }).memory;
  for (const n of Q.notes) memory = keepNote(memory, { words: n.words, about: n.about && { kind: "customer", key: n.about.toLowerCase(), title: n.about }, at }).memory;
  return passagesOf({ setup: { memory } });
};
/** right: the first passage found holds the answer, or none is found where there is none. */
const score = (set, ps = told()) => set.map(([q, want]) => { const got = recall(ps, q); return { q, want, got: got[0]?.words ?? null, right: want ? Boolean(got[0]?.words.includes(want)) : !got.length }; });

/** How many of each set it may miss: what it misses today, so a change that finds less fails here. */
const MISSES = { first: 0, second: 2, fresh: 3 };

test("a question finds the passage that answers it, and one nothing told answers finds nothing", () => {
  const wrong = (s) => s.filter((x) => !x.right).map((x) => `${x.q} -> ${x.got}`);
  for (const set of ["first", "second", "fresh"]) {
    const s = score(Q[set]);
    if (process.env.MEMORY_SCORES) console.log(set, s.length - wrong(s).length, "of", s.length, wrong(s));
    assert.ok(wrong(s).length <= MISSES[set], `${set}:\n${wrong(s).join("\n")}`);
  }
});

test("every passage is the owner's own lines, and its source names the document and the lines it is on", () => {
  const lines = TEXT.split("\n");
  for (const p of told().filter((x) => x.kind === "document")) {
    const cited = lines.slice(p.lines[0] - 1, p.lines[1]).filter((l) => l.trim() && l !== p.under).join("\n");
    assert.equal(p.words, cited);
    assert.ok(p.source.startsWith(`How we run.txt, line`) && p.source.endsWith("kept Oct 5, 2026"), p.source);
  }
  const [p] = recall(told(), "restocking fee");
  assert.equal(p.under, "Returns");
  assert.equal(p.source, "How we run.txt, lines 11 to 13, kept Oct 5, 2026");
  assert.equal(lines[11].startsWith("Unopened cartons"), true);
});

test("a document with no headings, or one paragraph a line, still comes back whole lines at a time", () => {
  const text = Array.from({ length: 12 }, (_, i) => `Paragraph ${i + 1} says how machine ${i + 1} is greased, checked and signed off by the lead hand on every shift of the week, with no exception made for the night crew at all.`).join("\n");
  const ps = passagesOf({ setup: { memory: keepDocument(null, { name: "Greasing", text, at }).memory } });
  assert.equal(ps.map((p) => p.words).join("\n"), text, "nothing is dropped");
  assert.ok(ps.length >= 4);
});

test("no line of a document is lost, however it was pasted, and a passage cites the line its words are on", () => {
  const docs = [
    "Net 30 for everyone\r\n\r\nNo returns after 30 days\r\n\r\nClosed on Mondays\r\n\r\nCall Dana for rush jobs",
    "Steel supplier: Brennan Metals\n\nBackup supplier: Tri-Lake\n\nHours: 7 to 4\n\nPhone: Dana",
    "We never ship to these customers:\n\nHarlow Machine\n\nElm Fork\n\nRiver Tool.",
    "CLOSED JULY 4\nCALL DANA FIRST\nNO REFUNDS", "RETURNS\n\nCustom parts\n\nCannot be returned.", "Only a heading:", "# One\n# Two\n# Three",
    "\u00b7 Lock the gate\n\no Set the alarm\n\n1. Lights\n\n2. Compressor", "Customer\tTerms\nElm Fork\tNet 45\n\n\nHarlow\tNet 30", "Start\nend",
    `${"The press is greased every shift. ".repeat(150)}\nThen the lights go off.`, "x".repeat(3000),
  ];
  for (const text of docs) {
    const lines = text.replace(/\r/g, "").split("\n"), ps = passagesOf({ setup: { memory: keepDocument(null, { name: "Pasted", text, at }).memory } });
    const all = ps.map((p) => `${p.under ?? ""}\n${p.words}`).join("\n").replace(/\s+/g, "");
    for (const l of lines.filter((x) => x.trim())) assert.ok(all.includes(l.replace(/^#+ |:$/g, "").replace(/\s+/g, "")), `lost: ${l.slice(0, 60)}`);
    for (const p of ps) for (const l of p.words.split("\n")) assert.ok(lines.slice(p.lines[0] - 1, p.lines[1]).some((x) => x.includes(l)), `${p.source} does not hold: ${l.slice(0, 60)}`);
    for (const p of ps) assert.ok(p.words.length <= 900, "short enough to quote");
  }
  const ask = (text, q) => recall(passagesOf({ setup: { memory: keepDocument(null, { name: "Pasted", text, at }).memory } }), q)[0];
  assert.match(ask(docs[0], "when are we closed").words, /Closed on Mondays/);
  assert.match(ask(docs[2], "do we ship to Harlow Machine").under, /never ship/);
});

test("a customer named in full never brings back what was said about another whose name is close", () => {
  const names = ["Alder Fabrication", "Alder Mechanical", "Stonebridge Precision", "Calloway Precision"];
  let memory = null;
  for (const words of ["Alder Fabrication pays net 45 and gets 10% off.", "Stonebridge Precision is on hold until they pay.", "Calloway takes deliveries on Tuesdays."]) memory = keepNote(memory, { words, at }).memory;
  const ps = passagesOf({ setup: { memory } });
  for (const q of ["Alder Mechanical", "what discount does Alder Mechanical get", "is Calloway Precision on hold"]) assert.ok(!recall(ps, q, { names }).some((p) => /Alder|Stonebridge/.test(p.words)), q);
  assert.match(recall(ps, "Calloway Precision", { names })[0].words, /Tuesdays/);
  assert.match(recall(ps, "Alder Fabrication terms", { names })[0].words, /net 45/);
});

test("a day is the owner's day, a note keeps its lines, and a setup row in a strange shape is read for what it holds", () => {
  const r = keepNote(null, { words: "To open:\n1. Lights \n2. Compressor", at: "2026-12-22T01:30:00.000Z" });
  assert.equal(r.note.words, "To open:\n1. Lights\n2. Compressor");
  assert.equal(passagesOf({ setup: { memory: r.memory } })[0].source, "Your note, Dec 21, 2026");
  const on = (kind) => ({ kind, key: "7", title: "7" });
  assert.ok(keepNote(keepNote(null, { words: "Watch this one", about: on("order"), at }).memory, { words: "Watch this one", about: on("item"), at }).note);
  for (const documents of [{ a: 1 }, "abc", [null], [{ id: "d", name: "No words" }]]) assert.match(businessScreen(withSetup({ memory: { documents, notes: 5 } }), { told: true }), /What you've told Hubris/);
});

test("a note is kept as said, once; a document of the same name takes the old one's place; both can be taken out", () => {
  const a = keepNote(null, { words: "  Elm Fork pays net 45. ", at });
  assert.equal(a.note.words, "Elm Fork pays net 45.");
  assert.match(keepNote(a.memory, { words: "elm fork pays net 45.", at: later }).say, /already/);
  assert.match(keepNote(null, { words: "x", at }).say, /little more/);
  assert.match(keepNote({ notes: Array.from({ length: MAX_NOTES }, (_, i) => ({ id: `n${i}`, words: `Note ${i}`, at })) }, { words: "One more note", at }).say, /200 notes/);
  const d = keepDocument(a.memory, { name: "Terms", text: "Net 30 for all.", at }), e = keepDocument(d.memory, { name: "terms", text: "Net 45 for all.", at: later });
  assert.equal(e.replaced, true);
  assert.deepEqual(e.memory.documents.map((x) => x.text), ["Net 45 for all."]);
  const gone = forget(e.memory, e.document.id);
  assert.deepEqual([gone.memory.documents.length, gone.memory.notes.length], [0, 1]);
  assert.match(forget(gone.memory, e.document.id).say, /isn't kept/);
});

test("what cannot be read or is too much is refused, in words that say what to do", () => {
  for (const text of ["%PDF-1.7 ...", "PK\u0003\u0004word", "a\u0000b"]) assert.match(keepDocument(null, { name: "Terms", text, at }).say, /copy its words and paste/);
  assert.match(keepDocument(null, { name: "", text: "Net 30.", at }).say, /name/);
  assert.match(keepDocument(null, { name: "Terms", text: " \n ", at }).say, /no words/);
  assert.match(keepDocument(null, { name: "Terms", text: "x".repeat(MAX_DOCUMENT + 1), at }).say, /40,000/);
  const many = { documents: Array.from({ length: MAX_DOCUMENTS }, (_, i) => ({ id: `d${i}`, name: `D${i}`, text: "x", at })) };
  assert.match(keepDocument(many, { name: "One more", text: "x", at }).say, /20 documents/);
  const full = { documents: Array.from({ length: 5 }, (_, i) => ({ id: `d${i}`, name: `D${i}`, text: "x".repeat(MAX_ALL / 5), at })) };
  assert.match(keepDocument(full, { name: "One more", text: "x", at }).say, /at the most/);
});

test("told twice over time, the newer comes first and both carry their day", () => {
  let memory = keepNote(null, { words: "Elm Fork pays net 30 days.", at }).memory;
  memory = keepNote(memory, { words: "Elm Fork pays net 45 days.", at: later }).memory;
  assert.deepEqual(recall(passagesOf({ setup: { memory } }), "What terms does Elm Fork pay on?").map((p) => p.source), ["Your note, Nov 9, 2026", "Your note, Oct 5, 2026"]);
});

test("the call, the gaps and what was typed with a quote are remembered too, each saying where it was said", () => {
  const setup = { gaps: [{ id: "g1", words: "I retype every delivery change at night.", at }], entered: { quote: [{ quote: "Q-1", account: "Harlow Machine", what: "Brackets for the spring run", day: "2026-10-05" }] } };
  const ps = passagesOf({ setup, discovery: { gaps: "Commission is worked out in a spreadsheet." } });
  assert.deepEqual(ps.map((p) => p.source), ["Said on the call", "Said in Hubris, Oct 5, 2026", "You typed this with quote Q-1, Oct 5, 2026"]);
  assert.equal(recall(ps, "how is commission worked out")[0].kind, "call");
  assert.equal(recall(ps, "Harlow brackets")[0].kind, "entered");
});

// ── on the owner's screens ──
const day = (n) => new Date(Date.UTC(2026, 9, 1 + n)).toISOString().slice(0, 10);
const inputs = { rows: [0, 7, 14, 21].map((n, i) => ({ line: i + 2, who: "Harlow Machine", invoice: `A${i}`, when: day(n), what: "Hex bolt", code: "HB-8", cents: 10000 })), bills: [], files: { invoices: "sales.csv" }, setup: {} };
const withSetup = (setup) => ({ ...inputs, setup });

test("kept from its screen, found from the search box with its source, and escaped", () => {
  assert.deepEqual(businessParams("told=1"), { thing: null, key: null, q: null, told: true });
  const r = memoryAnswer(inputs, { do: "note", words: "Harlow Machine wants <b>zinc</b> bolts only" }, { at });
  const now = withSetup(r.setup), html = businessScreen(now, { q: "which bolts does Harlow want" });
  assert.match(html, /What you told Hubris <span class="om-count">1</);
  assert.match(html, /wants &lt;b&gt;zinc&lt;\/b&gt; bolts only.*Your note, Oct 5, 2026/s);
  assert.match(businessScreen(now, { told: true }), /data-memory-forget="n[0-9a-f]{8}"/);
  assert.match(businessScreen(now, { thing: "customer", key: "Harlow Machine" }), /What Hubris was told about Harlow Machine/);
  assert.doesNotMatch(businessScreen(now, { q: "forklift service" }), /What you told Hubris/);
  assert.doesNotMatch(JSON.stringify(r.log), /zinc/, "the log never holds the words");
  const out = memoryAnswer(now, { do: "forget", id: r.log.detail.id }, { at: later });
  assert.deepEqual(out.setup.memory.notes, []);
});

test("a note taken on a thing's page is kept on that thing, and nothing else in the setup is touched", () => {
  const before = withSetup({ gaps: [{ id: "g", words: "A gap said before", at }], aliases: { item: {} } });
  const r = actAnswer(before, { name: "add_note", kind: "customer", key: "Harlow Machine", args: { words: "Gate code is on the tag." } }, { day: at.slice(0, 10), at });
  assert.deepEqual({ gaps: r.setup.gaps, aliases: r.setup.aliases }, { gaps: before.setup.gaps, aliases: before.setup.aliases });
  assert.equal(r.setup.memory.notes[0].about.title, "Harlow Machine");
  assert.doesNotMatch(JSON.stringify(r.log), /Gate code/);
  const ps = passagesOf({ setup: r.setup });
  assert.equal(aboutThing(ps, { kind: "customer", key: "harlow machine", title: "Harlow Machine" }).length, 1);
  assert.equal(aboutThing(ps, { kind: "item", key: "HB-8", title: "Hex bolt" }).length, 0);
  assert.match(businessScreen(withSetup(r.setup), r.shown), /Gate code is on the tag\./);
});

test("only the owner's own sign-in keeps or reads one: a setup sitting cannot", () => {
  assert.equal(mayInSitting("POST", "https://x/api/owner", { memory: { do: "note", words: "Anything" } }), false);
  assert.equal(mayInSitting("GET", "https://x/api/owner?business=told=1"), false);
});

test("through the app's one door: kept for the business whose owner is signed in, and no other can find it", async () => {
  const seats = { "tok-a": ["user-a", "client-a"], "tok-b": ["user-b", "client-b"] };
  const people = Object.entries(seats).map(([token, [id, client_id]]) => ({ token, id, client_id }));
  const db = { ...fakeDb({ clients: people.map((x) => ({ id: x.client_id, company_name: x.client_id })), client_users: people.map((x) => ({ client_id: x.client_id, user_id: x.id })) }),
    auth: { async getUser(t) { const x = people.find((y) => y.token === t); return x ? { data: { user: { id: x.id, email: "owner@invented.example" } }, error: null } : { data: { user: null }, error: { message: "bad jwt" } }; } } };
  const file = () => ({ setup: { gaps: [], steps: { opened_at: at } }, invoices: { name: "sales.csv", rows: inputs.rows, at } });
  const store = memoryStore({ clients: { "client-a": file(), "client-b": file() } });
  const ask = async (token, body, query = "", makeAnthropic = null) => {
    const r = await handleOwner(new Request(`https://hubricon.com/api/owner${query}`, { method: body ? "POST" : "GET", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) }),
      { env: { SUPABASE_URL: "https://db.invented.example", SUPABASE_SERVICE_ROLE_KEY: "invented" }, db, makeStore: () => store, makeAnthropic, now: () => new Date(at) });
    return { status: r.status, ...(await r.json()) };
  };
  const kept = await ask("tok-a", { memory: { do: "document", name: "How we run.txt", text: TEXT } });
  assert.deepEqual([kept.status, kept.said], [200, "Kept: How we run.txt. Search for anything in it."]);
  const q = `?business=${encodeURIComponent("q=restocking+fee")}`;
  assert.match((await ask("tok-a", null, q)).html, /15% restocking fee.*How we run\.txt, lines 11 to 13/s);
  assert.doesNotMatch((await ask("tok-b", null, q)).html, /restocking fee applies/);
  assert.equal(store.logs.filter((l) => l.what === "memory_kept").length, 1);
  assert.doesNotMatch(JSON.stringify(store.logs), /restocking/);
  // a note and a gap, each kept beside the other
  await ask("tok-b", { memory: { do: "note", words: "Kept beside a gap." } });
  await ask("tok-b", { gap: { do: "say", words: "Zorp the blim every single morning." } });
  const b = (await store.inputs("client-b")).setup;
  assert.deepEqual([b.memory.notes.length, b.gaps.length], [1, 1]);
  assert.equal((await ask("tok-a", { memory: { do: "note", words: "" } })).status, 422);
  assert.equal((await ask("nobody", { memory: { do: "note", words: "Anything at all" } })).status, 401);
});

test("what the owner typed in Hubris is found by the owner, and by nobody else unless they typed it", () => {
  const gap = (id, words, by) => ({ id, words, at, by }), now = withSetup({ gaps: [gap("g1", "I retype every zinc delivery change at night.", { id: "owner", name: "Dee", role: "owner" }), gap("g2", "Nobody tracks the zinc returns.", { id: "m1", name: "Sam", role: "manager" }), gap("g3", "The zinc racks are a mess.", null)] });
  const as = (role, id) => businessScreen(now, { q: "zinc" }, { seat: seatOf({ role, sees_prices: true, sees_costs: true }), me: { id, name: "Sam" } }), owner = as("owner", "owner"), manager = as("manager", "m1");
  for (const w of [/retype every zinc/, /zinc returns/, /zinc racks/]) assert.match(owner, w); assert.match(owner, /What you told Hubris/);
  assert.match(manager, /zinc returns/); assert.doesNotMatch(manager, /retype every|zinc racks|What you told Hubris/); assert.match(manager, /What Hubris was told/);
  assert.doesNotMatch(businessScreen(now, { told: true }, { seat: seatOf({ role: "manager", sees_prices: true, sees_costs: true }), me: { id: "m1", name: "Sam" } }), /retype every/);
});
