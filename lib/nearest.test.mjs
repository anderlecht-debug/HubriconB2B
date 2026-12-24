// "The nearest I have ready" (docs/build/BUILD.md). Nothing made from typed words opens before the owner presses it, and no sentence of ours is
// about their words: this walks the page every ask gets and allows only what they typed, a list's own sentence and the page's fixed words.
// The asks are in scripts/trial/whole_asks.json (ours and three rounds of another agent's) and the three sets of scripts/trial/said_bench.mjs.
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { KEPT, WHOLE, foundToday, nearTitle, ruleSaid } from "./built_page.js";
import { CUSTOMER_KINDS } from "./groups_book.js";
import { nearestTo, pickOf } from "./nearest.js";
import { sameList } from "./own.js";
import { BY_HAND } from "./own_tries.js";
import { proposeForGaps } from "./own_propose.js";
import { fitsWords, showsOf } from "./shows.js";
import { lastDay } from "./last_day.js";
import { nearestScreen } from "./build_screen.js";
import { seatOf } from "./access.js";
import { mapShape, ontologyOf } from "./ontology.js";
import { inputsAt, setsOf } from "../scripts/trial/said_bench.mjs";
import { appOf } from "../scripts/trial/serve.mjs";

const WHOLE_ASKS = JSON.parse(readFileSync(new URL("../scripts/trial/whole_asks.json", import.meta.url)));
const ASKS = [...WHOLE_ASKS.map((a) => ({ words: a.words, at: a.at[0] })), ...Object.values(setsOf()).flat().map((s) => ({ words: s.words, at: s.at }))];

/** The app of one company, spoken to as the browser does. */
async function talk(key) {
  const app = await appOf({ key }), at = "http://127.0.0.1", cookie = ((await app.fetch(new Request(`${at}/`))).headers.get("set-cookie") ?? "").split(";")[0];
  const read = async (path, body) => { const r = await app.fetch(new Request(`${at}${path}`, { method: body ? "POST" : "GET", headers: { cookie, "content-type": "application/json", origin: at, "sec-fetch-site": "same-origin" }, ...(body ? { body: JSON.stringify(body) } : {}) })); return { status: r.status, ...(await r.json()) }; };
  const first = (await app.store.inputs(app.id)).setup, put = (more) => app.store.putInput(app.id, "setup", { rows: { ...first, ...more }, at: "2026-06-13T10:00:00.000Z" });
  return { post: (body) => read("/api/owner", body), get: async (href) => (await read(`/api/owner?business=${encodeURIComponent(href.replace(/^#business\??/, ""))}`)).html ?? "", put, inputs: () => app.store.inputs(app.id) };
}
const plain = (html) => html.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&#39;|&#x27;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\s+/g, " ").trim();
const made = new Map(), nearOf = (at, words) => made.get(at + words) ?? made.set(at + words, nearestTo({ id: "g", words }, inputsAt(at))).get(at + words);
/** Nothing on the page but their words, each list's own sentence and FIXED. */
function walk(html, words, items) {
  // the search box's own answer to a plain question is told by lib/ask.js, and never by how the sentence was read
  const card = /<(section|article|div) class="[^"]*\bak\b[^"]*"[\s\S]*?(?=<section class="(?:hb-app|nr-none))/.exec(html)?.[0] ?? "";
  assert.doesNotMatch(card, /How I read it/, words);
  let left = plain(html.replace(card, " ").replace(/<style[\s\S]*?<\/style>/g, " "));
  const take = (s) => { if (s) left = left.split(s.replace(/\s+/g, " ").trim()).join(" "); };
  for (const x of items) take(`${x.name} ${ruleSaid(x.shows)} ${foundToday(x)}`);
  take(words);
  for (const s of FIXED.sort((a, b) => b.length - a.length)) take(s);
  assert.equal(left.replace(/\s+/g, " ").trim(), "", words);
}
const FIXED = ["Hubris builds your software", "Nothing opens until you press it.", "Say it another way", "Look again", "Open this one", "None of these is it", "This isn't it", "Have your own AI build it", WHOLE, KEPT, nearTitle([1]), nearTitle([])];

test("on every ask we have, nothing opens by itself, and the page says only their words, each list's own sentence and its fixed words", async () => {
  const seat = seatOf({ role: "owner" });
  for (const [at, key] of [["a", "ashgrove"], ["c", "corvale"]]) {
    const { post, get, put, inputs } = await talk(key), all = ASKS.filter((a) => a.at === at), bench = inputsAt(at);
    assert.ok(all.length > 100, `${all.length}`);
    // every one of them as the screen is made, and one in forty through the app as the browser asks
    for (const { words } of all) walk(nearestScreen({ id: "g", words }, bench.inputs, { ont: ontologyOf(bench.inputs), seat, day: bench.asOf }), words, nearOf(at, words));
    for (const { words } of all.filter((_, n) => n % 40 === 0)) {
      await put({});
      const said = await post({ gap: { do: "say", words } }), kept = (await inputs()).setup, gap = kept.gaps?.at(-1);
      assert.equal(said.status, 200, words);
      assert.ok(gap && !gap.picked && !gap.software, `${words}: nothing is picked for them`);
      assert.equal((kept.own ?? []).length, 0, `${words}: nothing is on`);
      const html = await get(`#business?build=gap:${gap.id}`), i = await inputs(), items = nearestTo(gap, { inputs: i, asOf: lastDay(i.rows) });
      assert.match(html, /data-near-screen/, words);
      assert.doesNotMatch(html, /data-bs-table/, `${words}: no list is open`);
      walk(html, words, items);
    }
  }
});

test("a list's sentence is made from its rule: the same list says the same whatever was typed", () => {
  for (const at of ["a", "c"]) {
    const { inputs, asOf } = inputsAt(at), map = mapShape(inputs.setup), by = [];
    for (const { words } of ASKS.filter((a) => a.at === at)) for (const x of nearOf(at, words)) if (x.kind === "list") {
      const { asked: _a, ...own } = x.own;
      assert.equal(showsOf(own, { map, inputs }), x.shows, words);
      const was = by.find((y) => sameList(y.own, x.own)); if (was) assert.equal(ruleSaid(was.shows), ruleSaid(x.shows), words); else by.push(x);
      assert.doesNotMatch(x.shows, /\bnot empty\b|\bis empty\b|\bis not\b|\bwhere [a-z ]+ is\b|_|\baccounts?\b|undefined|\bnull\b/, x.shows);
    }
    assert.ok(by.length > 40, `${by.length}`);
  }
});

test("every description is 25 words at most, an item's or a customer's name from their files counted as one, and is plain English", () => {
  for (const key of ["a", "c"]) {
    const { inputs } = inputsAt(key), names = [...new Set([...inputs.rows.flatMap((r) => [r.what, r.who]), ...(inputs.bills ?? []).map((b) => b.what)])].filter(Boolean).sort((a, b) => b.length - a.length);
    for (const words of new Set(ASKS.filter((a) => a.at === key).map((a) => a.words))) for (const x of nearOf(key, words)) {
      const says = ruleSaid(x.shows), short = names.reduce((s, n) => s.replaceAll(n, "it"), says).replace(/ and \d[\w ]*(?:drum|pail)/, "");
      assert.ok(short.split(/\s+/).length <= 25, `${x.name}: ${says}`);
      assert.doesNotMatch(says, /Beside each|On each:|It points out|one by one|with none of it|where (?:over|under) \d+%|on an invoice|on any invoice|the one it is on|\ba trucks\b|is not empty/, x.name);
      // what is in it to begin with is said as it is: nothing, or what they have already
      if (x.kind === "software") assert.equal(/It starts empty\.$/.test(says), !x.spec.fill && x.spec.kinds[0].new !== false, says);
    }
  }
});

test("pressing one opens that one, still off, and its page says nothing of their words but the words", async () => {
  const { post, get, put, inputs } = await talk("ashgrove");
  for (const words of ["who has not bought hose fittings in 90 days", "customers buying less than they used to", "I need to schedule my trucks and drivers every day"]) {
    await put({});
    await post({ gap: { do: "say", words } });
    const gap = (await inputs()).setup.gaps.at(-1), items = nearestTo(gap, { inputs: await inputs(), asOf: "2026-06-05" });
    for (const x of items) {
      const r = await post({ gap: { do: "open", id: gap.id, key: x.key } }); assert.equal(r.status, 200, `${words}: ${x.name}`);
      const html = plain(await get(r.open));
      assert.ok(html.includes(x.name) && html.includes("See the others I have ready"), `${words}: ${x.name}`);
      assert.doesNotMatch(html, /you asked|you meant|left out|leaves out|I took|Heard\.|shows more|didn't follow/i);
      assert.equal(((await inputs()).setup.own ?? []).length, 0, "it is tried, and not on");
    }
  }
  // what the short sentence lets go is under "How it's built", to the letter
  await post({ gap: { do: "say", words: "who has never bought hose fittings but should" } });
  const gap = (await inputs()).setup.gaps.at(-1), fit = nearestTo(gap, { inputs: await inputs(), asOf: "2026-06-05" }).find((x) => /^Not buying/.test(x.name));
  assert.match(fit.shows, /^Customers who have never bought Hose fittings, .+, though they buy some of the same things as the ones who do, the closest first\./);
  assert.match(plain(await get((await post({ gap: { do: "open", id: gap.id, key: fit.key } })).open)), /What it goes by\. Customers who have never bought Hose fittings, .+ where over 33% of what they buy again and again/);
  assert.equal((await post({ gap: { do: "open", id: (await inputs()).setup.gaps.at(-1).id, key: "l:made-up" } })).status, 409, "only what is shown can be pressed");
});

test("the asks we wrote ourselves open straight away, on the list that is nearest to them too", () => {
  for (const at of ["a", "c"]) {
    const { inputs, asOf } = inputsAt(at);
    for (const words of BY_HAND.map((x) => x.words ?? x)) {
      const got = proposeForGaps([{ id: "g", words, at: asOf }], { inputs, asOf })[0], near = nearestTo({ id: "g", words }, { inputs, asOf });
      if (got?.own) assert.ok(sameList(near[0]?.own ?? {}, got.own), `${words}: ${near[0]?.name}`);
    }
  }
});

test("said with a no, a list with none in its rule goes last, and the plain opposite or our own shelf is not shown", () => {
  const LATE = "Customers with invoices past their due day, the most owed first.", QUIET = "Customers with no order in over 30 days.", STOPPED = "Customers who bought Reducer more than once, but haven't in over 60 days.", BIG = "20 biggest customers of the last 90 days.", BUYS = "Customers who bought Reducer in the last 30 days.";
  for (const words of ["customers with nothing overdue", "customers not past due", "who never pays late", "who has no open invoices", "customers who pay on time", "who pays early"]) assert.equal(fitsWords(words, LATE), -1, words);
  for (const words of ["who still orders every week", "customers whose orders are not dropping"]) assert.equal(fitsWords(words, QUIET), -1, words);
  assert.equal(fitsWords("who hasn't bought reducer in 60 days", BUYS), -1);
  assert.equal(fitsWords("customers who are not on my price list", BIG), 0);
  assert.equal(fitsWords("which customers have gone quiet", "Items about to run out at the pace they go."), -1);
  for (const [words, shows] of [["who hasn't ordered in 30 days", QUIET], ["who hasnt paid me", LATE], ["who owes me money", LATE], ["who never pays on time", LATE], ["who doesn't buy reducer anymore", STOPPED]]) assert.equal(fitsWords(words, shows), 1, words);
  // through the whole of it
  const { inputs, asOf } = inputsAt("a");
  for (const words of ["customers with nothing overdue", "who has no open invoices"]) for (const x of nearestTo({ id: "g", words }, { inputs, asOf })) assert.doesNotMatch(x.shows, /past their due|past due/, words);
});

test("whatever they call the people who buy from them, there is always something to press", () => {
  const { inputs, asOf } = inputsAt("a"), none = [];
  const called = [...new Set(Object.values(CUSTOMER_KINDS).flat().filter((w) => !w.startsWith("!")))].map((w) => (/(?:s|ing|ed|c|al|on)$/.test(w) ? `${w} shops` : `${w}s`));
  const says = ["which WHO are slipping", "WHO that haven't ordered in 45 days", "WHO buying less than they used to", "WHO who owe me money", "my biggest WHO"], main = ["shops", "contractors", "fabricators", "plumbers", "accounts", "clients"];
  // each word we know in one of the five, and the plainest of them in all five
  for (const [who, say] of [...main.flatMap((w) => says.map((x) => [w, x])), ...called.map((w, n) => [w, says[n % says.length]])]) {
    const words = say.replace("WHO", who); if (!nearestTo({ id: "g", words }, { inputs, asOf }).length) none.push(words);
  }
  assert.deepEqual(none, []);
});

test("one name that several items go by is all of them, and the list says which", async () => {
  const inputs = await (await talk("corvale")).inputs(), asOf = lastDay(inputs.rows), [x] = nearestTo({ id: "g", words: "alkyd enamel customers who went quiet" }, { inputs, asOf });
  assert.match(x.shows, /(?=.*5 gal pail)(?=.*55 gal drum)/);
  assert.match(x.own.inputs?.item ?? x.own.item.code, / \+ /);
  const codes = String(x.own.inputs?.item ?? x.own.item.code).split(" + "), last = new Map(), days = new Map();
  for (const r of inputs.rows) if (codes.includes(r.code) && r.when <= asOf) { last.set(r.who, [last.get(r.who) ?? "", r.when].sort().at(-1)); days.set(r.who, (days.get(r.who) ?? new Set()).add(r.when)); }
  const want = [...last].filter(([who, d]) => days.get(who).size > 1 && (Date.parse(asOf) - Date.parse(d)) / 864e5 > x.own.inputs.days).map(([who]) => who);
  // buys it by the drum only, and has been quiet since December
  assert.ok(want.includes("Halcyon Trailer Works")); assert.equal(x.total, want.length);
});

test("a plain question gets the search box's own answer, over what is ready", async () => {
  const { post, get, inputs } = await talk("ashgrove");
  await post({ gap: { do: "say", words: "how much flap discs did we sell this quarter" } });
  const html = plain(await get(`#business?build=gap:${(await inputs()).setup.gaps.at(-1).id}`));
  assert.match(html, /You sold [\d,]+ units, \$[\d,]+ of Flap discs/); assert.match(html, /What it counts:/); assert.doesNotMatch(html, /How I read it/);
});

test("a press is worked out again from their words, and a key that was never shown opens nothing", () => {
  const { inputs, asOf } = inputsAt("a"), gap = { id: "g", words: "who owes me money" }, how = { inputs, asOf }, [first] = nearestTo(gap, how);
  assert.equal(pickOf(gap, first.key, how).it.name, first.name);
  assert.ok(pickOf(gap, first.key, how).gap.picked);
  assert.equal(pickOf(gap, "l:nothing", how), null);
});
