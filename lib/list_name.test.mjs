// A list's name never says one thing and its rule another (docs/build/BUILD.md, "A name follows its rule").
import test from "node:test";
import assert from "node:assert/strict";
import { appOf } from "../scripts/trial/serve.mjs";
import { versionOf } from "./argo.js";
import { knobsOf, turned } from "./knobs.js";
import { isOurs, movedTo, nameAfter } from "./list_name.js";
import { proposeForGaps } from "./own_propose.js";
import { readOwn, toolOf } from "./own.js";

const app = await appOf({ key: "ashgrove", lists: true, slips: true }), inputs = await app.store.inputs(app.id), asOf = "2026-06-05";
const made = (words) => proposeForGaps({ inputs, asOf, gaps: [{ id: "g", words, at: asOf }] })[0]?.own;
const own = (o) => { const r = readOwn({ asked: "x", every: 1, ...o }, { rows: inputs.rows }); assert.equal(r.say, undefined, r.say); return r.own; };
const moved = (o, tries) => { const t = turned(o, tries, { inputs }); assert.equal(t.say, undefined, t.say); return t.own; };

test("every number in a name we give is moved with the rule, whatever the list", () => {
  const asks = ["who are my top 20 customers", "who hasn't ordered in 60 days", "who bought in the last 30 days", "which items are under 20% margin", "which suppliers went up more than 5%", "who is over 30 days past due", "who takes more than 45 days to pay",
    "who is more than 14 days past their usual", "who is spending 30% less", "who is spending 20% more", "who opened in the last 90 days", "who hasn't bought safety glasses in 90 days"];
  let seen = 0;
  for (const words of asks) {
    const o = made(words);
    if (!o || !/\d/.test(o.name)) continue;
    seen += 1;
    assert.ok(isOurs(o.name), o.name);
    const n = Number(/\d+/.exec(o.name)[0]), k = knobsOf(o, { inputs }).find((x) => Number(x.value) === n || Number(x.value) - 1 === n);
    assert.ok(k, `${o.name}: ${JSON.stringify(knobsOf(o, { inputs }).map((x) => [x.id, x.value]))}`);
    const to = k.kind === "slide" ? k.value + 7 : Number(k.options.find((x) => x.v !== k.value).v), next = nameAfter(o.name, o, moved(o, { [k.id]: to }), inputs), shown = Number(k.value) === n ? to : to - 1;
    assert.equal(next, o.name.replace(String(n), String(shown)), words);
  }
  assert.ok(seen >= 9, `${seen} of ${asks.length} names with a number`);
});

test("a name follows what it says and nothing else", () => {
  const top = own({ name: "Top 30 customers, 30 days", recipe: "biggest", inputs: { top: 30, days: 30 } });
  assert.equal(nameAfter(top.name, top, moved(top, { top: 10 }), inputs), "Top 10 customers, 30 days");
  assert.equal(nameAfter(top.name, top, moved(top, { days: "90" }), inputs), "Top 30 customers, 90 days");
  assert.equal(nameAfter("My twenty best", { ...top, inputs: { top: 20, days: 90 } }, { ...top, inputs: { top: 12, days: 90 } }, inputs), "My 12 best");
  const late = own({ name: "Past due", recipe: "late_invoices", inputs: {} });
  assert.equal(nameAfter("Past due", late, moved(late, { late_by: 10 }), inputs), "Past due", "still true, so it stays");
  assert.equal(nameAfter("Past due over $500", { ...late, only: [{ property: "total_usd", op: ">", value: 500 }] }, late, inputs), "Past due");
  // one kept while the column was what the invoice came to goes by what is left to pay now, credits off, its order too, and still moves
  const old = { ...late, only: [{ property: "total_usd", op: ">", value: 500 }], order: { by: "total_usd", dir: "desc" } }, t = toolOf(old, inputs);
  assert.deepEqual(t.blocks.find((b) => b.block === "table").sort, [{ by: "past_due_usd", dir: "desc" }]);
  assert.ok(t.where.some((w) => w.property === "past_due_usd" && w.value === 500));
  const up = moved(old, { over: 1000 });
  assert.deepEqual(up.only, [{ property: "past_due_usd", op: ">", value: 1000 }]);
  assert.equal(nameAfter("Past due over $500", old, up, inputs), "Past due over $1,000");
  const month = own({ name: "Sales by customer, month by month", recipe: "month_by_month", inputs: {} });
  assert.equal(nameAfter(month.name, month, moved(month, { by: "item" }), inputs), "Sales by item, month by month");
  const mats = own({ name: "Materials about to run short", recipe: "running_low", inputs: { materials: true } });
  assert.equal(nameAfter(mats.name, mats, moved(mats, { materials: false }), inputs), "About to run out");
  const opened = own({ name: "Opened this year", recipe: "opened", inputs: {} });
  assert.equal(nameAfter(opened.name, opened, moved(opened, { days: "90" }), inputs), "Opened in the last 90 days");
  for (const mine of ["Call these people", "Marcus's 20", "Friday calls"]) assert.equal(isOurs(mine), false, mine);
});

test("changed in Hubris, a name of ours follows; one of theirs is said and offered, and all that hangs on the name comes along", async () => {
  const live = await appOf({ key: "ashgrove", lists: true, slips: true }), cookie = ((await live.fetch(new Request("http://127.0.0.1/"))).headers.get("set-cookie") ?? "").split(";")[0];
  const get = async (q) => (await (await live.fetch(new Request(`http://127.0.0.1/api/owner?business=${encodeURIComponent(q)}`, { headers: { cookie } }))).json()).html;
  const post = async (body) => { const r = await live.fetch(new Request("http://127.0.0.1/api/owner", { method: "POST", headers: { cookie, "content-type": "application/json", origin: "http://127.0.0.1", "sec-fetch-site": "same-origin" }, body: JSON.stringify(body) })); const data = await r.json(); assert.equal(r.status, 200, JSON.stringify(data).slice(0, 300)); return data; };
  const start = await live.store.inputs(live.id), at = new Date().toISOString(), lists = [own({ name: "Top 20 customers", recipe: "biggest", inputs: { top: 20 } }), own({ name: "My 20 calls", recipe: "biggest", inputs: { top: 20, days: 30 } })].map((o, i) => ({ ...o, made_at: `2026-06-0${i + 1}T00:00:00Z` }));
  await live.store.putInput(live.id, "own", { name: "Your own", rows: lists, at });
  await live.store.putInput(live.id, "setup", { rows: { ...start.setup, report: { lists: ["Top 20 customers", "My 20 calls"], day: 1, at } }, at });
  const d = await post({ build: { do: "on", at: "Top 20 customers", as: JSON.stringify({ top: 10 }) } });
  assert.match(d.said, /It's called Top 10 customers now/); assert.match(d.open, /Top\+10\+customers/);
  let now = await live.store.inputs(live.id);
  assert.deepEqual(now.own.map((o) => o.name), ["Top 10 customers", "My 20 calls"]);
  assert.deepEqual(now.setup.report.lists, ["Top 10 customers", "My 20 calls"]);
  // the button carries the version its screen showed, or the press is refused (lib/argo.js isOnScreen)
  const back = await post({ own: { do: "put_back", name: "Top 10 customers", ver: versionOf(now.own[0]) } });
  assert.match(back.said, /Put back: Top 20 customers/);
  now = await live.store.inputs(live.id);
  assert.equal(now.own[0].name, "Top 20 customers"); assert.equal(now.own[0].inputs.top, 20);
  const mine = await post({ build: { do: "on", at: "My 20 calls", as: JSON.stringify({ top: 12 }) } });
  assert.match(mine.said, /My 20 calls is changed.*Its name still says what it was/);
  assert.match(await get("build=My+20+calls"), /data-bs-clash[\s\S]*Call it “My 12 calls”/);
  assert.equal((await post({ build: { do: "rename", at: "My 20 calls" } })).said, "It's called My 12 calls now.");
  now = await live.store.inputs(live.id);
  assert.deepEqual(now.setup.report.lists, ["Top 20 customers", "My 12 calls"]);
  assert.doesNotMatch(await get("build=My+12+calls"), /data-bs-clash/);
});

test("what is kept by a list's name goes with it", () => {
  const s = { report: { lists: ["A", "B"] }, row_work: [{ list: "a", id: 1 }, { list: "B" }], changes_asked: [{ list: "A" }], rules: [{ list: { name: "A" } }, {}] };
  assert.deepEqual(movedTo(s, "A", "C"), { report: { lists: ["C", "B"] }, row_work: [{ list: "C", id: 1 }, { list: "B" }], changes_asked: [{ list: "C" }], rules: [{ list: { name: "C" } }, {}] });
  assert.equal(movedTo(s, "Z", "C"), s);
});
