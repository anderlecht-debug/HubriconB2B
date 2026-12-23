// One ask becomes one working piece of software (lib/compose.js, lib/software.js, lib/software_door.js): turned on whole or not at all, worked in,
// changed, undone, and never losing what was put in. Every company and name here is invented.
import test from "node:test";
import assert from "node:assert/strict";
import { mayAsk, seatOf, veil } from "./access.js";
import { compose, MOST_ASKS } from "./compose.js";
import { ontologyOf } from "./ontology.js";
import { needsToday, softwareAnswer, softwareList, stepsFrom, tryDraft, workRows } from "./software.js";
import { softwareDoor } from "./software_door.js";
import { softwarePage } from "./software_page.js";

const DAY = "2026-12-22", AT = `${DAY}T15:00:00Z`, OWNER = seatOf({ role: "owner" }), FLOOR = seatOf({ role: "warehouse" });
const ASK = "I want to see which job runs on which press and when", MONEY = "for every job I want the price, the hours and the bills and whether we made money on it";
const rows = ["Alder Pumps", "Birch Valves", "Cedar Tool"].flatMap((who, i) => [1, 2].map((j) => ({ line: i * 2 + j + 1, who, when: `2026-12-${10 + i * 2 + j}`, invoice: String(100 + i * 2 + j), what: `Bracket ${j}`, code: `B${j}`, qty: 10 * j, unitCents: 1200, cents: 12000 * j })));
const company = (setup = {}) => ({ rows, bills: [], files: { invoices: "MADE-UP.csv" }, setup, own: [], today: DAY });
/** A business that remembers: press after press, as the door keeps them. */
function shop(setup) {
  const s = { inputs: company(setup) };
  s.go = (asked, seat = OWNER, people = []) => { const r = softwareAnswer(s.inputs, asked, { at: AT, day: DAY, seat, me: { name: seat.role }, people }); if (r.setup) s.inputs = { ...s.inputs, setup: r.setup }; return r; };
  s.on = (words, answers = {}) => (s.id = s.go({ do: "on", words, answers: { start: "none", ...answers } }).id);
  s.rows = (seat = OWNER) => { const spec = s.inputs.setup.apps[0].spec; return workRows(spec, veil(ontologyOf(s.inputs), seat), { today: DAY }); };
  return s;
}
const FIVE = [["1042", "Alder Pumps", "Press 1", "2026-12-23", "14", "2026-12-24"], ["1043", "Birch Valves", "Press 1", "2026-12-23", "6", "2026-12-24"], ["1044", "Zed Marine", "Press 2", "2026-12-23", "4", "2026-12-28"], ["1045", "Cedar Tool", "", "", "3", "2026-12-30"], ["1046", "Cedar Tool", "", "", "2", "2027-01-08"]]
  .map(([shop_job, customer, press, run_day, hours, due]) => ({ shop_job, customer, press, run_day, hours, due }));
const filled = () => { const s = shop(); s.on(ASK, { places: "Press 1, Press 2" }); s.go({ do: "rows", id: s.id, lines: FIVE }); return s; };

test("the worked example: one sentence is one spec, with its kinds, screens and at most two questions", () => {
  const spec = compose(ASK, { inputs: company(), map: ontologyOf(company()), today: DAY });
  assert.equal(spec.name, "Jobs by press");
  assert.deepEqual(spec.kinds.map((k) => [k.id, k.is, k.new]), [["shop_job", "main", true], ["press", "place", true]]);
  assert.equal(spec.has.lane, "press"); assert.equal(spec.has.hours, "hours"); assert.equal(spec.has.due, "due");
  assert.deepEqual(spec.screens.map((s) => s.draws), ["lanes", "board", "calendar", "rows", "places"]);
  assert.ok(spec.asks.length <= MOST_ASKS && spec.asks.every((a) => a.picked), "each question has an answer already in it");
  assert.match(spec.cannot[0].does, /You place each job/);
});

test("turning it on makes all of it or none of it, and it counts as one", () => {
  const s = shop(); s.on(ASK, { places: "Press 1, Press 2" });
  assert.equal(s.inputs.setup.apps.length, 1);
  assert.deepEqual(Object.keys(s.inputs.setup.kinds).sort(), ["press", "shop_job"]);
  assert.equal(softwareList(s.inputs, { seat: OWNER, today: DAY }).on.length, 1);
  // a kind of theirs that it can't be laid beside: refused, with nothing half made
  const taken = shop({ kinds: Object.fromEntries(Array.from({ length: 60 }, (_, i) => [`thing${i}`, { one: `thing ${i}`, many: `things ${i}`, key: `thing${i}`, properties: { [`thing${i}`]: { type: "text" } }, order: [`thing${i}`], links: [] }])) });
  const before = JSON.stringify(taken.inputs.setup), r = taken.go({ do: "on", words: ASK, answers: { start: "none" } });
  assert.ok(r.say && !r.setup); assert.equal(JSON.stringify(taken.inputs.setup), before);
});

test("five rows go in together, or none does and the line that stopped it is named", () => {
  const s = shop(); s.on(ASK, { places: "Press 1, Press 2" });
  const bad = s.go({ do: "rows", id: s.id, lines: [FIVE[0], { ...FIVE[1], hours: "lots" }] });
  assert.ok(bad.say); assert.equal(bad.line, 1); assert.equal(bad.field, "hours"); assert.equal(s.rows().length, 0);
  assert.equal(s.go({ do: "rows", id: s.id, lines: FIVE }).said, "5 jobs are in."); assert.equal(s.rows().length, 5);
});

test("late counts what is ahead of it on the same press", () => {
  const by = Object.fromEntries(filled().rows().map((x) => [x.title, x]));
  assert.equal(by["1042"].late, false); assert.equal(by["1042"].ends, "2026-12-24");
  assert.equal(by["1043"].late, true, "14 hours run before it on an 8 hour day"); assert.equal(by["1043"].ends, "2026-12-25");
  assert.equal(by["1045"].loose, true);
});

test("taken out it goes whole, and put back it comes back with everything entered", () => {
  const s = filled(), had = structuredClone(s.inputs.setup.entered);
  const off = s.go({ do: "off", id: s.id });
  assert.deepEqual([s.inputs.setup.apps, s.inputs.setup.kinds, s.inputs.setup.entered], [[], {}, {}]);
  s.go(off.undo); assert.deepEqual(s.inputs.setup.entered, had);
});

test("each change says what it does first, keeps every row, and goes back one step at a time", () => {
  const s = filled();
  for (const words of ["call it finished instead of done", "Sam runs the presses", "show it by month", "add the ink color", "add waiting on material"]) {
    const look = s.go({ do: "change", id: s.id, words, look: true });
    assert.ok(look.look.does.length && !look.setup, words);
    assert.ok(s.go({ do: "change", id: s.id, words }).setup, words); assert.equal(s.rows().length, 5);
  }
  assert.equal(s.inputs.setup.entered.press[0].run_by, "Sam");
  for (let i = 0; i < 5; i++) assert.ok(s.go({ do: "earlier", id: s.id }).setup);
  assert.equal(s.inputs.setup.entered.press[0].run_by, undefined);
  assert.ok(s.inputs.setup.apps[0].spec.done.includes("Done")); assert.equal(s.rows().length, 5);
});

test("a step renamed moves what stands on it, and what can't be done is kept as asked for", () => {
  const s = filled(); s.go({ do: "set", id: s.id, key: "1044", values: { state: "Done" } }); s.go({ do: "change", id: s.id, words: "call it finished instead of done" });
  assert.equal(s.rows().find((x) => x.title === "1044").state, "Finished");
  const r = s.go({ do: "change", id: s.id, words: "make it blink" });
  assert.ok(r.say); assert.equal(s.inputs.setup.apps[0].asked.at(-1).what, "make it blink");
});

test("somebody on the floor moves a job, sees no dollars in the raw answer, and can't change the software", () => {
  const s = shop(); s.on(MONEY, { hour: "45" });
  const spec = s.inputs.setup.apps[0].spec, price = spec.has.price;
  assert.ok(!s.go({ do: "add", id: s.id, values: { shop_job: "77", [price]: "91234", hours: "10", [spec.has.bills]: "300" } }).say);
  assert.equal(s.rows()[0].money.made, 90484);
  const moved = s.go({ do: "set", id: s.id, key: "77", values: { state: "Under way" }, was: { state: "To do" } }, FLOOR);
  assert.equal(moved.said, "77: Under way.");
  for (const said of [softwarePage(s.inputs, { id: s.id }, { seat: FLOOR, today: DAY }), softwarePage(s.inputs, { id: s.id, view: { s: "made", key: "77" } }, { seat: FLOOR, today: DAY }), JSON.stringify(needsToday(s.inputs, { seat: FLOOR, today: DAY })), JSON.stringify(softwareList(s.inputs, { seat: FLOOR, today: DAY }))]) assert.ok(!/91,?234|90,?484|\$/.test(said));
  assert.equal(s.rows(FLOOR)[0].money, undefined);
  for (const asked of [{ do: "off" }, { do: "change", words: "add the color" }, { do: "earlier" }, { do: "set", key: "77", values: { [price]: "1" } }, { do: "add", values: { shop_job: "78", [price]: "1" } }]) { const r = s.go({ ...asked, id: s.id }, FLOOR); assert.ok(r.say && !r.setup, JSON.stringify(asked)); }
  assert.ok(!/91234/.test(JSON.stringify(s.inputs.setup.entered.shop_job[0].log)), "a figure is never in the history everybody reads");
  assert.equal(mayAsk(FLOOR, "POST", "http://x/api/owner", { software: {} }), true);
});

test("a value somebody changed meanwhile is never written over unseen", () => {
  const s = filled(); s.go({ do: "set", id: s.id, key: "1042", values: { hours: "9" }, was: { hours: 14 } });
  const r = s.go({ do: "set", id: s.id, key: "1042", values: { hours: "11" }, was: { hours: 14 } });
  assert.equal(r.stale, true); assert.equal(s.rows().find((x) => x.title === "1042").x.hours, 9);
});

test("a draft shows made-up rows only while it has no real ones, and keeps the real ones when it is turned on", () => {
  const inputs = company(), answers = { start: "none", places: "Press 1, Press 2" }, spec = compose(ASK, { inputs, map: ontologyOf(inputs), today: DAY, answers }), ctx = { at: AT, day: DAY, me: { name: "owner" } };
  const first = tryDraft(inputs, spec, [{ do: "set", key: "example 1", values: { state: "Done" } }], ctx);
  assert.equal(first.made, true); assert.ok(first.inputs.setup.entered.shop_job.every((r) => /^Example/.test(r.shop_job)));
  const presses = [{ do: "set", key: "example 1", values: { state: "Done" } }, { do: "add", values: FIVE[0] }], real = tryDraft(inputs, spec, presses, ctx);
  assert.equal(real.made, false); assert.deepEqual(real.inputs.setup.entered.shop_job.map((r) => r.shop_job), ["1042"]);
  assert.equal(inputs.setup.apps, undefined, "trying keeps nothing");
  const on = softwareAnswer(inputs, { do: "on", words: ASK, answers, presses }, { at: AT, day: DAY, seat: OWNER });
  assert.deepEqual(on.setup.entered.shop_job.map((r) => r.shop_job), ["1042"]);
});

test("a save that lost the race is worked out again on what the other one kept", async () => {
  const s = filled(); let setup = s.inputs.setup, at = "a", raced = false; const logs = [];
  const store = { swapInput: async (_, __, { rows: next, was }) => { if (!raced) { raced = true; setup = { ...setup, note: "kept by somebody else" }; at = "b"; } if (was !== at) return false; setup = next; at = "c"; return true; }, log: async (l) => logs.push(l) };
  const r = await softwareDoor({ store, clientId: "c", read: async () => ({ inputs: { ...s.inputs, setup, setupAt: at } }), body: { do: "set", id: s.id, key: "1045", values: { press: "Press 2" } }, seat: OWNER, me: { name: "o" }, at: new Date(AT), day: DAY });
  assert.equal(r.status, 200); assert.equal(setup.note, "kept by somebody else"); assert.equal(setup.entered.shop_job.find((x) => x.shop_job === "1045").press, "Press 2"); assert.equal(logs.length, 1);
});

test("the hours are laid down once: the grid, the bar, the picture and the sentence say the same", () => {
  const s = filled(), x = s.rows().find((o) => o.title === "1043"), html = softwarePage(s.inputs, { id: s.id, view: { key: "1043" } }, { seat: OWNER, today: DAY });
  // 14 hours are on Press 1 from Wednesday the 23rd, so 6 more put on the same day run on the 24th and the 25th
  assert.deepEqual(x.days, [{ day: "2026-12-24", hours: 2 }, { day: "2026-12-25", hours: 4 }]); assert.equal(x.put, "2026-12-23"); assert.equal(x.pushed, 6); assert.equal(x.ends, x.days.at(-1).day);
  const lane = html.slice(html.indexOf('class="sw-lane '), html.indexOf('class="sw-lane ', html.indexOf('class="sw-lane ') + 10)), cell = (d) => lane.split('role="cell"').find((q) => q.includes(`data-day="${d}"`));
  assert.match(cell("Wed Dec 23"), /Full, 6 h pushed on/); assert.match(cell("Wed Dec 23"), /1043[\s\S]*starts Thu 24/);
  assert.match(cell("Thu Dec 24"), /8 h of 8 h[\s\S]*1042<span>6 h[\s\S]*1043<span>2 h/); assert.match(cell("Fri Dec 25"), /4 h of 8 h[\s\S]*1043<span>4 h/);
  assert.match(html, /6 hours at 8 a day from Dec 23, with 14 hours ahead of it on Press 1, ends Dec 25\. It is due Dec 24\./); assert.match(html, /aria-label="Runs Dec 24 to Dec 25, due Dec 24"/);
  // every hour put on the plan is on a day, and no day holds more than its press has
  const on = new Map(); for (const o of s.rows()) if (!o.loose) for (const d of o.days) on.set(`${o.x.press} ${d.day}`, (on.get(`${o.x.press} ${d.day}`) ?? 0) + d.hours);
  assert.equal([...on.values()].reduce((a, b) => a + b, 0), 24); assert.ok([...on.values()].every((h) => h <= 8));
});

test("the plan runs the days they say, and shows another one once a job is on it", () => {
  const s = filled(), heads = () => [...softwarePage(s.inputs, { id: s.id, view: { at: "2026-12-28" } }, { seat: OWNER, today: DAY }).matchAll(/role="columnheader"[^>]*>(\w{3}) \d+/g)].map((m) => m[1]).join(" ");
  assert.equal(heads(), "Mon Tue Wed Thu Fri");
  s.go({ do: "set", id: s.id, key: "1046", values: { press: "Press 2", run_day: "2027-01-02" } }); assert.equal(heads(), "Mon Tue Wed Thu Fri Sat");
  assert.equal(s.go({ do: "change", id: s.id, words: "we run Saturdays too" }).said, "Work will run Monday, Tuesday, Wednesday, Thursday, Friday and Saturday.");
  s.go({ do: "gone", id: s.id, key: "1046" }); assert.equal(heads(), "Mon Tue Wed Thu Fri Sat");
});

test("a plan opens on the first week with work in it", () => {
  const s = shop(); s.on(ASK, { places: "Press 1" }); s.go({ do: "add", id: s.id, values: { shop_job: "9", press: "Press 1", run_day: "2027-01-06", hours: "2" } });
  assert.match(softwarePage(s.inputs, { id: s.id }, { seat: OWNER, today: DAY }), /Jan 4 to Jan 10/);
});

test("nothing an invoice says was billed is ever put on a plan as work to do", () => {
  const inputs = company(), map = ontologyOf(inputs), billed = new Set(rows.map((r) => r.invoice));
  assert.ok(map.things("order").length, "they have orders, every one from an invoice");
  for (const words of [ASK, "a board of the orders we have to make", "the day's deliveries with who signed for them", "I want to follow every quote until we win or lose it", "keep track of our rush orders and when each is due", MONEY]) {
    const start = compose(words, { inputs, map, today: DAY })?.asks.find((a) => a.id === "start"), picks = start ? [undefined, ...start.choices.map((c) => c.key)] : [undefined];
    for (const pick of picks) {
      const spec = compose(words, { inputs, map, today: DAY, answers: pick ? { start: pick } : {} });
      if (!spec) continue;
      const on = softwareAnswer(inputs, { do: "on", words, answers: pick ? { start: pick } : {} }, { at: AT, day: DAY, seat: OWNER });
      for (const row of on.setup.entered?.[spec.of] ?? []) if ([...billed].some((n) => String(row[spec.kinds[0].def.key]).includes(n))) assert.ok(spec.done.includes(row[spec.has.state]), `"${words}" put ${JSON.stringify(row)} down as work to do`);
      if (!pick) assert.equal((on.setup.entered?.[spec.of] ?? []).length, 0, `"${words}" starts empty where nothing is open`);
      if (!pick) assert.equal(tryDraft(inputs, spec, [], { at: AT, day: DAY, me: {} }).made, true);
    }
  }
});

test("a long list on a plan shows a few and one press that shows them all", () => {
  const s = shop(); s.on(ASK, { places: "Press 1" }); s.go({ do: "rows", id: s.id, lines: Array.from({ length: 30 }, (_, i) => ({ shop_job: `J${i}` })) });
  const html = softwarePage(s.inputs, { id: s.id }, { seat: OWNER, today: DAY }), tray = html.slice(html.indexOf("sw-tray"), html.indexOf("sw-lanes"));
  assert.equal((tray.match(/class="sw-card/g) ?? []).length, 6); assert.match(tray, /data-sw-go="s=all">See all 30</);
});

test("a trial opens on a week laid out with made-up work, and turning it on keeps only what they put in", () => {
  const inputs = company(), spec = compose(ASK, { inputs, map: ontologyOf(inputs), today: DAY }), t = tryDraft(inputs, spec, [], { at: AT, day: DAY, me: {} });
  const laid = workRows(t.app.spec, ontologyOf(t.inputs), { today: DAY }), week = laid.filter((x) => !x.loose && x.days.every((d) => d.day >= DAY && d.day <= "2026-12-31"));
  assert.ok(week.length >= 7); assert.ok(laid.filter((x) => x.done).length === 1 && laid.filter((x) => x.done).every((x) => x.x.run_day < DAY), "nothing is done on a day that hasn't come"); assert.ok(new Set(week.map((x) => x.x.press)).size >= 3); assert.ok(laid.some((x) => x.late) && laid.some((x) => x.loose)); assert.ok(laid.every((x) => /^Example \d+$/.test(x.title)));
  const on = softwareAnswer(inputs, { do: "on", words: ASK, presses: [{ do: "set", key: "example 2", values: { state: "Done" } }, { do: "add", values: FIVE[0] }] }, { at: AT, day: DAY, seat: OWNER });
  assert.deepEqual(on.setup.entered.shop_job.map((x) => x.shop_job), ["1042"]);
});

test("a paper is due when it runs out, and where it stands is its step", () => {
  const inputs = company(), has = compose("keep track of our permits, when each one is due and where it stands", { inputs, map: ontologyOf(inputs), today: DAY }).has;
  assert.ok(has.expires && has.state); assert.ok(!has.due && !has.where);
});

test("a change is never read as a person who isn't one, and one more machine is a machine", () => {
  const s = shop(); s.on("our machines stop all the time and I want to know why and for how long");
  const look = (words) => softwareAnswer(s.inputs, { do: "change", id: s.inputs.setup.apps[0].id, words, look: true }, { at: AT, day: DAY, seat: OWNER });
  assert.match(look("add who looks after it").said, /^Each stop will also say who is on it/);
  const id = s.inputs.setup.apps[0].id, before = s.inputs.setup.entered.machine.length, on = softwareAnswer(s.inputs, { do: "change", id, words: "we got another machine" }, { at: AT, day: DAY, seat: OWNER });
  assert.equal(on.setup.entered.machine.at(-1).machine, "Machine 4");
  const back = softwareAnswer({ ...s.inputs, setup: on.setup }, { do: "earlier", id }, { at: AT, day: DAY, seat: OWNER });
  assert.equal(back.setup.entered.machine.length, before);
  const put = softwareAnswer({ ...s.inputs, setup: on.setup }, { do: "add", id, values: { stop: "A9", machine: "Machine 4" } }, { at: AT, day: DAY, seat: OWNER });
  assert.equal(softwareAnswer({ ...s.inputs, setup: put.setup }, { do: "earlier", id }, { at: AT, day: DAY, seat: OWNER }).setup.entered.machine.length, before + 1, "a machine something stands on stays");
});

test("the first press offered is the next good step, never a bad end", () => {
  const next = (words) => { const s = shop(); s.on(words); const spec = s.inputs.setup.apps[0].spec; return Object.fromEntries(spec.kinds[0].def.properties[spec.has.state].choices.map((c) => [c, stepsFrom(spec, c).next])); };
  assert.deepEqual(next("keep track of our permits, when each one is due and where it stands"), { "In force": "Being renewed", "Being renewed": "In force", "Let go": null });
  assert.equal(next("track quotes: asked, sent, won, lost").Sent, "Won");
});

test("what an hour costs is asked for once and used for every job", () => {
  const s = shop(); s.on(MONEY); const spec = () => s.inputs.setup.apps[0].spec;
  assert.equal(spec().figures.hour_usd, null, "the made-up figure of the trial is never kept");
  s.go({ do: "change", id: s.id, words: "$45 an hour" }); assert.equal(spec().figures.hour_usd, 45);
});

test("machines nobody named go when it is turned on, and one a real row was put on stays", async () => {
  const { softwareAnswer: ask } = await import("./software.js"), { seatOf: seat } = await import("./access.js"), day = "2026-06-13";
  const inputs = { rows: [{ line: 2, who: "Ann", invoice: "1", when: "2026-06-01", what: "Bolts", code: "B", qty: 1, unitCents: 100, cents: 100 }], setup: {} }, on = (words, more = {}) => ask(inputs, { do: "on", words, ...more }, { at: `${day}T10:00:00Z`, day, seat: seat({ role: "owner" }), me: { name: "M" } });
  const names = (r) => { const app = r.setup.apps.at(-1), p = app.spec.kinds.find((k) => k.is === "place"); return r.setup.entered[p.id].map((x) => x[p.def.key]); };
  const WORDS = "I want to know every time a machine stops, for how long and why";
  assert.deepEqual(names(on(WORDS)), []);
  assert.deepEqual(names(on("Track every time one of our 5 machines stops and why")).length, 5, "how many there are was said");
  assert.deepEqual(names(on("schedule jobs on my three machines")).length, 3);
  assert.deepEqual(names(on(WORDS, { answers: { places: "Haas, Mazak" } })), ["Haas", "Mazak"], "these were named");
  const spec = ask(inputs, { do: "look", words: WORDS }, { at: `${day}T10:00:00Z`, day, seat: seat({ role: "owner" }) }).spec;
  const kept = on(WORDS, { presses: [{ do: "add", values: { [spec.has.place]: "Machine 2" } }] });
  assert.deepEqual(names(kept), ["Machine 2"], JSON.stringify(kept.setup.entered));
  // what can still be put on it is said the way a person would: "hours down", never "a hours down"
  const id = kept.setup.apps.at(-1).id, key = kept.setup.entered[spec.of][0][spec.kinds[0].def.key], html = softwarePage({ ...inputs, setup: kept.setup }, { id, view: { key: String(key) } }, { seat: OWNER, today: day });
  const said = /<summary>(Add [^<]+)/.exec(html)?.[1]; assert.ok(said, html.slice(0, 300)); assert.match(said, /hours down/); assert.doesNotMatch(said, /\ba hours|\ba \w+s down/);
  assert.doesNotMatch(JSON.stringify(spec), /phone/, "the signed-in software is on a computer");
});
