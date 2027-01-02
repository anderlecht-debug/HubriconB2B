// The rules an owner sets (lib/rule_book.js, lib/rule_page.js; docs/build/RULE_BOOK.md): looked at, kept, run by a file, an
// hour and an entry in the app, stopped and undone, on an invented shop. Every name is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ROLES, seatOf } from "./access.js";
import { handleArrival, runAgent } from "./agent.js";
import { memoryStore } from "./agent_store.js";
import { fakeDb } from "./checkout_fakes.mjs";
import { defineKind } from "./ontology.js";
import { handleOwner } from "./owner_route.js";
import { MAX_RUN, keepRules, matching, renameInRules, ruleAnswer, ruleSeal, rulesView, runRules, whyNot } from "./rule_book.js";
import { RULE_DRAW, ruleParams, ruleScreen } from "./rule_page.js";
import { rulesBuilt, rulesToday } from "./rule_card.js";
import { freshState, rowsOf, todayScreen } from "./today_screen.js";
import { OWNER_ID } from "./work.js";

const A = "11111111-1111-4111-8111-111111111111", NOW = new Date("2026-11-30T18:00:00Z"), TODAY = "2026-11-30";
const day = (n) => new Date(Date.UTC(2026, 10, 27 + n)).toISOString().slice(0, 10);
const line = (no, who, n, cents) => ({ line: +no, who, invoice: String(no), when: day(n), what: "Steel plate", code: "SP-2", qty: 1, unitCents: cents, cents });
/** Three orders over $5,000 (one in each of three months), and three under it. */
const ROWS = [line(101, "Harlow Machine", -120, 71337), line(102, "Harlow Machine", -70, 610000), line(103, "Zeller Tool", -40, 12345), line(104, "Zeller Tool", -20, 520000), line(105, "Zeller Tool", -8, 88000), line(106, "Harlow Machine", 0, 900000)];
const BIG = line(107, "Zeller Tool", 1, 777700), SMALL = line(108, "Zeller Tool", 1, 4000);
const kinds = () => {
  let setup = { business: "Marlow Fabrication", steps: { opened_at: "2026-10-01T00:00:00Z" } };
  for (const k of [{ name: "Machine", plural: "Machines", means: "What we cut with.", key: "machine", properties: { machine: { means: "its name" }, hours: { type: "number", means: "hours run" }, state: { means: "how it is", choices: ["Running", "Due", "Out"] } } },
    { name: "Service job", plural: "Service jobs", means: "Work on a machine.", key: "job", properties: { job: { means: "what it is" }, machine: { means: "the machine" }, due: { type: "date", means: "when" } }, links: [{ by: "machine", to: "machine", says: "is for", back: "has" }] }]) {
    const r = defineKind(setup, k); if (r.say) throw new Error(r.say); setup = r.setup;
  }
  return { ...setup, entered: { machine: [{ machine: "Saw 1", hours: 620 }, { machine: "Saw 2", hours: 120 }] } };
};
const world = (more = {}) => ({ rows: ROWS, bills: [], files: { invoices: "sales.csv" }, setup: kinds(), own: [], ...more });
const role = (id, name, r) => ({ id, name, role: r, sees_costs: ROLES[r].costs, sees_prices: ROLES[r].prices });
const PEOPLE = [role("p-maria", "Maria", "sales"), role("p-ware", "Wes", "warehouse")];
const ME = { id: OWNER_ID, name: "Ada" }, SEAT = seatOf({ role: "owner" });
let tick = 0;
const stamp = () => new Date(NOW.getTime() + ++tick * 1000).toISOString();
const ctx = (more = {}) => ({ at: stamp(), today: TODAY, me: ME, seat: SEAT, people: PEOPLE, ...more });
const OVER = [{ p: "total_usd", op: ">", v: "5,000" }];
const FORM = { name: "", about: "k:order", where: OVER, what: "give", who: "p-maria", days: "3" };
const TELL = { ...FORM, what: "tell", who: "me", days: "" };
const SERVICE = { name: "Service at 500 hours", about: "k:machine", where: [{ p: "hours", op: ">", v: "500" }], what: "add", kind: "service_job", fill: { job: { from: "both", v: "Service:" }, machine: { from: "name" }, due: { from: "days", v: "7" } } };
const DUE = { name: "Mark it due", about: "k:machine", where: [{ p: "hours", op: ">", v: "500" }], what: "set", property: "state", value: "Due" };
const look = (inputs, form, more) => ruleAnswer(inputs, { do: "look", form }, ctx(more));
function keep(inputs, form, more = {}) { const r = ruleAnswer(inputs, { do: "keep", form, ...more }, ctx()); assert.equal(r.say, undefined); return { ...inputs, setup: r.setup, own: r.own ?? inputs.own, said: r.said, id: r.id }; }
const run = (inputs, at = stamp(), people = PEOPLE) => { const r = runRules(inputs, { at, today: at.slice(0, 10), people }); return { ...r, inputs: { ...inputs, setup: r.setup } }; };
const did = (inputs, id = "r1") => (inputs.setup.rules.find((r) => r.id === id).did ?? []).filter((l) => l.as !== "left");
const more = (inputs, ...rows) => ({ ...inputs, rows: [...inputs.rows, ...rows] });
const machine = (inputs, name, hours) => ({ ...inputs, setup: { ...inputs.setup, entered: { ...inputs.setup.entered, machine: [...inputs.setup.entered.machine.filter((m) => m.machine !== name), { ...inputs.setup.entered.machine.find((m) => m.machine === name), machine: name, hours }] } } });

test("what the preview says matches is what the rule does on the same files, whatever it does", () => {
  for (const form of [FORM, TELL, SERVICE, DUE, { ...SERVICE, name: "All orders", about: "k:order", where: [], fill: { job: { from: "both", v: "Check" } } }]) {
    const seen = look(world(), form);
    assert.equal(seen.say, undefined, `${form.what}: ${seen.say}`);
    const after = keep(world(), { ...form, now: true });
    assert.equal(did(after).length, seen.now.things.length, form.what);
    assert.ok(seen.now.things.length > 0);
    assert.equal(run(after).moved, false, `${form.what}: a second run does nothing new`);
  }
});

test("switched on, what already matches is seen; the next one over $5,000 goes to Maria, once", () => {
  const on = keep(world(), FORM);
  assert.deepEqual([on.own.map((o) => o.name), did(on).length, on.said], [["Orders for Maria"], 0, "Orders for Maria is on. It starts with the next new one."]);
  assert.equal(run(on).moved, false);
  const r = run(more(on, BIG, SMALL));
  assert.deepEqual(did(r.inputs).map((l) => [l.title, l.who_name, l.due]), [["Zeller Tool · 107", "Maria", "2026-12-03"]]);
  assert.match(r.said, /^Your rule Orders for Maria: Zeller Tool · 107 went to Maria\.$/);
  const w = r.inputs.setup.work;
  assert.deepEqual(w.map((e) => [e.list, e.who, e.due]), [["Orders for Maria", "p-maria", "2026-12-03"]]);
  assert.equal(run(r.inputs).moved, false);
  // the file taken out and sent again: still the same order
  const gone = run({ ...r.inputs, rows: ROWS });
  assert.equal(did(run({ ...gone.inputs, rows: [...ROWS, BIG] }).inputs).length, 1);
});

test("one that stops matching and matches again later is new", () => {
  let w = keep(world(), SERVICE);
  w = run(machine(w, "Saw 2", 640)).inputs;
  assert.deepEqual(w.setup.entered.service_job.map((x) => [x.job, x.machine, x.due]), [["Service: Saw 2", "Saw 2", "2026-12-07"]]);
  w = run(machine(w, "Saw 2", 10)).inputs;
  assert.equal(did(w).length, 1);
  w = run(machine(w, "Saw 2", 700)).inputs;
  assert.deepEqual(w.setup.entered.service_job.map((x) => x.job), ["Service: Saw 2", "Service: Saw 2 (2)"]);
});

test("rules that undo each other stop, and a thing a rule made never makes another", () => {
  let w = world();
  // Out makes it Running, Due makes it Out, Running makes it Due: round and round, until one stops
  for (const [from, to] of [["Out", "Running"], ["Due", "Out"], ["Running", "Due"]]) w = keep(w, { ...DUE, name: `From ${from}`, where: [{ p: "state", op: "=", v: from }], value: to });
  w = machine(w, "Saw 3", 1); w.setup.entered.machine.at(-1).state = "Running";
  let n = 0;
  for (; n < 30; n++) { const r = run(w); w = r.inputs; if (!r.moved) break; }
  assert.ok(n < 30, "it settles");
  assert.equal(w.setup.rules.filter((r) => /did the same thing to Saw 3 3 times in a week/.test(r.stopped?.why ?? "")).length, 1, JSON.stringify(w.setup.rules.map((r) => [r.on, r.stopped])));
  // a service job for every service job
  let s = keep(world(), { ...SERVICE, name: "Jobs of jobs", about: "k:service_job", where: [], fill: { job: { from: "both", v: "Again" } } });
  s = keep(s, SERVICE);
  s = machine(s, "Saw 2", 900);
  for (let i = 0; i < 6; i++) s = run(s).inputs;
  assert.equal(s.setup.entered.service_job.length, 1);
});

test("a run does two hundred at most and says so; the next does the rest", () => {
  const on = keep(world(), { ...TELL, where: [] }), r = run(more(on, ...Array.from({ length: MAX_RUN + 30 }, (_, i) => line(1000 + i, "Zeller Tool", 1, 100))));
  assert.deepEqual([did(r.inputs).length, r.inputs.setup.rules[0].more, r.logs[0].detail.more], [MAX_RUN, 30, 30]);
  assert.match(r.said, /200 things are on Today\. 30 more follow within the hour\./);
  const s = run(r.inputs);
  assert.deepEqual([s.inputs.setup.rules[0].total, s.inputs.setup.rules[0].more, run(s.inputs).moved], [MAX_RUN + 30, 0, false]);
});

test("a rule whose person left, or whose list, kind or property is gone, stops and says why; one that can't be told waits", () => {
  const on = more(keep(world(), FORM), BIG), stopped = (w, people) => { const r = run(w, stamp(), people).inputs.setup.rules[0]; assert.equal(r.on, false); return r.stopped.why; };
  assert.equal(stopped(on, []), "Maria isn't on your people any more.");
  assert.equal(stopped({ ...on, own: [] }, PEOPLE), "Your list Orders for Maria isn't in Hubris any more.");
  assert.equal(stopped(on, [role("p-maria", "Maria", "warehouse")]), "Maria's role doesn't open what this rule reads.");
  assert.equal(run(on, stamp(), null).moved, false, "who is on the team can't be read: nothing is guessed");
  const m = machine(keep(world(), SERVICE), "Saw 2", 800), { service_job: _j, ...left } = m.setup.kinds;
  assert.equal(stopped({ ...m, setup: { ...m.setup, kinds: left } }, PEOPLE), "Service jobs came off your map.");
  assert.equal(whyNot({ ...m.setup.rules[0], where: [{ property: "sparks", op: ">", value: 1 }] }, m), "It reads sparks, which you don't keep on machines any more.");
  // renamed, not gone: read under its new name
  const rules = renameInRules(m.setup.rules, "machine", { hours: "run_hours", machine: "machine" });
  assert.equal(rules[0].where[0].property, "run_hours");
  // the list renamed: followed
  const renamed = { ...on, own: on.own.map((o) => ({ ...o, name: "For Maria" })) }, r = run(renamed);
  assert.deepEqual([r.inputs.setup.rules[0].list.name, r.inputs.setup.work[0].list], ["For Maria", "For Maria"]);
});

test("a list changed since is asked again: what is on it then is not news", () => {
  const on = keep(world(), FORM), wide = { ...on, own: on.own.map((o) => ({ ...o, tool: { ...o.tool, where: [{ property: "total_usd", op: ">", value: 100 }] } })) }, r = run(wide);
  assert.deepEqual([r.moved, did(r.inputs).length, r.inputs.setup.rules[0].seen.length], [true, 0, 6]);
  assert.deepEqual(did(run(more(r.inputs, BIG)).inputs).map((l) => l.title), ["Zeller Tool · 107"]);
});

test("each can be undone, unless it was changed since; what was undone is not done again", () => {
  const undo = (w, asked) => ruleAnswer(w, { do: "undo", id: "r1", ...asked }, ctx());
  let w = keep(world(), { ...DUE, now: true });
  assert.equal(w.setup.entered.machine[0].state, "Due");
  let r = undo(w, { no: 1 });
  assert.deepEqual([r.said, "state" in r.setup.entered.machine[0]], ["Undone: Saw 1.", false]);
  assert.equal(run({ ...w, setup: r.setup }).moved, false);
  assert.equal(undo({ ...w, setup: r.setup }, { no: 1 }).say, "There is nothing left to undo there.");
  r = undo({ ...w, setup: { ...w.setup, entered: { ...w.setup.entered, machine: [{ machine: "Saw 1", hours: 620, state: "Running" }] } } }, { no: 1 });
  assert.equal(r.say, "Nothing was undone. Saw 1 was changed since, so it stays as it is.");
  w = keep(world(), { ...SERVICE, now: true });
  r = undo(w, { run: did(w)[0].at });
  assert.deepEqual(r.setup.entered.service_job, []);
  w = keep(world(), { ...FORM, now: true });
  r = undo(w, { run: did(w)[0].at });
  assert.equal(r.said, "Undone: 3 of them.");
  assert.ok(r.setup.work.every((e) => e.who == null && !e.due), JSON.stringify(r.setup.work));
  assert.equal(run({ ...w, setup: r.setup }).moved, false);
});

test("whoever has a row already keeps it, and it is said", () => {
  const on = keep(world(), FORM), w = more(on, BIG), key = matching(on.setup.rules[0], w).things.find((t) => /107/.test(t.title)).key;
  w.setup = { ...w.setup, work: [{ list: "Orders for Maria", made: on.own[0].made_at, kind: "order", key, who: "p-ware", who_name: "Wes", state: "todo", at: stamp(), log: [] }] };
  const r = run(w);
  assert.deepEqual([did(r.inputs).length, r.inputs.setup.rules[0].did.at(-1).why, r.inputs.setup.work[0].who], [0, "stays with Wes, who had it already", "p-ware"]);
});

test("the form says how often it would have happened, and what is missing in plain words", () => {
  const s = look(world(), TELL);
  assert.deepEqual([s.back.total, s.back.days, s.back.weeks.reduce((t, w) => t + w.n, 0)], [3, 90, 3]);
  assert.match(look(world(), SERVICE).back.none, /carries no dates of when it changed/);
  const says = (form) => look(world(), form).say;
  assert.equal(says({}), "Choose what it watches first.");
  assert.equal(says({ ...FORM, who: "" }), "Choose who gets it.");
  assert.equal(says({ ...FORM, who: "p-gone" }), "Choose who gets it.");
  assert.equal(says({ ...FORM, who: "p-ware" }), "Wes's role doesn't open what this rule reads.");
  assert.match(says({ ...FORM, name: "Orders over $5,000" }), /A name with a figure in it is hidden from them too/);
  assert.equal(says({ ...FORM, days: "soon" }), "When it is due needs a whole number of days, up to 365.");
  assert.equal(says({ ...DUE, value: "" }), "Say what state becomes.");
  assert.match(says({ ...DUE, value: "Asleep" }), /can't be set to “Asleep”/);
  assert.equal(says({ ...SERVICE, fill: { job: { from: "text", v: "" } } }), "Say what goes in job, or leave it empty.");
});

const onToday = (rules, st = {}) => todayScreen({ state: "open", greeting: "Morning", calendar: TODAY, rules, missing: [], from: "" }, { ...freshState(), ...st }, { cards: {}, names: {}, files: "" });
test("what a rule says to tell on Today stands on Today itself: in the list, in the count, and open beside it", () => {
  const w = keep(world(), { ...TELL, now: true }), v = rulesView(w, { me: ME, seat: SEAT, today: TODAY }), rows = rowsOf({ rules: v }, freshState());
  assert.equal(v.told[0].total, 3); assert.equal(rows.length, 3); assert.equal(new Set(rows.map((r) => r.id)).size, 3);
  const html = onToday(v, { open: rows[1].id });
  assert.match(html, /What your rules say/); assert.match(html, /data-td-folder="open"[^>]*>(?:(?!<\/button>).)*\b3\b/s, "counted beside Today");
  for (const r of rows) assert.ok(html.includes(`data-td-row="${r.id}"`), r.id);
  assert.ok(html.includes(`<a class="ws-btn" href="${rows[1].href.replace(/&/g, "&amp;")}">Open it</a>`), "the open one leads to the thing it is about");
  // the folder of who has what keeps only a rule that stopped, and nothing is told for a rule that told nothing
  assert.equal(rulesToday(v), ""); assert.match(rulesToday({ ...v, stopped: [{ name: "Big orders", why: "Its list is gone.", href: "#" }] }), /A rule stopped/);
  assert.doesNotMatch(onToday(null), /What your rules say/);
});

test("nothing hand-made throws, and everything drawn is escaped", () => {
  const bad = [null, 7, "x", [], {}, { __proto__: null }, { about: "k:constructor" }, { about: "k:__proto__" }, { about: "l:toString" }, { ...FORM, where: [null, 3, { p: "constructor", op: "x" }] }, { ...FORM, where: "no" }, { ...SERVICE, fill: { job: 3, constructor: { from: "text" } } }, { ...SERVICE, fill: [] }, { ...DUE, property: "__proto__" }, { ...FORM, days: -4 }, { ...FORM, days: { a: 1 } }];
  for (const form of bad) for (const what of ["look", "keep"]) { const r = ruleAnswer(world(), { do: what, form }, ctx({ draw: RULE_DRAW })); if (form !== null) assert.ok(r); }
  for (const asked of [null, {}, { do: "undo" }, { do: "undo", id: "r1", no: {} }, { do: "on", id: ["r1"] }, { do: "constructor", id: "r1" }]) assert.ok(ruleAnswer(keep(world(), TELL), asked, ctx()).say);
  assert.ok(ruleAnswer(world(), { do: "look", form: FORM }, ctx({ seat: seatOf({ role: "sales" }) })).say);
  const evil = "<img src=x onerror=alert(1)>", w = keep(world({ rows: [...ROWS, line(109, evil, -3, 900000)] }), { ...TELL, name: evil, now: true });
  const v = rulesView(w, { me: ME, seat: SEAT, today: TODAY }), at = (sp) => ruleScreen(w, ruleParams(new URLSearchParams(sp)).rule, { me: ME, seat: SEAT, people: PEOPLE, day: TODAY, href: () => "#" });
  for (const html of [rulesToday({ ...v, stopped: [{ name: evil, why: evil, href: "#" }] }), onToday(v), rulesBuilt(v), at("rule=r1"), at("rule=r1&edit=1"), at("rule=new&on=order"), at("rule=nope"), at("rule=new&list=<img>")]) assert.ok(html && !html.includes("<img"), html.slice(0, 80));
});

test("a change keeps what it has done, and a second one on an old page is refused", () => {
  const w = run(more(keep(world(), TELL), BIG)).inputs, seal = ruleSeal(w.setup.rules[0]);
  const s = keep(w, { ...TELL, name: "Big ones" }, { id: "r1", seal });
  assert.deepEqual([s.setup.rules[0].name, did(s).length, run(s).moved], ["Big ones", 1, false]);
  assert.match(ruleAnswer(s, { do: "keep", id: "r1", seal, form: TELL }, ctx()).say, /was changed since you opened this/);
  const off = ruleAnswer(s, { do: "off", id: "r1" }, ctx());
  assert.equal(run({ ...s, setup: off.setup, rows: [...s.rows, line(120, "Zeller Tool", 1, 990000)] }).moved, false);
  const on = ruleAnswer({ ...s, setup: off.setup, rows: [...s.rows, line(120, "Zeller Tool", 1, 990000)] }, { do: "on", id: "r1" }, ctx());
  assert.match(on.said, /The 5 that match now count as seen/);
  assert.deepEqual(ruleAnswer(s, { do: "drop", id: "r1" }, ctx()).setup.rules, []);
});

// ── through /api/owner ──
function rig() {
  const w = world(), store = memoryStore({ clients: { [A]: { setup: w.setup, invoices: { name: "sales.csv", rows: ROWS, at: "2026-11-28T08:00:00Z" } } } });
  const db = fakeDb({ clients: [{ id: A, company_name: "Marlow Fabrication", contact_name: "Ada Marlow" }], client_users: [{ user_id: "ua", client_id: A }], business_people: PEOPLE.map((p) => ({ ...p, client_id: A, user_id: p.id, email: `${p.id}@marlow.example`, removed_at: null })) },
    { users: [{ id: "ua", email: "ada@marlow.example" }], sessions: Object.fromEntries(["ua", ...PEOPLE.map((p) => p.id)].map((id) => [`tok-${id}`, { id, email: `${id}@marlow.example` }])) });
  let clock = NOW.getTime();
  const people = async (id) => (db.store?.business_people ?? []).filter((p) => p.client_id === id && !p.removed_at);
  const ask = async (who, body = null, query = "") => {
    const r = await handleOwner(new Request(`https://www.hubricon.com/api/owner${query}`, { method: body ? "POST" : "GET", headers: { authorization: `Bearer tok-${who}`, "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined }),
      { env: { SUPABASE_URL: "x", SUPABASE_SERVICE_ROLE_KEY: "x" }, db, makeStore: () => store, now: () => new Date(clock += 1000) });
    return { status: r.status, body: await r.json() };
  };
  return { store, db, ask, people };
}

test("through the app: an order over $5,000 lands and is on Maria's Today; an entry sets off a rule at once; the hourly pass does nothing twice", async () => {
  const { store, ask, people } = rig();
  assert.equal((await ask("p-maria", { rule: { do: "look", form: FORM } })).status, 403);
  const seen = await ask("ua", { rule: { do: "look", form: FORM } });
  assert.match(seen.body.preview, /Matches now · 3/);
  assert.equal((await store.inputs(A)).setup.rules, undefined, "a look keeps nothing");
  const kept = await ask("ua", { rule: { do: "keep", form: FORM } });
  assert.equal(kept.status, 200, JSON.stringify(kept.body.say));
  assert.match(kept.body.html, /Orders for Maria/);
  assert.equal(kept.body.view.rules.all.length, 1);
  assert.equal((await ask("ua", { rule: { do: "keep", form: SERVICE } })).status, 200);

  await store.putInput(A, "invoices", { name: "sales.csv", rows: [...ROWS, BIG, SMALL], at: "2026-12-01T08:00:00Z" });
  const withPeople = { ...store, people };
  await handleArrival({ store: withPeople, clientId: A, kind: "file", now: new Date("2026-12-01T08:00:05Z") });
  await runAgent({ store: withPeople, clientId: A, now: new Date("2026-12-01T09:00:05Z") });
  const mine = (await ask("p-maria")).body.view.work.mine;
  assert.deepEqual([mine.total, mine.rows[0].title], [1, "Zeller Tool · 107"]);
  assert.equal((await store.recent(A, 200)).filter((l) => l.what === "rule_ran").length, 1);

  const x = (await ask("ua", { act: { name: "edit", kind: "machine", key: "saw 2", args: { property: "hours", value: "505" } } })).body;
  assert.match(x.said, /Your rule Service at 500 hours: Service: Saw 2 added\./);
  assert.equal((await store.inputs(A)).setup.entered.service_job.length, 1);
  const page = (await ask("ua", null, `?business=${encodeURIComponent("rule=r2")}`)).body.html;
  assert.match((await ask("ua", null, `?business=${encodeURIComponent("rule=r1")}`)).body.html, /When an order&#39;s total is over \$5,000, give it to Maria, due 3 days later\./);
  assert.match(page, /Added Service: Saw 2, for Saw 2/);
  const undone = await ask("ua", { rule: { do: "undo", id: "r2", no: 1 } });
  assert.equal(undone.body.said, "Undone: Saw 2.");
});

test("two saves at one moment lose neither, and what a rule tells is shown only to who may see it", async () => {
  const { store } = rig();
  let w = await store.inputs(A);
  const r = ruleAnswer(w, { do: "keep", form: { ...TELL, who: "p-maria", name: "Big ones" } }, ctx());
  assert.equal(r.say, undefined);
  await store.putInput(A, "setup", { rows: r.setup, at: stamp() });
  await store.putInput(A, "invoices", { name: "sales.csv", rows: [...ROWS, BIG], at: "2026-12-01T08:00:00Z" });
  w = await store.inputs(A);
  const s = { ...store, people: async () => PEOPLE }, at = "2026-12-01T08:00:00.000Z";
  await Promise.all([keepRules({ store: s, clientId: A, inputs: w, at }), keepRules({ store: s, clientId: A, inputs: w, at })]);
  w = await store.inputs(A);
  assert.equal(did(w).length, 1);
  const maria = { me: { id: "p-maria", name: "Maria" }, seat: seatOf(PEOPLE[0]), today: "2026-12-01" };
  assert.equal(rulesView(w, maria).told[0].rows[0].title, "Zeller Tool · 107");
  assert.equal(rulesView(w, { ...maria, seat: seatOf({ role: "warehouse" }) }), null);
});

test("a list their software keeps now is offered as the older one, and the software's own list is named with the way to it", () => {
  const soft = { pieces: [{ id: "p1", name: "Saw board" }], copies: [{ kind: "machine", live: "saw", plural: "Saws", piece: "p1", name: "Saw board", more: 0 }], kinds: [{ kind: "saw", name: "Saw", plural: "Saws", piece: "p1", count: 2 }] };
  const look = (s) => ruleAnswer(world(), { do: "look", form: TELL }, ctx({ draw: RULE_DRAW, soft: s })).form, html = look(soft);
  assert.match(html, /<optgroup label="Older lists, kept in your software now"><option value="k:machine">Machines, the older list<\/option><\/optgroup>/); assert.equal(html.match(/k:machine/g).length, 1);
  assert.match(html, /Saws are kept in Saw board, which sets its own reminders and rules\. <a href="#business\?piece=p1">Open Saw board<\/a>/);
  const bare = look(null); assert.match(bare, /<option value="k:machine">Machines<\/option>/); assert.doesNotMatch(bare, /older|Saw board/);
  // software this person may not open is not named to them: only that the list is the older one
  assert.doesNotMatch(look({ pieces: [], copies: [], kinds: [], away: [{ kind: "machine" }] }), /Saw board/); assert.match(look({ pieces: [], copies: [], kinds: [], away: [{ kind: "machine" }] }), /Machines, the older list/);
});
