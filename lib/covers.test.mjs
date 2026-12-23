// Nothing made from typed words opens before the owner has seen it beside them, and every word of theirs that means something is either in the
// sentence that says what it shows or in what it doesn't cover (docs/build/BUILD.md, "Nothing opens before their press").
// The asks are in scripts/trial/whole_asks.json: ours, and two rounds of another agent's.
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { cantSaid } from "./built_page.js";
import { cantBe, checkOf, notCovered, showsOf } from "./covers.js";
import { BY_HAND } from "./own_tries.js";
import { heardAs } from "./took.js";
import { lastDay } from "./last_day.js";
import { openIt } from "./owner_gaps.js";
import { INTENTS } from "./own_intents.js";
import { mapShape } from "./ontology.js";
import { readOwn } from "./own.js";
import { misTold } from "../scripts/trial/said_bench.mjs";
import { appOf } from "../scripts/trial/serve.mjs";

const ASKS = JSON.parse(readFileSync(new URL("../scripts/trial/whole_asks.json", import.meta.url)));

/** The app of one company, spoken to as the browser does. */
async function talk(key) {
  const app = await appOf({ key }), at = "http://127.0.0.1", cookie = ((await app.fetch(new Request(`${at}/`))).headers.get("set-cookie") ?? "").split(";")[0];
  const read = async (path, body) => { const r = await app.fetch(new Request(`${at}${path}`, { method: body ? "POST" : "GET", headers: { cookie, "content-type": "application/json", origin: at, "sec-fetch-site": "same-origin" }, ...(body ? { body: JSON.stringify(body) } : {}) })); return { status: r.status, ...(await r.json()) }; };
  const setup = async () => (await app.store.inputs(app.id)).setup, first = await setup(), put = (more) => app.store.putInput(app.id, "setup", { rows: { ...first, ...more }, at: "2026-06-13T10:00:00.000Z" });
  return { post: (body) => read("/api/owner", body), get: async (href) => (await read(`/api/owner?business=${encodeURIComponent(href.replace(/^#business\??/, ""))}`)).html ?? "", setup, put, inputs: () => app.store.inputs(app.id) };
}
const plain = (html) => html.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&#39;|&#x27;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, " ").trim();
const inside = (html, open) => { const i = html.indexOf(open); return i < 0 ? "" : plain(html.slice(i + open.length, html.indexOf("</", i + open.length)).replace(/^[^>]*>/, "")); };
const all = (html, open) => html.split(open).slice(1).map((x) => plain(x.slice(0, x.indexOf("</")).replace(/^[^>]*>/, "")));

// This reading of a sentence is written apart from lib/covers.js on purpose, and shares nothing with it: the words with no meaning of their own, and
// the first letters of the rest. "with", "and", "but", every count, comparison, month and amount are not among them.
const EMPTY = new Set(`a an the these those this that it its they them their he she i im ive id ill me my mine we us our you your am is are was were be been do does did dont has have had having will would can could should
  to of in on at for from as by into who whom whose whos which what whats thats if so there here let lets show tell give list see know want need please any anybody anyone some all one ones thing things stuff really when where may
  every everyone everybody everything anything something same than then more over past last out up next past percent`.split(/\s+/));
const PASTS = { gone: "go", bought: "buy", sold: "sell", paid: "pay", spent: "spend", went: "go", came: "come", got: "get", gotten: "get", lost: "lose", left: "leave", rose: "rise", owing: "owe", owed: "owe" };
const letters = (s) => s.toLowerCase().replace(/[’']/g, "").match(/[a-z]+|[\d,.]*\d/g) ?? [];
const NUMBER = Object.fromEntries("one two three four five six seven eight nine ten".split(" ").map((w, i) => [w, String(i + 1)]));
const start = (w) => /^(?:not|none|never|no|nobody|\w+nt)$/.test(w) && w !== "went" ? "no" : NUMBER[w] ? NUMBER[w] : /^\d/.test(w) ? w.replace(/\D/g, "") : begin(w);
const begin = (w) => { const x = PASTS[w] ?? w; return x.length < 5 ? x.replace(/s$/, "") : x.replace(/(?:ings?|ed|es|s|e|y|ies)$/, "").slice(0, 5); };
/** "off us" is "from us". */
const unseen = (typed, ...places) => { const words = typed.replace(/\boff (?=us\b)/gi, "from "), there = new Set(places.flatMap((p) => letters(p)).map(start)); return letters(words).filter((w) => !EMPTY.has(w) && !there.has(start(w))); };

const opens = (href) => /[?&](?:build=(?!new|gap)|app=)/.test(href ?? "");
const tookOn = (html) => [...(html.includes('class="ck-took"') ? html.slice(html.indexOf('class="ck-took"')).split("</ul>")[0] : "").matchAll(/<li>I took (.*?) to mean <b>(.*?)<\/b>/g)].map((m) => ({ said: plain(m[1]), as: plain(m[2]) }));
/** What is wrong with the page that holds something up beside their words. */
function wrongOn(html, words) {
  const wrong = [], shows = inside(html, 'class="ck-shows"'), left = html.includes('class="ck-left"') ? all(html.slice(html.indexOf('class="ck-left"')), "<li").filter((x) => /^“/.test(x)) : [], counts = all(html, 'class="ck-n"').join(" ");
  const took = tookOn(html);
  if (!/data-check-screen/.test(html)) return { wrong: ["nothing is held up beside their words"], left };
  if (!html.includes("data-gap-open=") || !html.includes("data-gap-not=")) wrong.push("no two buttons");
  const none = unseen(words, shows, left.join(" "), counts, took.map((t) => t.said).join(" "));
  // what a phrase was taken to mean is always the list's own words, and never the thing it is not
  for (const t of misTold(took, shows)) wrong.push(`takes “${t.said}” for ${t.as}`);
  if (none.length) wrong.push(`says nothing of ${none.join(", ")} | ${shows} | ${left.join(" ")}`);
  // and the same of everything offered beside it
  for (const b of html.split('class="ow-save yr-near-b"').slice(1).map((x) => x.slice(0, x.indexOf("</button>")))) { const miss = /data-gap-mean="software"/.test(b) ? [] : unseen(words, plain(b)); if (miss.length) wrong.push(`offers ${plain(b)}, saying nothing of ${miss.join(", ")}`); }
  return { wrong, left, shows, took, key: html.match(/data-gap-open="([^"]+)"/)?.[1].replace(/&amp;/g, "&") };
}

for (const key of ["ashgrove", "corvale"]) test(`${key}: of every ask tried so far, none opens a list or a board before their press, and every word that means something is accounted for`, async () => {
  const { get, put, setup, inputs } = await talk(key), wrong = [], all1 = await inputs(), asOf = lastDay(all1.rows, all1.today);
  let held = 0;
  for (const { words } of ASKS.filter((a) => a.at === key)) {
    const gap = { id: "aaaa0001", words, at: "2026-06-13T10:00:00.000Z" }, g = heardAs(gap, { inputs: all1, asOf }), bad = (...xs) => wrong.push(...xs.map((x) => `${words}: ${x}`));
    if (!g.check) { if (g.state !== "heard" || g.software) bad(`${g.name ?? g.software?.name} with nothing held up`); continue; }
    held++;
    await put({ gaps: [gap] });
    const it = wrongOn(await get("build=gap:aaaa0001"), words);
    bad(...it.wrong);
    // reached another way, by its own address, it is held up the same
    const own = g.check.soft ? "build=new&app=new&gap=aaaa0001" : `build=${encodeURIComponent(g.check.name)}`;
    if (!g.check.on && !g.check.soft && !/data-check-screen/.test(await get(own))) bad("its own address opens it unpressed");
    // after their press it opens, and what it doesn't cover stays on it
    await put({ gaps: [gap], opened: openIt(await setup(), it.key, it.shows).opened });
    if (g.check.soft) continue;
    const html = await get(own), draft = plain(html);
    if (/data-check-screen/.test(html)) bad("their press opens nothing");
    for (const p of it.left) if (!draft.includes(p)) bad(`${p} is not on the draft`);
    if (/here it is, working/i.test(draft)) bad("the draft calls itself working");
  }
  assert.deepEqual(wrong, []);
  assert.ok(held > 15, `${held} held up`);
});

test("through the box itself: what an ask is answered with, where it lands, and what their press opens", async () => {
  const { post, get, setup, put } = await talk("ashgrove"), wrong = [];
  const some = ["customers who bought gloves last month but not this month", "customers that havent ordered in a month but were regulars", "which orders went out late", "everyone who bought respirators in the last 6 months, with how many boxes", "whos buying less welding wire then they used to", "who is behind on their bills", "people owe me money and nobody chases them", "customers in Texas that spent over $10,000 this year", "which suppliers deliver late", "no order in 30 days and they owe me money"];
  for (const words of some) {
    await put({});
    const d = await post({ gap: { do: "say", words } }), html = d.open ? await get(d.open) : "";
    if (opens(d.open) || /ready from it|here it is|nearest guess/i.test(d.said)) wrong.push(`${words}: ${d.open} ${d.said}`);
    if (!html) continue;
    const it = wrongOn(html, words), o = await post({ gap: { do: "open", key: it.key } }), draft = o.open ? plain(await get(o.open)) : "";
    wrong.push(...it.wrong.map((x) => `${words}: ${x}`));
    if (!opens(o.open) && !/build=new&app=new|app=new/.test(o.open ?? "")) wrong.push(`${words}: the press opened ${o.open} ${o.say ?? ""}`);
    for (const p of it.left) if (!draft.includes(p)) wrong.push(`${words}: ${p} is not on the draft`);
    // and the other button puts it away for good
    await put({}); await post({ gap: { do: "say", words } });
    const no = await post({ gap: { do: "not", key: it.key.replace(/:[^:]+/, `:${(await setup()).gaps[0].id}`) } });
    if (no.status !== 200 || (await get(`build=gap:${(await setup()).gaps[0].id}`)).includes(`<h3 class="ck-h">What I'd open`)) wrong.push(`${words}: still held up after That's not it`);
  }
  assert.deepEqual(wrong, []);
});

test("words that are only different are held up and told back; a second condition makes it wider; two it could be are both shown; a no says what is nearest", async () => {
  const { post, get, put } = await talk("ashgrove"), say = async (words) => { await put({}); const d = await post({ gap: { do: "say", words } }); return { ...d, up: d.open ? plain(await get(d.open)) : "" }; };
  const meant = await say("who is behind on their bills");
  assert.match(meant.up, /What I'd open: Who owes you past due Customers with invoices past their due day.*How I read your words I took “behind on their bills” to mean invoices past their due day Nothing you said is left out\./);
  const wide = await say("people owe me money and nobody chases them");
  assert.match(wide.up, /I took “people” to mean customers I took “owe me money” to mean invoices past their due day This leaves out: “and nobody chases them” So this shows more than you asked for: it isn't narrowed to that\./);
  const two = await say("whos slipping away on me");
  assert.equal(two.open, undefined); assert.match(two.said, /It could be either of two lists: pick the one you meant\./);
  assert.deepEqual(two.view.yours.gaps.list.at(-1).near.map((x) => x.name), ["Late on their usual", "Spending less"]); assert.ok(two.view.yours.gaps.list.at(-1).near.every((x) => x.shows));
  const no = await say("customers buying more on fridays than mondays");
  assert.equal(no.open, undefined); assert.match(no.said, /I can't make that from words here yet\.$/); assert.match(cantSaid(no.view.yours.gaps.list.at(-1)), /What I have doesn't show this part: “than mondays”\. The nearest I can show is Spending more, which isn't what you asked: customers spending more/);
  assert.doesNotMatch((await say("customers who pay on time every time")).view.yours.gaps.list.map((g) => g.stop ? cantSaid(g) : "").join(" "), /nearest/, "the opposite is not called near");
});

test("the suggested asks are ours, each tested: they open the list they were written for, with nothing held up", async () => {
  const { inputs } = await talk("ashgrove"), i = await inputs(), asOf = lastDay(i.rows, i.today);
  for (const words of BY_HAND) { const g = heardAs({ id: "x", words, at: "2026-06-13" }, { inputs: i, asOf }); assert.equal(g.check ?? null, null, words); assert.equal(g.left ?? null, null, words); }
  assert.ok(heardAs({ id: "x", words: `${BY_HAND[0]} only for Norden`, at: "2026-06-13" }, { inputs: i, asOf }).check, "a word added to one of ours makes it theirs");
});

const QUIET = "Customers with no order in over 30 days. Beside each: their last order. On Today every morning.", NONE = "Customers that bought Welding wire more than once, with none of it in over 60 days.";
test("what the sentence doesn't say is said, in their words: a figure, its side, a stretch, a second half, a word nobody foresaw", () => {
  for (const [words, left] of [["customers with no order in 30 days", []], ["customers with no order in 45 days", ["in 45 days"]], ["customers with no order in under 30 days", ["under 30 days"]], ["no order in 30 days and they owe me money", ["and they owe me money"]],
    ["customers with no order in 30 days but were regulars", ["but were regulars"]], ["customers with no order in 30 days in Ohio", ["in Ohio"]], ["customers with no order in 30 days with a flurble", ["with a flurble"]]]) assert.deepEqual(notCovered(words, QUIET).left, left, words);
  // a stretch said another way is the same one, and said so
  assert.deepEqual(notCovered("customers with no order in a month", QUIET).counts, [{ said: "a month", as: "more than 30 days" }]);
  // a way of saying it that stands for another is told back in the sentence's own words, and what nothing stands for is left out
  assert.deepEqual([notCovered("customers gone quiet", QUIET).left, notCovered("customers gone quiet", QUIET).took], [[], [{ said: "gone quiet", as: "no order in over 30 days" }]]);
  assert.deepEqual(notCovered("regulars gone quiet", QUIET).left, ["regulars"], "a regular is not any customer");
});

test("a list that runs against the ask, or lacks what it counts, is never offered: less is not none, still is not stopped", () => {
  for (const [words, shows] of [["whos buying less welding wire then they used to", NONE], ["who is still ordering", "Customers whose last 4 weeks are down by more than 30% on their usual."], ["who buys welding wire with how many boxes", "Customers that bought Welding wire in the last 180 days."],
    ["customers with more than 3 open invoices", "Customers with invoices past their due day, the most owed first."], ["invoices due next week", "Customers with invoices past their due day, the most owed first."]]) assert.ok(cantBe(words, shows), words);
  for (const [words, shows] of [["customers with no order in 30 days", QUIET], ["who stopped buying welding wire", NONE], ["customers who haven't bought welding wire in 2 months", NONE]]) assert.equal(cantBe(words, shows), null, words);
});

test("a list asked for in its own sentence is that list: nothing is missing from it, against it or only a guess", async () => {
  const { inputs } = await talk("ashgrove"), i = await inputs(), map = mapShape(i.setup), wrong = [];
  let n = 0;
  for (const x of INTENTS) {
    const { own } = readOwn({ ...x.list, asked: x.asked }, { rows: i.rows, map });
    if (!own) continue;
    const words = showsOf(own, { map, inputs: i }).split(" Beside each:")[0].replace(/ On Today .*$/, "").replace(/\.$/, ""), c = checkOf(words, { own, map, inputs: i });
    n++; if (c.stop || c.far || c.left.length || c.took.length) wrong.push(`${words}: ${JSON.stringify([c.stop, c.far, c.left, c.took])}`);
  }
  assert.deepEqual(wrong, []); assert.ok(n > 12, `${n}`);
  // the plainest way there is of asking for one
  const { post, put } = await talk("ashgrove");
  for (const words of ["customers with no order in 45 days", "no order in 45 days in Ohio"]) { await put({}); const g = (await post({ gap: { do: "say", words } })).view.yours.gaps.list.at(-1); assert.equal(g.check?.name, "No order in 45 days", words); }
  // a size is written as it is in the item's name
  assert.deepEqual(notCovered("who stopped buying the 4-1/2 flap discs", "Customers that bought Flap discs, 4-1/2, 60 grit more than once, with none of it in over 30 days.").left, []);
});

test("asked whether each is up or down, a list that says how far up or down each is can answer; one side of it alone is still not what that list is", () => {
  const shows = "20 biggest customers of the last 90 days, each beside the 90 days before. Beside each: spent, before that and how far up or down that is. On Today every Monday.";
  const said = (...xs) => cantBe(...xs)?.phrase;
  assert.equal(cantBe("Who are my twenty biggest accounts, and is each one up or down?", shows), null);
  assert.match(said("my biggest customers that are down", shows), /down/);
  assert.match(said("which of my biggest customers went up", shows), /up/);
  assert.match(said("my biggest customers, up or down", shows.replace("how far up or down that is", "orders")), /up or down/);
});
