// Your business tells what is built on it (docs/build/ONTOLOGY.md): over the real route and the real connector, with a made-up company. What is on is
// under the map with where it opens, what it keeps is on the map with its count and its links, and what is missing never leaves.
import test from "node:test";
import assert from "node:assert/strict";
import { appOf, listen } from "../../scripts/trial/serve.mjs";
import { builtRoom } from "../owner_page.js";
import { handKept } from "../../scripts/trial/hand_kept.mjs";
import { checkKind } from "../ontology.js";

const text = (html) => html.replace(/<[^>]+>/g, " ").replace(/&#39;/g, "'").replace(/\s+/g, " ");
const CLOSE = [];
test.after(() => { for (const f of CLOSE) f(); });
async function on(how = {}) {
  const app = await appOf(how), { server, url } = await listen(app, 0), base = url.replace(/\/$/, ""); CLOSE.push(() => server.close());
  const seat = async (as = "") => { const cookie = (await fetch(`${base}${as}`, { redirect: "manual" })).headers.get("set-cookie").split(";")[0], head = { cookie, origin: base, "sec-fetch-site": "same-origin" };
    return { map: async (q = "") => (await (await fetch(`${base}/api/owner?business=${encodeURIComponent(q)}`, { headers: head })).json()).html, view: async () => (await (await fetch(`${base}/api/owner`, { headers: head })).json()).view,
      ask: async (body) => { const r = await fetch(`${base}/api/owner`, { method: "POST", headers: { "content-type": "application/json", ...head }, body: JSON.stringify(body) }); return { status: r.status, data: await r.json() }; } }; };
  return { app, seat };
}
const WITH = await on({ piece: true }), PLAIN = await on();   // one invented company with a piece on, and one with none, for every test
for (const { app } of [WITH, PLAIN]) { const { setup, rows } = await app.store.inputs(app.id); await app.store.putInput(app.id, "setup", { rows: handKept(setup, { rows }), at: "2026-06-10T12:00:00.000Z" }); }   // each keeps its loaned gauges by hand
const node = (html, kind) => new RegExp(`<a class="om-node[^>]*data-k="${kind}"[\\s\\S]*?</a>`).exec(html)?.[0] ?? "";
const pick = (html, kind) => new RegExp(`<section class="om-pick"[^>]*data-pick="${kind}"[\\s\\S]*?</section>`).exec(html)?.[0] ?? "";

test("a piece that is on is in Built on it, opens from there, and what it keeps is on the map with its count and its links", async () => {
  const w = WITH, me = await w.seat(), html = await me.map(), [piece] = await w.app.built.pieces(w.app.id), kinds = (await w.app.built.version(w.app.id, piece.id, piece.on, { files: false })).manifest.adds;
  const soft = /<section class="ws-card om-soft">[\s\S]*?<\/section>/.exec(html)[0];
  assert.match(soft, new RegExp(`href="#business\\?piece=${piece.id}"`)); assert.match(text(soft), new RegExp(piece.name)); assert.doesNotMatch(soft, /Nothing yet/);
  for (const k of kinds) {
    const n = (await w.app.built.entries(w.app.id, [k.id])).length;
    if (!n) continue;
    assert.match(text(node(html, k.id)), new RegExp(`${k.plural} ${n}\\b`), k.id); assert.match(node(html, k.id), new RegExp(`href="#business\\?piece=${piece.id}"`));
    for (const to of Object.values(k.links ?? {})) if (node(html, to)) assert.match(html, new RegExp(`data-a="${k.id}" data-b="${to}"`), `${k.id} to ${to}`);
  }
  assert.ok(kinds.some((k) => node(html, k.id)), "at least one kind it keeps is a box");
});

test("somebody whose role opens no piece sees none of it, not even that it is there", async () => {
  const w = WITH, [piece] = await w.app.built.pieces(w.app.id), m = (await w.app.built.version(w.app.id, piece.id, piece.on, { files: false })).manifest;
  const shut = ["sales", "warehouse", "office"].filter((r) => !(m.open_to ?? []).includes(r));
  for (const r of shut) { const html = await (await w.seat(`/as/${r}`)).map(); assert.doesNotMatch(html, new RegExp(`piece=${piece.id}`), r); for (const k of m.adds) assert.equal(node(html, k.id), "", r); assert.doesNotMatch(html, /Nothing yet\. Say what's missing/, `${r} is not told nothing is built`); assert.equal(/Nothing here is open to you yet\. What the owner turns on for you shows here/.test(html), w.app.built.sharing === true, r); }
});

test("what is missing stands beside the map after setup, each with Build it, and first on Build with the box beside it", async () => {
  const w = PLAIN, me = await w.seat(), html = await me.map(), card = /<section class="ws-card op-card" data-missing>[\s\S]*?<\/section>/.exec(html)?.[0] ?? "";
  assert.ok((card.match(/data-gap-build=/g) ?? []).length > 0, "a gap with Build it"); assert.match(card, /data-gap-words/);
  const at = ["mm-w", "data-missing", "om-graph", "om-soft"].map((x) => html.indexOf(x)); assert.ok(at.every((x, i) => x > (at[i - 1] ?? -1)), `beside the map by name, over its kinds: ${at}`);
  const room = builtRoom(await me.view());
  assert.ok(room.indexOf("data-missing") > 0 && room.indexOf("data-missing") < room.indexOf("Start from a spreadsheet"), "the gaps first");
  assert.match(room, /data-gap-words/); assert.equal(room.match(/data-gap-words/g).length, 1, "one box");
  await me.ask({ gap: { do: "say", words: "I keep who has which key on a whiteboard" } });
  assert.match(text(await me.map()), /What's missing I keep who has which key on a whiteboard/);
});

test("a box says what it is: a few by name, its links in words, the gaps about it, and how many on its corner", async () => {
  const w = WITH, me = await w.seat(), html = await me.map(), view = await me.view(), kind = view.missing.gaps[0]?.about.kind, about = view.missing.gaps.filter((g) => g.about.kind === kind);
  assert.equal(about.length, 1); assert.ok(!view.missing.gaps.some((g) => g.about.kind === "customer"), "and none is about a customer");
  const shut = pick(html, "customer"); assert.match(shut, /hidden/); assert.match(shut, /href="#business\?thing=customer"/); assert.ok((shut.match(/thing=customer&amp;key=/g) ?? []).length >= 3, "a few by name");
  const box = pick(html, kind);
  for (const g of about) assert.ok(text(box).includes(text(g.title.replace(/&/g, "&amp;")).replace(/&amp;/g, "&")) || box.includes(`data-pick-gap="${g.id}"`), g.title);
  assert.match(node(html, kind), new RegExp(`class="om-node-g"[\\s\\S]*>${about.length}<`)); assert.match(node(html, kind), /aria-label="[^"]*gaps? about/); assert.doesNotMatch(node(html, "customer"), /om-node-g"/);
  assert.match(text(shut), /places orders [\d,]+/);
});

test("Build says what each piece found today, the count Today shows, instead of only that it opens", async () => {
  const w = WITH, me = await w.seat(), view = await me.view(), { reminders } = (await me.ask({ made: { do: "reminders" } })).data, [on_] = reminders.on;
  assert.ok(on_.needs > 0);
  const room = builtRoom({ ...view, reminders }), row = room.split("<tr ").find((r) => r.includes(on_.name)) ?? "";
  assert.match(row, new RegExp(`<b>${on_.needs}</b>`)); assert.match(row, /piece=/);
});

test("a piece taken out leaves the map", async () => {
  const w = WITH, me = await w.seat(), [piece] = await w.app.built.pieces(w.app.id);
  await me.ask({ made: { do: "out", piece: piece.id } });
  assert.doesNotMatch(await me.map(), new RegExp(`piece=${piece.id}"`));
});

test("one set of things has one list that is said to be the newest: a sheet's list that software keeps now says where, and so does a quote written here", async () => {
  const { app, seat } = await on({ piece: true }), me = await seat(), [piece] = await app.built.pieces(app.id), { setup } = await app.store.inputs(app.id);
  const spec = (name, plural, first) => checkKind({ name, plural, means: `One of the ${plural.toLowerCase()}.`, properties: { [first]: { type: "text", means: "Which one" }, state: { type: "text", means: "Where it stands" } } });
  const drops = spec("Drop off", "Drop offs", "ref"), quotes = spec("Quote", "Quotes", "ref"), others = spec("Key", "Keys", "ref");
  for (const k of [drops, quotes, others]) assert.equal(k.say, undefined, k.say);
  const rows = (of) => of.map((ref, i) => ({ ref, state: "waiting", day: "2026-06-01", by: "Marcus", line: i + 2 }));
  const kinds = Object.fromEntries([drops, quotes, others].map((k) => [k.kind.id, k.kind.spec])), keep = (entered) => app.store.putInput(app.id, "setup", { rows: { ...setup, kinds, entered: { ...setup.entered, ...entered } }, at: "2026-06-10T12:00:00Z" });
  await keep({ [drops.kind.id]: rows(["Drop 1", "Drop 2", "Drop 3"]), [quotes.kind.id]: rows(["Q1", "Q2"]), [others.kind.id]: rows(["Front door", "Drop 1", "Van"]) });
  const live = `href="#business\\?piece=${piece.id}"`, map = await me.map();
  assert.match(map, new RegExp(`<p class="ow-reach">Drop offs on this map is the older list\\. The newest is Drops, in <a ${live}>${piece.name}</a>\\.</p>`));
  assert.equal(map.match(/is the older list/g).length, 1, "one shared name is not the same set");
  for (const q of [`thing=${drops.kind.id}`, `thing=${drops.kind.id}&key=drop 1`]) {
    const html = await me.map(q);
    assert.match(html, new RegExp(`${piece.name} keeps these now, so a change made there shows there and not here\\. <a ${live}>Open ${piece.name}</a>`), q); assert.match(html, /Drop 1/);
  }
  assert.doesNotMatch(await me.map(`thing=${others.kind.id}`), /keeps these now/);
  // somebody who may not open the software is told nothing of it
  const { manifest } = await app.built.version(app.id, piece.id, piece.on, { files: false });
  for (const r of ["sales", "warehouse", "office"].filter((x) => !(manifest.open_to ?? []).includes(x))) assert.doesNotMatch(await (await seat(`/as/${r}`)).map(`thing=${drops.kind.id}`), new RegExp(piece.name), r);
  // a list the software holds only part of says how many it lacks; one it holds little of is another list
  await keep({ [drops.kind.id]: rows(["Drop 1", "Drop 2", "Drop 3", "Drop 4", "Drop 5"]) });
  assert.doesNotMatch(await me.map(`thing=${drops.kind.id}`), /keeps these now/);
  await keep({ [quotes.kind.id]: rows(["Q1", "Q2"]), quote: [{ quote: "Q-9", day: "2026-06-02", account: "Harlan", date: "2026-06-02", total_usd: 500, status: "open", by: "Marcus" }] });
  assert.match(text(await me.map(`thing=${quotes.kind.id}`)), /This is your own list\. 1 more is logged in Hubris\. See quotes logged here/);
  assert.match(text(await me.map("thing=quote")), /These were logged in Hubris\. Your own list is kept apart\. See quotes/);
});
