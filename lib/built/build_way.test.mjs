// From a need typed in Hubris to the software for it that is on (docs/build/BUILDER.md, section 5), over the real route and the real connector, with the
// builder on: one way on and no word of lists, the request tied to the piece that answers it, and with the builder off nothing of it.
import test from "node:test";
import assert from "node:assert/strict";
import { appOf, listen } from "../../scripts/trial/serve.mjs";
import { assistant } from "../../scripts/trial/connector.mjs";
import { builtRoom, mcpDialog } from "../owner_page.js";

const FILES = (name, id = name.toLowerCase().replace(/\W/g, "_")) => ({ "manifest.json": JSON.stringify({ name, does: "Keeps what is entered.", adds: [{ id, name: "Entry", plural: "Entries", means: "one entry", key: id, properties: { [id]: { type: "text", means: "what it is" } } }], changes: [{ kind: id, may: ["add"] }], checks: [] }), "index.html": "<main id=out></main>", "app.js": 'document.querySelector("#out").textContent = "ready";' });
const on = async (built, more = {}) => {
  const app = await appOf(built === null ? { built } : more), { server, url } = await listen(app, 0), base = url.replace(/\/$/, ""); test.after(() => server.close());
  const cookie = (await fetch(base)).headers.get("set-cookie").split(";")[0], ask = async (body) => { const r = await fetch(`${base}/api/owner`, body ? { method: "POST", headers: { "content-type": "application/json", cookie, origin: base, "sec-fetch-site": "same-origin" }, body: JSON.stringify(body) } : { headers: { cookie } }); return { status: r.status, data: await r.json() }; };
  const at = async (hash) => (await (await fetch(`${base}/api/owner?business=${encodeURIComponent(hash.replace(/^#business\?/, ""))}`, { headers: { cookie } })).json()).html, build = async () => builtRoom((await ask()).data.view);
  return { app, ask, at, build, connect: async () => { const ai = assistant(await app.connect(base)); await ai.start(); return ai; }, made: async (made) => (await ask({ made })).data };
};
const words = (html) => html.replace(/<[^>]+>/g, " ").replace(/&#39;/g, "'").replace(/\s+/g, " "), WASH = "Keep track of when each truck was washed and by whom";
const say = async (w, text) => { const r = (await w.ask({ gap: { do: "say", words: text } })).data; return { open: r.open, id: new URLSearchParams(r.open.split("?")[1]).get("build").slice(4) }; };
// a row of the gaps over Build's table, or of the table itself: whichever says it
const rowOf = (html, text) => html.split(/<(?=tr |li class="op-un")/).slice(1).find((x) => words(x).includes(text)) ?? "";

test("with the builder on, what they typed is handed to their own LLM, which is connected right there, with a way to start from a spreadsheet, and no talk of lists", async () => {
  const w = await on(), { open, id } = await say(w, WASH), html = await w.at(open), said = words(html);
  assert.doesNotMatch(html, /data-mcp-copy="Build this/, "nothing to copy before there is somewhere to paste it"); assert.match(html, new RegExp(`data-give="${id}"[^>]*data-give-words="${WASH}"`)); assert.equal(html.match(/ws-btn-1|class="ow-yes"/g).length, 1, "one main button");
  assert.match(said, /Your LLM builds this/); assert.match(said, /Connect your LLM\s+Works with the Claude you already use/); assert.doesNotMatch(said, /\blists?\b|Is it (one of these|this one)/i);
  assert.match(html, /<textarea[^>]*>Keep track of when/);
  // on Hubris itself: the same way on, and the page that takes a spreadsheet is a press away before anything was written
  const room = await w.build(); assert.match(rowOf(room, WASH), new RegExp(`data-gap-build="${id}"[^>]*>Build it<`)); assert.match(room, /href="#business\?piece=new"/); assert.doesNotMatch(room, /See what I have ready/);
  const panel = mcpDialog({}); assert.match(panel, /data-mcp-copy="https:\/\/www\.hubricon\.com\/mcp"/); assert.match(words(panel), /Press Allow on the Hubricon page that opens/); assert.doesNotMatch(words(panel), /\blists?\b/);
  await (await w.connect()).use("software_list"); const then = await w.at(open); assert.match(then, /data-mcp-copy="Build this for me in Hubricon:/); assert.match(then, new RegExp(`${WASH}\\s+\\(Hubricon request ${id}\\)`)); assert.match(then, /data-give-on/);
});
test("what their Claude writes for a request that it names is that request, built, with a link once it is on", async () => {
  const w = await on(), { open, id } = await say(w, WASH), ai = await w.connect();
  assert.match((await ai.use("build_guide")).says, new RegExp(`${id}: ${WASH}`));
  const wrote = await ai.use("software_write", { files: FILES("Truck washes"), asked: "A wash log, please.", request: id }), piece = /piece (p\d+)/.exec(wrote.says)[1];
  assert.match(rowOf(await w.build(), WASH), /data-state="draft"[\s\S]*piece=p1">Try it/); assert.doesNotMatch(rowOf(await w.build(), WASH), /Build it</);
  assert.match(words(await w.at(open)), /Your LLM wrote it\./);
  assert.match((await w.made({ do: "on", piece, n: 1 })).said, /is on/); const row = rowOf(await w.build(), WASH); assert.match(row, /data-state="on"/); assert.match(row, /href="#business\?piece=p1"/); assert.match(words(await w.at(open)), /it is on\. Open Truck washes/);
  assert.doesNotMatch((await ai.use("build_guide")).says, new RegExp(WASH), "one that is answered isn't offered as still asked");
  assert.deepEqual((await w.made({ do: "open", piece })).requests, { answers: [{ id, words: WASH }], open: [] });
  // taken out, it isn't built any more
  await w.made({ do: "out", piece }); assert.match(rowOf(await w.build(), WASH), /data-gap-build="[^"]*"[^>]*>Build it</);
});
test("a request nobody named is tied by its very words, or by the owner in one press, who can take a wrong one off again", async () => {
  const w = await on(), one = await say(w, WASH), two = await say(w, "Show which trailer is at which yard today"), ai = await w.connect();
  const p1 = /piece (p\d+)/.exec((await ai.use("software_write", { files: FILES("Truck washes"), asked: `They said: ${WASH}. Start small.` })).says)[1]; await w.made({ do: "on", piece: p1, n: 1 }); assert.match(rowOf(await w.build(), WASH), /data-state="on"/);
  const p2 = /piece (p\d+)/.exec((await ai.use("software_write", { files: FILES("Yard board"), asked: "A board of trailers.", request: "nosuch" })).says); assert.ok(p2, "an id that isn't there is no reason to refuse"); await w.made({ do: "on", piece: p2[1], n: 1 });
  assert.match(rowOf(await w.build(), "Show which trailer"), /data-gap-build="[^"]*"[^>]*>Build it</); assert.deepEqual((await w.made({ do: "open", piece: p2[1] })).requests, { answers: [], open: [{ id: two.id, words: "Show which trailer is at which yard today" }] });
  assert.match((await w.made({ do: "answers", piece: p2[1], request: two.id })).said, /Yard board/); assert.match(rowOf(await w.build(), "Show which trailer"), /data-state="on"[\s\S]*piece=p2/);
  await w.made({ do: "answers", piece: p1, request: one.id, no: true }); assert.match(rowOf(await w.build(), WASH), /data-gap-build="[^"]*"[^>]*>Build it</); await w.made({ do: "answers", piece: p1, request: one.id }); assert.match(rowOf(await w.build(), WASH), /data-state="on"/);
  assert.equal((await w.ask({ made: { do: "answers", piece: p1, request: "nope" } })).status, 404);
});
test("what is written is said on the request it answers and on no other; one that names none is claimed only where one request alone waits", async () => {
  const w = await on(), WAX = "Tell me which waxes ran out before the week was done", one = await say(w, WASH), two = await say(w, WAX), ai = await w.connect(), look = async (requests, since) => await w.made({ do: "look", piece: "new", requests, ...(since ? { since } : {}) });
  const { since } = await look([one.id, two.id]); assert.deepEqual((await look([one.id, two.id], since)).wrote, []);
  // the second is answered while both hand-overs stand open, or the first alone does
  await ai.use("software_write", { files: FILES("Wax board"), asked: "A wax board.", request: two.id }); assert.deepEqual((await look([one.id, two.id], since)).wrote, [{ request: two.id, piece: "p1" }]);
  const first = await look([one.id], since); assert.deepEqual([first.wrote, first.piece], [[], null], "never the other request's");
  assert.deepEqual([await w.made({ do: "look", piece: "new", request: one.id, since })].map((x) => x.piece), [null], "nor for a page opened before this");
  // one request waits, and what is written says nothing: it is that one's
  await ai.use("software_write", { files: FILES("Wash log"), asked: "A log." }); assert.deepEqual((await look([one.id, two.id], since)).wrote, [{ request: one.id, piece: "p2" }, { request: two.id, piece: "p1" }]);
  // another waits as well: nobody says which it is
  const three = await say(w, "Show which trailer is at which yard today"); assert.deepEqual((await look([one.id, three.id], since)).wrote, []);
});
test("with the builder off, their words are still handed over, and no page for a spreadsheet is named", async () => {
  const w = await on(null), { open } = await say(w, "zorp the blim with the glorn"), html = await w.at(open); assert.match(html, /data-give-words="zorp the blim with the glorn"/); assert.doesNotMatch(html, /piece=new/);
  const room = await w.build(); assert.doesNotMatch(room, /See what I have ready|piece=new/);
});
test("software an owner has written before they sent in a single file knows what day it is", async () => {
  const w = await on(undefined, { fresh: true, today: "2026-12-30" }), files = FILES("Van services", "van"), ai = await w.connect();
  const m = JSON.parse(files["manifest.json"]); m.adds[0].properties.due = { type: "date", means: "the day it is due" }; m.today = [{ kind: "van", when: [{ property: "due", op: "filled" }], title: "{van} is due", day: "due" }]; files["manifest.json"] = JSON.stringify(m);
  const wrote = await ai.use("software_write", { files }), piece = /piece (p\d+)/.exec(wrote.says)?.[1]; assert.ok(piece, wrote.says);
  const at = await w.made({ do: "open", piece, draft: true }); assert.match(at.me.today, /^\d{4}-\d\d-\d\d$/);
  const kept = await w.made({ do: "save", piece, n: 1, draft: true, ops: [{ do: "add", kind: "van", values: { van: "Van 7", due: at.me.today } }] }); assert.ok(!kept.say, kept.say); assert.equal((await w.made({ do: "today", piece, n: 1, draft: true })).today[0].on, "Today");
});
