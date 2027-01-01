// Whose a request in Hubris is (docs/build/BUILDER.md, section 5): what the owner asked for is theirs to take out and nobody else's, a manager's own is
// the manager's, one taken out can be put back, and software that is on stands in the owner's table whatever happens to the words it was written for.
// Over the real route and connector, as an owner's walk found it on 2026-12-29. Every business and name is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { appOf } from "../../scripts/trial/serve.mjs";
import { assistant } from "../../scripts/trial/connector.mjs";
import { listen } from "../../scripts/trial/serve.mjs";
import { builtRoom } from "../owner_page.js";
import { newStore } from "../../scripts/trial/built_stores.mjs";

const FILES = (name, kind = "entry") => ({ "manifest.json": JSON.stringify({ name, does: "Keeps what is entered.", adds: [{ id: kind, name: "Entry", plural: "Entries", means: "one entry", key: "what", properties: { what: { type: "text", means: "what it is" } } }], changes: [{ kind, may: ["add"] }], open_to: ["manager"], checks: [] }), "index.html": "<main id=out></main>", "app.js": 'document.querySelector("#out").textContent = "ready";' });
const RACK = "Keep track of which bolt of fabric is on which rack", TRUCK = "Write down when each truck was washed and by whom";
const words = (html) => html.replace(/<[^>]+>/g, " ").replace(/&#39;/g, "'").replace(/\s+/g, " ");
async function world(how = {}) {
  const app = await appOf({ built: newStore({ sharing: false }), ...how }), { server, url } = await listen(app, 0), base = url.replace(/\/$/, ""); test.after(() => server.close());
  const as = async (door) => {
    const cookie = (await fetch(`${base}${door}`, { redirect: "manual" })).headers.get("set-cookie").split(";")[0];
    const ask = async (body) => { const r = await fetch(`${base}/api/owner`, body ? { method: "POST", headers: { "content-type": "application/json", cookie, origin: base, "sec-fetch-site": "same-origin" }, body: JSON.stringify(body) } : { headers: { cookie } }); return { status: r.status, data: await r.json() }; };
    const say = async (text) => { const r = await ask({ gap: { do: "say", words: text } }); return new URLSearchParams(r.data.open.split("?")[1]).get("build").slice(4); };
    return { ask, say, at: async (q) => (await (await fetch(`${base}/api/owner?business=${encodeURIComponent(q)}`, { headers: { cookie } })).json()).html, build: async () => builtRoom((await ask()).data.view) };
  };
  const connect = async () => { const ai = assistant(await app.connect(base)); await ai.start(); return ai; };
  return { app, as, owner: await as("/"), manager: await as("/as/manager"), connect };
}
const write = async (w, name, id, text) => { const ai = await w.connect(), r = await ai.use("software_write", { files: FILES(name), asked: text, request: id }); assert.ok(r.ok, r.says); const piece = /piece (p\d+)/.exec(r.says)[1]; const on = await w.owner.ask({ made: { do: "on", piece, n: 1 } }); assert.equal(on.status, 200, on.data.say); return piece; };
// a request stands over Build's table until something is built for it, and software in it: a row of either
const rowOf = (html, text) => html.split(/<(?=tr |li class="op-un")/).slice(1).find((x) => words(x).includes(text)) ?? "";
const said = async (w) => ((await w.app.store.inputs(w.app.id)).setup.gaps ?? []).map((g) => g.words);

test("the owner's request is the owner's: a manager can't take it out or say it over, isn't told they said it, and is shown none they can do nothing with", async () => {
  const w = await world(), id = await w.owner.say(RACK), room = await w.manager.build();
  assert.doesNotMatch(words(room), new RegExp(RACK), "a request they can't build, open or take out isn't theirs to see"); assert.doesNotMatch(room, new RegExp(`data-gap-drop="${id}"`));
  assert.doesNotMatch(await w.manager.at(`build=gap:${id}`), new RegExp(RACK));
  const no = await w.manager.ask({ gap: { do: "drop", id } }); assert.equal(no.status, 403); assert.match(no.data.say, /The owner asked for that, so only they can take it out\./);
  // said another way over the owner's: their own words are kept beside it, and the owner's stand
  assert.equal((await w.manager.ask({ gap: { do: "say", words: TRUCK, instead: id } })).status, 200); assert.deepEqual(await said(w), [RACK, TRUCK]);
  assert.equal((await w.manager.ask({ gap: { do: "say", words: RACK } })).data.give, undefined, "and the same words again hand nobody the owner's request");
  // the manager's own is theirs, and the owner is told whose it is and may take it out too
  const mine = rowOf(await w.manager.build(), TRUCK); assert.match(words(mine), /You said it on/); assert.match(mine, /data-gap-drop=/);
  const row = rowOf(await w.owner.build(), TRUCK); assert.doesNotMatch(words(row), /You said it/); assert.match(words(row), /\w+ said it on [A-Z][a-z]{2} \d+/); assert.match(row, /data-gap-drop=/);
  assert.match(words(rowOf(await w.owner.build(), RACK)), /You said it on/);
});

test("one taken out goes back where it stood with one press; only whoever may take it out may put it back", async () => {
  const w = await world(), id = await w.owner.say(RACK); await w.owner.say(TRUCK);
  const out = await w.owner.ask({ gap: { do: "drop", id } }); assert.equal(out.status, 200); assert.match(out.data.said, /Taken out of Hubris\./); assert.deepEqual(out.data.back, { gap: { do: "back", id } }); assert.deepEqual(await said(w), [TRUCK]);
  assert.equal((await w.manager.ask({ gap: { do: "back", id } })).status, 403); assert.deepEqual(await said(w), [TRUCK]);
  const back = await w.owner.ask(out.data.back); assert.equal(back.status, 200); assert.match(back.data.said, /It is back in Hubris\./); assert.deepEqual(await said(w), [RACK, TRUCK]);
  assert.equal((await w.owner.ask(out.data.back)).status, 404, "there is one to put back, once");
});

test("nobody but the owner takes the owner's request out, whatever their role and however they send it", async () => {
  const w = await world(), id = await w.owner.say(RACK); await write(w, "Fabric rack", id, RACK);
  for (const role of ["manager", "sales", "office", "warehouse"]) {
    const one = await w.as(`/as/${role}`); assert.doesNotMatch(await one.build(), new RegExp(`data-gap-(drop|back)="${id}"`), role);
    for (const gap of [{ do: "drop", id }, { do: "drop", id, instead: id }, { do: "back", id }, { do: "say", words: TRUCK, instead: id }]) await one.ask({ gap });
    assert.ok((await said(w)).includes(RACK), `${role}: it stands`); assert.equal((await one.ask({ gap: { do: "drop", id } })).status, 403, role);
  }
});

test("taken out, it waits in the owner's table to be put back, after a reload and on another day, and comes back whole: its words, its place and its software", async () => {
  const w = await world({ today: "2026-12-29" }), id = await w.owner.say(RACK), truck = await w.owner.say(TRUCK), piece = await write(w, "Fabric rack", id, RACK), before = structuredClone((await w.app.store.inputs(w.app.id)).setup.gaps), was = (await w.owner.ask()).data.view.answers;
  await w.owner.ask({ gap: { do: "drop", id } }); await w.owner.ask({ gap: { do: "drop", id: truck } });
  w.app.later(6 * 864e5); const owner = await w.as("/"), row = rowOf(await owner.build(), TRUCK);
  assert.match(words(row), /You took it out on Dec 29/); assert.match(row, new RegExp(`data-gap-back="${truck}"`)); assert.match(row, /Put it back/); assert.match(words(row), /Taken out/); assert.doesNotMatch(words(row), /Turned off/); assert.doesNotMatch(row, /data-gap-drop/);
  assert.match(await owner.build(), new RegExp(`data-gap-back="${id}"`)); assert.doesNotMatch(await (await w.as("/as/manager")).build(), /data-gap-back/);
  await owner.ask({ gap: { do: "back", id: truck } }); await owner.ask({ gap: { do: "back", id } });
  assert.deepEqual((await w.app.store.inputs(w.app.id)).setup.gaps, before); assert.deepEqual((await owner.ask()).data.view.answers, was); assert.ok(was.some((a) => a.id === piece && a.gap === id && a.on)); assert.doesNotMatch(await owner.build(), /data-gap-back/);
});

test("software that is on stands in the owner's table whatever becomes of the request, and nobody is told it isn't built yet", async () => {
  const w = await world(), id = await w.owner.say(RACK), piece = await write(w, "Fabric rack", id, RACK);
  assert.match(rowOf(await w.owner.build(), "Fabric rack"), /data-state="on"/);
  // who can't open it isn't shown it, as wanted or as built
  const theirs = words(await w.manager.build()); assert.doesNotMatch(theirs, /Fabric rack|Not built yet/); assert.doesNotMatch(theirs, new RegExp(RACK));
  const out = await w.owner.ask({ gap: { do: "drop", id } }); assert.match(out.data.said, /Fabric rack stays on\./);
  const row = rowOf(builtRoom(out.data.view), "Fabric rack"); assert.match(row, /data-state="on"/); assert.match(row, new RegExp(`href="#business\\?piece=${piece}"`));
  // a second piece nobody typed a request for is in the table too, once, a draft until it is turned on
  const ai = await w.connect(), two = await ai.use("software_write", { files: FILES("Yard board", "yard_note"), asked: "told to their LLM" }); assert.ok(two.ok, two.says);
  const room = await w.owner.build(); assert.match(rowOf(room, "Yard board"), /data-state="draft"/); assert.equal(room.split('data-built-row="Fabric rack"').length, 2);
});

test("a manager's own request that is built is a way in where they may open the software, and is gone from their table where they can't", async () => {
  for (const sharing of [false, true]) {
    const w = await world({ built: newStore({ sharing }) }), id = await w.manager.say(TRUCK), piece = await write(w, "Truck wash", id, TRUCK), room = await w.manager.build();
    assert.doesNotMatch(words(room), /Not built yet/);
    if (sharing) { assert.match(rowOf(room, "Truck wash"), /data-state="on"/); assert.match(room, new RegExp(`href="#business\\?piece=${piece}"`)); } else { assert.equal(rowOf(room, TRUCK), ""); assert.doesNotMatch(room, /Truck wash/); assert.doesNotMatch(await w.manager.at(`build=gap:${id}`), /data-near-screen/); }
  }
});

test("a manager's map never says nothing is built while software is on, nor that any may be opened to them while it can't be, nor that words of theirs are kept when they said none", async () => {
  const w = await world(), id = await w.owner.say(RACK); await write(w, "Fabric rack", id, RACK);
  const map = words(await w.manager.at("")); assert.doesNotMatch(map, /Nothing yet\. Say what's missing|Fabric rack|Your words are kept/); assert.doesNotMatch(map, /open to you|turns on for you|Built on it/);
  await w.manager.say(TRUCK); assert.match(words(await w.manager.at("")), /Your words are kept/);
  assert.match(words(await w.owner.at("")), /Built on it 1 .*Fabric rack/);
});

test("a change asked for on a piece's own screen: the owner's alone, kept whole with its name, waiting until the newer version is on, and never what the piece is known by", async () => {
  const w = await world(), id = await w.owner.say(RACK), piece = await write(w, "Fabric rack", id, RACK), WANT = "Show the oldest bolt first, and never one that is sold";
  const ask = (one, more = {}) => one.ask({ gap: { do: "say", words: WANT, change: piece, ...more } });
  assert.notEqual((await ask(w.manager)).status, 200); assert.equal((await ask(w.owner, { change: "p99" })).status, 404); assert.equal((await ask(w.owner, { words: "red" })).status, 422, "its name doesn't make a request of too few words"); assert.deepEqual(await said(w), [RACK]);
  const got = await ask(w.owner); assert.equal(got.status, 200, got.data.say); const { give } = got.data; assert.equal(give.words, `Change Fabric rack: ${WANT}`); assert.equal(give.done, null);
  assert.match(words(rowOf(await w.owner.build(), WANT)), /You said it on .* Build it/); assert.match(await w.owner.at(""), /Show the oldest bolt first/, "on the map while it waits"); assert.doesNotMatch(await w.owner.at(""), new RegExp(RACK), "what is built is not missing any more");
  // the piece isn't asked whether it is the answer to a change of itself
  const open = async () => (await w.owner.ask({ made: { do: "open", piece } })).data; assert.deepEqual((await open()).requests.open, []);
  const ai = await w.connect(), r = await ai.use("software_write", { piece, version: 1, edits: [{ file: "app.js", old: '"ready"', new: '"oldest first"' }], request: give.id }); assert.ok(r.ok, r.says);
  const waits = await w.owner.at(""); assert.match(waits, new RegExp(`href="#business\\?piece=${piece}&amp;draft=1">Try it<`), "the newer version waits to be tried");
  assert.equal((await w.owner.ask({ made: { do: "on", piece, n: 2 } })).status, 200); assert.doesNotMatch(await w.owner.at(""), /Show the oldest bolt first/, "on, so it is not missing");
  assert.match(words(await w.owner.build()), new RegExp(`Fabric rack .*${RACK}`), "the piece is still known by what it was asked for first");
});
