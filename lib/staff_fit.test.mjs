// Today for someone the owner added (docs/build/ACCESS.md): the same list and the same working pane the owner has, cut to
// what their role may see and may do. An invented company.
import test from "node:test";
import assert from "node:assert/strict";
import { appOf } from "../scripts/trial/serve.mjs";
import { mayAsk, seatOf } from "./access.js";
import { withMarks } from "./order_marks.js";
import { readOwn } from "./own.js";
import { ownerPage } from "./owner_page.js";
import { staffView } from "./staff_today.js";
import { pressAnswer } from "./today_press.js";
import { freshState, nothingForThem, rowsOf } from "./today_screen.js";
import { oldGaps } from "../scripts/trial/old_gaps.mjs";
import { FOUND } from "../scripts/trial/old_findings.mjs";

const DAY = "2026-06-13", app = await appOf({ key: "ashgrove", lists: true, slips: true }), FILES = await app.store.inputs(app.id);
const kept = (raw) => readOwn({ asked: raw.name, every: "day", ...raw }, { rows: FILES.rows }).own;
const START = { ...FILES, own: [kept({ name: "Who owes", recipe: "late_invoices", inputs: { by: "customer" } }), kept({ name: "Orders not in", recipe: "never_arrived", inputs: { days: 7 } }), kept({ name: "What we paid", recipe: "supplier_rises", inputs: {} }),
  kept({ name: "Every customer", tool: { name: "Every customer", of: "customer", where: [], blocks: [{ id: "rows", block: "table", show: ["account", "orders", "spend_usd"] }] } })] };
const SEAT = { sales: seatOf({ role: "sales", sees_prices: true }), office: seatOf({ role: "office", sees_prices: true }), warehouse: seatOf({ role: "warehouse" }), manager: seatOf({ role: "manager", sees_prices: true }) };
const ME = { id: "staff-1", name: "Sam" };
const see = (role, inputs = START) => staffView({ seat: SEAT[role], userId: "staff-1", owner: { ...ME, business: "Ashgrove" } }, withMarks({ ...inputs, today: DAY }), new Date(`${DAY}T16:00:00Z`));
const draw = (v, folder = "open", open = null) => { const st = Object.assign(freshState(), { folder, open, been: true }); return ownerPage(v, { room: "home", desk: st }); };
const words = (html) => html.replace(/<[^>]+>/g, " ").replace(/&#39;/g, "'").replace(/\s+/g, " ");
/** Every folder of it, and in each every row opened. */
function* everything(v) { const folders = ["open", "waiting", "handled", ...(v.lists ?? []).map((l) => `list:${l.name}`), "card:work", "card:later"]; for (const f of folders) { yield [f, draw(v, f)]; for (const r of rowsOf(v, { ...freshState(), folder: f })) yield [`${f} ${r.name}`, draw(v, f, r.id)]; } }

test("each role's Today is the owner's three parts, with the lists that are theirs, and nothing found about a customer or a payment", () => {
  for (const role of Object.keys(SEAT)) {
    const v = see(role), html = draw(v);
    assert.match(html, /data-tp="today"/, role); assert.match(html, /data-staff/, role);
    assert.ok(v.lists.length, `${role}: lists`);
    for (const g of v.gaps ?? []) assert.ok(["job", "quote"].includes(g.kind), `${role}: ${g.kind}`);
    assert.doesNotMatch(words(html), /\bBuil[dt]\b/, role);
    assert.doesNotMatch(html, /data-td-tick|data-upload|data-td-note|data-td-mail/, `${role}: nothing they can't do is offered, and no note to chase with`);
    for (const re of FOUND) assert.doesNotMatch(words(html).replaceAll("Who owes", ""), re, role);   // but for the name the owner gave a list
  }
  // a list of the owner's opens with its own figures and the way to the customer's page: who owes, by the office
  const v = see("office"), row = v.lists.find((x) => x.name === "Who owes").rows[0], open = draw(v, "list:Who owes", `Who owes|${row.key}`);
  assert.match(open, /<dl class="td-dl">/); assert.match(open, />Open it</); assert.doesNotMatch(open, /data-td-note|data-td-press/);
});

test("nothing a role may not see is in the page or in what is sent for it, whatever is opened", () => {
  const costs = new Set(FILES.bills.map((b) => (b.unitCents / 100).toFixed(2)));
  for (const role of ["sales", "office", "warehouse"]) {
    const v = see(role), raw = JSON.stringify(v);
    assert.equal(v.lists.some((l) => l.name === "What we paid"), false, `${role}: a list of costs`);
    assert.doesNotMatch(raw, /last_cost_usd|"cost"|unit_cost/, role);
    assert.doesNotMatch(raw, /been billed/, `${role}: a supplier's bills are costs`);
    if (role === "warehouse") assert.doesNotMatch(raw, /\$\d|"(?:usd|worth|spend_usd)":\s*\d/, "not a dollar for the warehouse");
    let n = 0;
    for (const [at, html] of everything(v)) { n += 1; const t = words(html); assert.doesNotMatch(t, /costs? (?:you|now)|margin/i, `${role}, ${at}`); if (role === "warehouse") assert.doesNotMatch(t, /\$\s?\d/, `${role}, ${at}`); }
    assert.ok(n > 5, `${role}: ${n} looked at`);
  }
  assert.ok(costs.size > 0);
});

test("a press from a screen drawn before 2026-12-31 is still held to what the role may do on the map, and only the one who pressed can take it back", () => {
  const press = (role, asked, o = {}) => pressAnswer(withMarks(o.inputs ?? START), asked, { day: DAY, seat: SEAT[role], me: o.me ?? ME });
  const door = (role, p) => mayAsk(SEAT[role], "POST", new URL("http://x/"), { press: p });
  const old = (inputs = START) => { const g = oldGaps(inputs, { day: DAY, me: ME.id }); return { gaps: [...g.gaps, ...g.rest], away: g.away }; };
  const owes = old().gaps.find((g) => g.kind === "unpaid"), po = old().gaps.find((g) => g.kind === "not_arrived");
  const asked = { gap: owes.id, do: "heard", said: "paying" };
  assert.equal(door("office", asked), true); assert.equal(door("warehouse", asked), false);
  assert.match(press("warehouse", asked).say, /role/i);
  const r = press("office", asked); assert.equal(r.say, undefined, r.say);
  const after = { ...START, setup: r.setup }, v = old(after), row = v.away.find((h) => h.id === owes.id);
  assert.equal(v.gaps.some((g) => g.id === owes.id), false); assert.equal(row.done.state, "waiting"); assert.equal(r.setup.handled.at(-1).by.id, ME.id);
  assert.ok(!draw(see("office", after)).includes(owes.title), "and neither is on their Today");
  assert.match(press("office", { gap: owes.id, do: "undo" }, { inputs: after, me: { id: "other", name: "Kim" } }).say, /pressed it/);
  const back = press("office", { gap: owes.id, do: "undo" }, { inputs: after }); assert.equal(back.say, undefined, back.say);
  assert.ok(old({ ...START, setup: back.setup }).gaps.some((g) => g.id === owes.id));
  assert.equal(press("warehouse", { gap: po.id, do: "came" }).say, undefined);
  for (const p of [{ gap: owes.id, do: "done" }, { gap: owes.id, do: "until", day: "2026-07-01" }, { gap: owes.id, do: "price", prices: [] }, { gap: owes.id, do: "wrong" }, { gap: owes.id, do: "fine" }]) { assert.equal(door("office", p), false, p.do); assert.ok(press("office", p).say, p.do); }
  // a gap of another kind, asked for by its id with a press their role may make
  const cost = FILES && pressAnswer(withMarks(START), { on: { gap: "quiet", kind: "customer", key: owes.on.key }, do: "heard", said: "slow" }, { day: DAY, seat: SEAT.warehouse, me: ME });
  assert.ok(cost.say);
});

test("what comes back to somebody on staff is their own Today, never the owner's: after a press, after one refused, and when a lost answer is asked about", async () => {
  const live = await appOf({ key: "ashgrove", lists: true, slips: true });
  for (const role of ["warehouse", "office"]) {
    const cookie = ((await live.fetch(new Request(`http://127.0.0.1/as/${role}`))).headers.get("set-cookie") ?? "").split(";")[0];
    const ask = async (body) => { const r = await live.fetch(new Request("http://127.0.0.1/api/owner", { method: body ? "POST" : "GET", headers: { cookie, ...(body ? { "content-type": "application/json", origin: "http://127.0.0.1", "sec-fetch-site": "same-origin" } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) })); return { status: r.status, data: await r.json() }; };
    const old = oldGaps(await live.store.inputs(live.id), { day: (await ask()).data.view.calendar }), g = [...old.gaps, ...old.rest].find((x) => x.kind === "not_arrived"), body = { press: { gap: g.id, do: "came" }, once: `press-${role}-0001` };
    const theirs = (v, at) => { assert.ok(v, at); assert.equal(v.seat?.role, role, at); assert.equal(v.yours, undefined, at); if (role === "warehouse") assert.doesNotMatch(JSON.stringify(v), /\$\d/, at); };
    theirs((await ask({ stands: body.once })).data.view, `${role}: asked about before`);
    const one = await ask(body); assert.equal(one.status, 200, JSON.stringify(one.data).slice(0, 200)); theirs(one.data.view, `${role}: pressed`);
    theirs((await ask({ stands: body.once })).data.view, `${role}: asked about after`);
    const two = await ask(body); assert.match(two.data.said, /kept the first time/); theirs(two.data.view, `${role}: pressed twice`);
    const no = await ask({ press: { gap: g.id, do: "coming", day: "2020-01-01" } }); assert.equal(no.status, 400); theirs(no.data.view, `${role}: refused`);
    assert.equal((await ask({ press: { gap: g.id, do: "undo" } })).status, 200);
  }
});

test("with nothing on their Today somebody on staff starts on Your business; a job, a list or software of theirs brings them back to it", async () => {
  const bare = await appOf({ key: "ashgrove" }), inputs = await bare.store.inputs(bare.id), view = (role, more = {}) => staffView({ seat: seatOf({ role }), userId: "u1", owner: { id: "u1", name: "Sam", business: "Ashgrove" } }, { ...inputs, setup: { ...inputs.setup, ...more } }, new Date(`${DAY}T15:00:00Z`));
  const job = { entered: { job: [{ id: "1", job: "J-1", account: inputs.rows.at(-1).who, what: "Brackets", due: "2026-06-20", status: "open" }] } };
  for (const role of ["sales", "office", "warehouse"]) {
    const v = view(role); assert.equal(nothingForThem(v), true, role);
    assert.equal(nothingForThem({ ...v, reminders: { on: [{ id: "p1", name: "Deliveries", needs: 0 }], today: [] } }), false, `${role}: software that reminds`);
    assert.equal(nothingForThem({ ...v, lists: [{ name: "Packing" }] }), false, `${role}: a list`);
    const w = view(role, job); assert.equal(nothingForThem(w), !w.gaps.length, `${role}: a job`);
  }
  assert.ok(view("warehouse", job).gaps.length, "the warehouse finishes jobs");
  assert.equal(nothingForThem({ state: "live", from: "x", missing: { gaps: [], said: [] } }), false, "never the owner");
  assert.equal(nothingForThem(staffView({ seat: seatOf({ role: "sales" }), userId: "u1", owner: { name: "Sam" } }, { rows: [], setup: {} }, new Date(`${DAY}T15:00:00Z`))), false, "nor before a file is in");
});
