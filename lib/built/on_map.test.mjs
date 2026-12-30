// Your business tells what is built on it (docs/build/ONTOLOGY.md): over the real route and the real connector, with a made-up company. What is on is
// under the map with where it opens, what it keeps is on the map with its count and its links, and what is missing never leaves.
import test from "node:test";
import assert from "node:assert/strict";
import { appOf, listen } from "../../scripts/trial/serve.mjs";
import { builtRoom } from "../owner_page.js";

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
  for (const r of shut) { const html = await (await w.seat(`/as/${r}`)).map(); assert.doesNotMatch(html, new RegExp(`piece=${piece.id}`), r); for (const k of m.adds) assert.equal(node(html, k.id), "", r); assert.doesNotMatch(html, /Nothing yet\. Say what's missing/, `${r} is not told nothing is built`); assert.match(html, /Nothing here is open to you yet/, r); }
});

test("what is missing stands under the map after setup, each with Build it, and first on Build with the box beside it", async () => {
  const w = PLAIN, me = await w.seat(), html = await me.map(), card = /<section class="ws-card op-card" data-missing>[\s\S]*?<\/section>/.exec(html)?.[0] ?? "";
  assert.ok((card.match(/data-gap-build=/g) ?? []).length > 0, "a gap with Build it"); assert.match(card, /data-gap-words/);
  assert.ok(html.indexOf("om-graph") < html.indexOf("data-missing") && html.indexOf("data-missing") < html.indexOf("om-soft"), "straight under the map");
  const room = builtRoom(await me.view());
  assert.ok(room.indexOf("data-missing") > 0 && room.indexOf("data-missing") < room.indexOf("Start from a spreadsheet"), "the gaps first");
  assert.match(room, /data-gap-words/); assert.equal(room.match(/data-gap-words/g).length, 1, "one box");
  await me.ask({ gap: { do: "say", words: "I keep who has which key on a whiteboard" } });
  assert.match(text(await me.map()), /What's missing I keep who has which key on a whiteboard/);
});

test("a box says what it is: a few by name, its links in words, the gaps about it, and how many on its corner", async () => {
  const w = WITH, me = await w.seat(), html = await me.map(), view = await me.view(), about = view.missing.gaps.filter((g) => g.about?.kind === "customer");
  assert.ok(about.length > 0);
  const box = pick(html, "customer"); assert.match(box, /hidden/); assert.match(box, /href="#business\?thing=customer"/); assert.ok((box.match(/thing=customer&amp;key=/g) ?? []).length >= 3, "a few by name");
  for (const g of about) assert.ok(text(box).includes(text(g.title.replace(/&/g, "&amp;")).replace(/&amp;/g, "&")) || box.includes(`data-pick-gap="${g.id}"`), g.title);
  assert.match(node(html, "customer"), new RegExp(`class="om-node-g"[\\s\\S]*>${about.length}<`)); assert.match(node(html, "customer"), /aria-label="[^"]*gaps? about/);
  assert.match(text(box), /places orders [\d,]+/);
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
