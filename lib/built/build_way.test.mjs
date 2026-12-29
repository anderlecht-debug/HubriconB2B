// From a need typed in Build to the software for it that is on (docs/build/BUILDER.md, section 5), over the real route and the real connector, with the
// builder on: one way on and no word of lists, the request tied to the piece that answers it, and with the builder off nothing of it.
import test from "node:test";
import assert from "node:assert/strict";
import { appOf, listen } from "../../scripts/trial/serve.mjs";
import { assistant } from "../../scripts/trial/connector.mjs";
import { builtRoom, mcpDialog } from "../owner_page.js";

const FILES = (name, id = name.toLowerCase().replace(/\W/g, "_")) => ({ "manifest.json": JSON.stringify({ name, does: "Keeps what is entered.", adds: [{ id, name: "Entry", plural: "Entries", means: "one entry", key: id, properties: { [id]: { type: "text", means: "what it is" } } }], changes: [{ kind: id, may: ["add"] }], checks: [] }), "index.html": "<main id=out></main>", "app.js": 'document.querySelector("#out").textContent = "ready";' });
const on = async (built) => {
  const app = await appOf(built === null ? { built } : {}), { server, url } = await listen(app, 0), base = url.replace(/\/$/, ""); test.after(() => server.close());
  const cookie = (await fetch(base)).headers.get("set-cookie").split(";")[0], ask = async (body) => { const r = await fetch(`${base}/api/owner`, body ? { method: "POST", headers: { "content-type": "application/json", cookie, origin: base, "sec-fetch-site": "same-origin" }, body: JSON.stringify(body) } : { headers: { cookie } }); return { status: r.status, data: await r.json() }; };
  const at = async (hash) => (await (await fetch(`${base}/api/owner?business=${encodeURIComponent(hash.replace(/^#business\?/, ""))}`, { headers: { cookie } })).json()).html, build = async () => builtRoom((await ask()).data.view);
  return { app, ask, at, build, connect: async () => { const ai = assistant(await app.connect(base)); await ai.start(); return ai; }, made: async (made) => (await ask({ made })).data };
};
const words = (html) => html.replace(/<[^>]+>/g, " ").replace(/&#39;/g, "'").replace(/\s+/g, " "), WASH = "Keep track of when each truck was washed and by whom";
const say = async (w, text) => { const r = (await w.ask({ gap: { do: "say", words: text } })).data; return { open: r.open, id: new URLSearchParams(r.open.split("?")[1]).get("build").slice(4) }; };
const rowOf = (html, text) => html.split("<tr ").slice(1).find((x) => words(x).includes(text)) ?? "";

test("with the builder on, what they typed goes to their own Claude in one press, with how to connect it and a way to start from a spreadsheet, and no talk of lists", async () => {
  const w = await on(), { open, id } = await say(w, WASH), html = await w.at(open), said = words(html);
  assert.match(html, /data-mcp-copy="Build this for me in Hubricon:/); assert.match(html, new RegExp(`Keep track of when each truck was washed and by whom\\s+\\(Hubricon request ${id}\\)`)); assert.equal(html.match(/ws-btn-1/g).length, 1, "one main button");
  assert.match(said, /Your Claude builds this/); assert.match(said, /isn't connected yet\. Connect it/); assert.match(html, /href="#business\?piece=new">Start from a spreadsheet/); assert.doesNotMatch(said, /\blists?\b|ready list|Is it (one of these|this one)/i);
  assert.match(html, /data-mcp-open data-words="Build this for me/); assert.match(html, /<textarea[^>]*>Keep track of when/);
  // on Build itself: the same way on, and the page that takes a spreadsheet is a press away before anything was written
  const room = await w.build(); assert.match(rowOf(room, WASH), /Give it to your Claude/); assert.match(room, /href="#business\?piece=new"/); assert.doesNotMatch(room, /See what I have ready/);
  assert.match(mcpDialog({}, { builder: true }), /builds the software you ask it for/); assert.doesNotMatch(words(mcpDialog({}, { builder: true })), /\blist\b/);
  await (await w.connect()).use("software_list"); assert.match(words(await w.at(open)), /Your Claude is connected\./);
});
test("what their Claude writes for a request that it names is that request, built, with a link once it is on", async () => {
  const w = await on(), { open, id } = await say(w, WASH), ai = await w.connect();
  assert.match((await ai.use("build_guide")).says, new RegExp(`${id}: ${WASH}`));
  const wrote = await ai.use("software_write", { files: FILES("Truck washes"), asked: "A wash log, please.", request: id }), piece = /piece (p\d+)/.exec(wrote.says)[1];
  assert.match(rowOf(await w.build(), WASH), /data-state="draft"[\s\S]*piece=p1">Try it/); assert.doesNotMatch(rowOf(await w.build(), WASH), /Not built yet/);
  assert.match(words(await w.at(open)), /Your Claude wrote it\. Try it, then turn it on\. Open Truck washes/);
  assert.match((await w.made({ do: "on", piece, n: 1 })).said, /is on/); const row = rowOf(await w.build(), WASH); assert.match(row, /data-state="on"/); assert.match(row, /href="#business\?piece=p1"/); assert.match(words(await w.at(open)), /it is on\. Open Truck washes/);
  assert.doesNotMatch((await ai.use("build_guide")).says, new RegExp(WASH), "one that is answered isn't offered as still asked");
  assert.deepEqual((await w.made({ do: "open", piece })).requests, { answers: [{ id, words: WASH }], open: [] });
  // taken out, it isn't built any more
  await w.made({ do: "out", piece }); assert.match(rowOf(await w.build(), WASH), /Not built yet|data-state="plan"/);
});
test("a request nobody named is tied by its very words, or by the owner in one press, who can take a wrong one off again", async () => {
  const w = await on(), one = await say(w, WASH), two = await say(w, "Show which trailer is at which yard today"), ai = await w.connect();
  const p1 = /piece (p\d+)/.exec((await ai.use("software_write", { files: FILES("Truck washes"), asked: `They said: ${WASH}. Start small.` })).says)[1]; await w.made({ do: "on", piece: p1, n: 1 }); assert.match(rowOf(await w.build(), WASH), /data-state="on"/);
  const p2 = /piece (p\d+)/.exec((await ai.use("software_write", { files: FILES("Yard board"), asked: "A board of trailers.", request: "nosuch" })).says); assert.ok(p2, "an id that isn't there is no reason to refuse"); await w.made({ do: "on", piece: p2[1], n: 1 });
  assert.match(rowOf(await w.build(), "Show which trailer"), /data-state="plan"/); assert.deepEqual((await w.made({ do: "open", piece: p2[1] })).requests, { answers: [], open: [{ id: two.id, words: "Show which trailer is at which yard today" }] });
  assert.match((await w.made({ do: "answers", piece: p2[1], request: two.id })).said, /Yard board/); assert.match(rowOf(await w.build(), "Show which trailer"), /data-state="on"[\s\S]*piece=p2/);
  await w.made({ do: "answers", piece: p1, request: one.id, no: true }); assert.match(rowOf(await w.build(), WASH), /data-state="plan"/); await w.made({ do: "answers", piece: p1, request: one.id }); assert.match(rowOf(await w.build(), WASH), /data-state="on"/);
  assert.equal((await w.ask({ made: { do: "answers", piece: p1, request: "nope" } })).status, 404);
});
test("with the builder off, Build is as it was", async () => {
  const w = await on(null), { open } = await say(w, "zorp the blim with the glorn"), html = await w.at(open); assert.match(words(html), /There's no ready list for that/); assert.match(html, /data-words="zorp the blim with the glorn"[^>]*>Ask your Claude/); assert.doesNotMatch(html, /piece=new|data-give/);
  const room = await w.build(); assert.match(room, /See what I have ready/); assert.doesNotMatch(room, /piece=new|Give it to your Claude/);
});
