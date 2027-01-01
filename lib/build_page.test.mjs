// The build screen (docs/build/BUILD.md; lib/build_page.js, lib/build_screen.js, lib/built_table.js), asked for the way a signed-in
// person's browser asks: a gap said, what it opens on, turned on, and what each person may see of it. Every business is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { appOf } from "../scripts/trial/serve.mjs";
import { stateLine, STATE, wholeDrawing, wiring } from "./build_page.js";
import { buildHref } from "./built_table.js";
import { NEVER_SAY } from "./owner.js";
import { ownerPage } from "./owner_page.js";

/** Someone signed in to one invented business, and what they ask for. */
async function signedIn(app, door = "/") {
  const cookie = (await app.fetch(new Request(`http://127.0.0.1${door}`, { redirect: "manual" }))).headers.get("set-cookie").split(";")[0];
  const ask = async (path, body) => { const r = await app.fetch(new Request(`http://127.0.0.1/api/owner${path}`, { method: body ? "POST" : "GET", headers: { cookie, origin: "http://127.0.0.1", ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined })); return { status: r.status, data: await r.json() }; };
  return { post: (body) => ask("", body), view: async () => (await ask("")).data.view, at: async (address) => (await ask(`?business=${encodeURIComponent(String(address).replace(/^#business\?/, ""))}&today=2026-06-13`)).data.html };
}
const words = (html) => html.replace(/<option[^>]*>[^<]*<\/option>/g, " ").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/\s+/g, " ");
const plain = (html, at) => { const s = words(html); assert.doesNotMatch(s, /[\u2013\u2014!]/, `${at}: no dash, no shouting`); assert.doesNotMatch(s.replace(/“[^”]*”/g, ""), NEVER_SAY, at); assert.doesNotMatch(s, /\bNaN\b|undefined|\[object/, at); };
const app = await appOf({ key: "ashgrove", lists: true, gaps: true, built: null }), owner = await signedIn(app);
const RETYPE = "I retype every order from email into QuickBooks.";

test("what they said opens on their words with Build it, and never on a list of ours", async () => {
  for (const was of [RETYPE, "Which customers buy less than they used to?", "zorp the blim"]) {
    const r = await owner.post({ gap: { do: "say", words: was } }), html = await owner.at(r.data.open);
    assert.match(r.data.open, /build=gap%3A/, r.data.say);
    assert.equal(r.data.give.words, was, "their words are what is handed over");
    assert.ok(words(html).includes(was), was);
    assert.match(html, /data-give="/);
    assert.match(html, /data-gap-form data-instead="/, "and the box says it another way");
    assert.doesNotMatch(html, /data-bs-on>|data-gap-open|data-near=|<tr data-row=/, "nothing of ours to turn on");
    plain(html, was);
    // said again, it is the same gap, handed over again
    const again = await owner.post({ gap: { do: "say", words: was } });
    assert.deepEqual([again.status, again.data.give.id], [200, r.data.give.id]);
  }
  assert.match(words(await owner.at("#business?build=gap%3Anot-one")), /isn't in Hubris any more/);
  for (const name of ["Running low", "Slow to pay"]) assert.match(words(await owner.at(buildHref(name))), /isn't in Hubris any more/, "a list nobody has on opens nothing");
  assert.ok((await owner.post({ build: { do: "on", at: "Running low", as: "" } })).status >= 400);
});

test("another row is followed back when it is picked", async () => {
  const at = `${buildHref("Open invoices")}&tab=map&box=b`, first = await owner.at(at), row = first.match(/href="([^"]+)">Follow it back/)[1].replace(/&amp;/g, "&"), next = await owner.at(`${row}&tab=map`);
  const here = (h) => words(h.match(/<li class="is-here">[\s\S]*?<\/li>/)[0]), trace = (h) => words(h.match(/data-trace[\s\S]*?<\/section>/)[0]);
  assert.notEqual(here(first), here(next));
  assert.notEqual(trace(first), trace(next));
  for (const h of [first, next]) assert.ok(trace(h).includes(here(h).match(/\$[^.]+\./)[0].slice(0, 12)), "the sentence beside it is the row's own");
});

test("where it shows is read from what is true: whose rows, which page, the report and a rule, each once there is one", async () => {
  const inputs = await app.store.inputs(app.id), name = inputs.own.find((o) => o.name === "Open invoices").name, setup = inputs.setup, put = (more) => app.store.putInput(app.id, "setup", { rows: { ...setup, ...more }, at: new Date().toISOString() });
  const shows = async () => [...(await owner.at(`${buildHref(name)}&tab=map`)).split("Where you see it")[1].split("</section>")[0].matchAll(/<b>([^<]+)<\/b><span>([^<]+)</g)].map((m) => m.slice(1).join(": "));
  const before = await shows();
  assert.equal(before[0], "Today: Every Friday");
  assert.equal(before.length, 2);
  await put({ report: { lists: [name], day: 1, at: "2026-06-01T00:00:00Z" } });
  assert.ok((await shows()).some((s) => /^Weekly report: Every Monday morning/.test(s)));
  await put({});
  assert.deepEqual(await shows(), before);
});

test("Build: the box, what they run on beside it, the drawing of it all, one table with a row for each piece, whatever its state, each opening its own screen", async () => {
  const view = await owner.view(), html = ownerPage(view, { room: "built" }), rows = [...html.matchAll(/<tr data-built-row="([^"]+)" data-state="([^"]+)"/g)];
  assert.ok(html.indexOf("data-gap-form") >= 0 && html.indexOf("data-gap-form") < html.indexOf("bt-tb") && html.indexOf("data-wiring") > 0);
  const names = rows.map((r) => r[1].replace(/&#39;/g, "'"));
  for (const x of view.yours.lists) assert.ok(names.includes(x.name), x.name);
  // what nothing is built for yet stands first, over the box and the table, each with Build it
  assert.ok(html.indexOf("data-missing") >= 0 && html.indexOf("data-missing") < html.indexOf("bt-tb"));
  for (const g of view.yours.gaps.list.filter((x) => x.state === "heard")) assert.ok(html.includes(`data-gap-build="${g.id}"`) && !names.includes(g.words), g.words);
  assert.equal(new Set(names).size, names.length, "each once");
  assert.deepEqual([...new Set(rows.map((r) => r[2]))].sort(), ["on"]);
  assert.ok(html.includes(buildHref(view.yours.lists[0].name).replace(/&/g, "&amp;")));
  for (const s of Object.values(STATE)) assert.doesNotMatch(s, NEVER_SAY);
  for (const way of ["#wiring", "#business\""]) assert.ok(html.includes(way), `Build still reaches ${way}`);
  for (const gone of ["#business?report=1", "#business?shape=1", "#business?month=", "Build a tool", "What each month came to"]) assert.ok(!html.includes(gone), `Build no longer offers ${gone}`);
  assert.match(ownerPage({ ...view, report: { lists: [names[0]], day: 1, name: "Monday" } }, { room: "built" }), /#business\?report=1[\s\S]*Ready every Monday morning/, "one already set up still opens");
});

test("what is only asked for is a full seat's; a kept list opens for whoever may see it, with nothing to change it by", async () => {
  const gap = (await owner.post({ gap: { do: "say", words: RETYPE } })).data.open;
  for (const role of ["sales", "office", "warehouse"]) {
    const them = await signedIn(app, `/as/${role}`);
    const none = await them.at(buildHref("Nothing called this"));
    for (const at of [buildHref("Running low"), buildHref("Top 20 customers"), gap]) assert.equal(await them.at(at), none, `${role}: hidden and not there read the same`);
    for (const o of (await app.store.inputs(app.id)).own) {
      const html = await them.at(buildHref(o.name));
      assert.doesNotMatch(html, /data-own-|data-gap-|data-shelf-put|You said|You asked|It answers/, `${role}: ${o.name}`);
      if (role === "warehouse") assert.doesNotMatch(words(html), /\$\d|\.csv/, `${role}: ${o.name}`);
      plain(html, `${role}: ${o.name}`);
    }
  }
});

test("a drawing escapes what a file or a person wrote, and says the names that don't fit whole", () => {
  const bad = `<img src=x onerror=1>"`, w = { files: [{ id: "invoices", name: "Invoices", icon: "order", have: true, n: 3, file: bad }], kinds: [{ kind: "customer", name: "Customers", n: 2, have: true, from: "invoices" }], built: { name: bad, state: "on", today: 1 }, shows: [{ icon: "people", name: bad, says: bad }], wires: [["f:invoices", "k:customer", true], ["k:customer", "b", true], ["b", "s:0", true]] };
  const html = wiring(w);
  assert.doesNotMatch(html, /<img/);
  assert.match(html, /title="&lt;img/);
  assert.match(wholeDrawing({ ...w, builds: [w.built], left: 4, wires: [["f:invoices", "k:customer", true], ["k:customer", "b:0", true]] }), /4 more in the table under this/);
  assert.match(stateLine("on"), /Running/);
});
