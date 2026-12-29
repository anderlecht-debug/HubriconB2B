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
const app = await appOf({ key: "ashgrove", gaps: true, built: null }), owner = await signedIn(app);
/** The address of what their words open: the list itself where it is all of what they said (lib/nearest.js sure), else their press on one of the nearest. */
const press = async (at, name = null) => {
  if (!/build=gap%3A/.test(at)) { if (name) assert.equal(at, buildHref(name)); return at; }
  const html = await owner.at(at), near = [...html.matchAll(/<h3>([^<]+)<\/h3>[\s\S]*?data-gap-open="([^"]+)" data-gap-of="([^"]+)"/g)], [, , key, id] = near.find((m) => !name || m[1] === name);
  assert.match(html, /data-near-screen/); assert.doesNotMatch(html, /data-bs-on>|<tr data-row=/, "nothing of it opens before the press");
  plain(html.replace(/run(?:s)? out/g, ""), "held up");
  return (await owner.post({ gap: { do: "open", id, key } })).data.open;
};

/** Bigger than a list, and nothing we have ready does it: it is kept, with the way to have it built whole. */
const RETYPE = "I retype every order from email into QuickBooks.";

test("a gap that can be built opens on its own screen, ready; turned on there, the same screen shows it running and where", async () => {
  const said = await owner.post({ gap: { do: "say", words: "Which customers buy less than they used to?" } });
  assert.equal(said.status, 200);
  const at = await press(said.data.open);
  assert.match(at, /^#business\?build=/);
  const ready = await owner.at(at), name = ready.match(/data-build="([^"]+)"/)[1];
  assert.match(ready, /data-build-state="ready"/);
  assert.match(words(ready), /You said: Which customers buy less than they used to\?/);
  assert.match(words(ready), /Trying it on your numbers/);
  assert.match(ready, /<p class="hb-safe">Turning it on sends nothing\.<\/p><button[^>]*>Turn it on</, "the promise stands beside the button it is about");
  assert.match(ready, /data-bs-on>Turn it on</);
  assert.ok([...ready.matchAll(/<tr data-row=/g)].length > 1, "the list itself is on it, worked out");
  const drawn = await owner.at(`${at}&tab=map`);
  assert.match(drawn, /<path class="bw-w" /, "the way to Today is drawn, and not joined yet");
  plain(ready, "ready");
  const kept = await owner.post({ build: { do: "on", at: name, as: "" } });
  assert.equal(kept.data.said, `${name} is on. It's on Today, every Monday.`);
  const on = await owner.at(at), after = await owner.at(`${at}&tab=map`);
  assert.match(on, /data-build-state="on"/);
  assert.doesNotMatch(on, /data-bs-on>/);
  assert.match(words(on), /On, every Monday/);
  assert.equal([...after.matchAll(/class="bw-n is-open"/g)].length, 1, "one step nobody has taken, and no more");
  plain(on, "on"); plain(after, "on, drawn");
  // said again, what it became opens: the same screen, by the gap it was said in
  const again = await owner.post({ gap: { do: "say", words: "Which customers buy less than they used to?" } });
  assert.equal(again.status, 422);
  assert.equal(await owner.at(again.data.open), on);
});

test("something bigger, or words Hubris can't place, open on what is nearest or on nothing ready, with the way to have it built whole and the words back in the box", async () => {
  const big = await owner.post({ gap: { do: "say", words: RETYPE } });
  assert.match(big.data.open, /build=gap%3A/, big.data.said);
  const lost = await owner.post({ gap: { do: "say", words: "zorp the blim" } });
  for (const [r, was] of [[big, RETYPE], [lost, "zorp the blim"]]) {
    const html = await owner.at(r.data.open);
    assert.equal(r.data.said, "Kept in your words. Nothing opens until you press it.");
    assert.ok(html.includes(`data-words="${was}"`), "their words go with them to their own AI");
    assert.match(html, /data-gap-form data-instead="/, "and the box says it another way");
    assert.match(words(html.match(/<textarea[\s\S]*?<\/textarea>/)[0]), new RegExp(was.slice(0, 12)));
    assert.doesNotMatch(html, /data-bs-on>/, "nothing to turn on");
    plain(html, was);
  }
  assert.match(words(await owner.at(lost.data.open)), /There's no ready list for that[\s\S]*Ask your Claude/);
  assert.match(words(await owner.at("#business?build=gap%3Anot-one")), /isn't in Build any more/);
});

test("where the nearest is a list they have on already, the press opens that one, still on, with their words on it", async () => {
  const was = "which invoices are past due", said = (await owner.post({ gap: { do: "say", words: was } })).data, had = said.view.yours.lists.find((l) => l.name === "Past due");
  assert.ok(had, "it is one they have on");
  const to = await press(said.open, "Past due"), html = await owner.at(to);
  assert.equal(to, buildHref("Past due"));
  assert.match(html, /data-build-state="on"/);
  assert.ok(words(html).includes(`You said: ${was}`), words(html).slice(0, 300));
});

test("one that waits on a file says which, with that file open in the drawing and the button that sends it", async () => {
  const at = await press((await owner.post({ gap: { do: "say", words: "What's about to run out?" } })).data.open, "Running low");
  const html = await owner.at(at), drawn = await owner.at(`${at}&tab=map`);
  assert.match(html, /data-build-state="waits"/);
  assert.match(drawn, /class="bw-n is-open is-here"[^>]* title="Stock count\. Not in yet">/);
  assert.match(words(html), /It's waiting on a stock count/);
  assert.match(words(html), /Send a stock count/);
  assert.match(html, /data-upload/);
  assert.match(html, /data-bs-on>Turn it on</, "it can be turned on for the day the file is in");
  assert.doesNotMatch(html, /<tr data-row=/, "nothing to show, so no empty list");
  plain(html.replace(/run out/g, ""), "waits");   // "items about to run out": lib/tool_recipes.js
});

test("another row is followed back when it is picked", async () => {
  const at = `${buildHref("Past due")}&tab=map&box=b`, first = await owner.at(at), row = first.match(/href="([^"]+)">Follow it back/)[1].replace(/&amp;/g, "&"), next = await owner.at(`${row}&tab=map`);
  const here = (h) => words(h.match(/<li class="is-here">[\s\S]*?<\/li>/)[0]), trace = (h) => words(h.match(/data-trace[\s\S]*?<\/section>/)[0]);
  assert.notEqual(here(first), here(next));
  assert.notEqual(trace(first), trace(next));
  for (const h of [first, next]) assert.ok(trace(h).includes(here(h).match(/\$[^.]+\./)[0].slice(0, 12)), "the sentence beside it is the row's own");
});

test("where it shows is read from what is true: whose rows, which page, the report and a rule, each once there is one", async () => {
  const inputs = await app.store.inputs(app.id), name = inputs.own.find((o) => o.name === "Past due").name, setup = inputs.setup, put = (more) => app.store.putInput(app.id, "setup", { rows: { ...setup, ...more }, at: new Date().toISOString() });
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
  // what they said and have pressed nothing for is under those words, and nothing is ready that they did not press or we did not find
  for (const x of [...view.yours.lists, ...view.yours.proposed]) assert.ok(names.includes(x.name), x.name);
  for (const g of view.yours.gaps.list.filter((x) => x.state === "heard")) assert.ok(names.includes(g.words), g.words);
  assert.equal(new Set(names).size, names.length, "each once");
  assert.deepEqual([...new Set(rows.map((r) => r[2]))].sort(), ["on", "plan", "ready", "waits"]);
  assert.ok(html.includes(buildHref(view.yours.lists[0].name).replace(/&/g, "&amp;")));
  for (const s of Object.values(STATE)) assert.doesNotMatch(s, NEVER_SAY);
  for (const way of ["#business?shape=1", "#business?report=1", "#business?month=", "#wiring", "#business\""]) assert.ok(html.includes(way), `Build still reaches ${way}`);
});

test("what is only ready, and what is only asked for, is a full seat's; a kept list opens for whoever may see it, with nothing to change it by", async () => {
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
  const manager = await signedIn(app, "/as/manager");
  assert.match(await manager.at(buildHref("Running low")), /data-build-state="waits"/);
});

test("a drawing escapes what a file or a person wrote, and says the names that don't fit whole", () => {
  const bad = `<img src=x onerror=1>"`, w = { files: [{ id: "invoices", name: "Invoices", icon: "order", have: true, n: 3, file: bad }], kinds: [{ kind: "customer", name: "Customers", n: 2, have: true, from: "invoices" }], built: { name: bad, state: "on", today: 1 }, shows: [{ icon: "people", name: bad, says: bad }], wires: [["f:invoices", "k:customer", true], ["k:customer", "b", true], ["b", "s:0", true]] };
  const html = wiring(w);
  assert.doesNotMatch(html, /<img/);
  assert.match(html, /title="&lt;img/);
  assert.match(wholeDrawing({ ...w, builds: [w.built], left: 4, wires: [["f:invoices", "k:customer", true], ["k:customer", "b:0", true]] }), /4 more in the table under this/);
  assert.match(stateLine("on"), /Running/);
});
