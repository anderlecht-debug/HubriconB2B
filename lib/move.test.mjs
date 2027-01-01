// A board and a calendar people move work on (lib/move.js, lib/board_views.js, lib/board_page.js, and the `board` and
// `calendar` blocks of lib/tool.js): what may be moved, what a move writes, its way back, and who is refused. Every
// business, person and figure is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cutTool } from "./access_lists.js";
import { ROLES, seatOf } from "./access.js";
import { memoryStore } from "./agent_store.js";
import { blockPrint } from "./argo.js";
import { viewKey, viewProposals, viewsOf } from "./board_views.js";
import { fakeDb } from "./checkout_fakes.mjs";
import { moverOf } from "./move.js";
import { checkKind, mapShape, ontologyOf } from "./ontology.js";
import { ownResult, readOwn } from "./own.js";
import { businessHref, businessParams, businessScreen, mapFor, moveAnswer } from "./owner_business.js";
import { handleOwner } from "./owner_route.js";
import { shapeAnswer, shapeOf } from "./shape.js";
import { MAX_COLUMNS, checkTool, runTool, toolSaid } from "./tool.js";

const MACHINE = checkKind({ name: "Machine", means: "Each machine on the shop floor.", properties: {
  machine: { type: "text", means: "its name on the floor" }, state: { type: "text", means: "how it stands", choices: ["Running", "Waiting on parts", "Down"] },
  next_service: { type: "date", means: "the day it is serviced next" }, leased: { type: "yes/no", means: "whether it is leased" }, bay: { type: "text", means: "the bay it stands in" } } }).kind.spec;
const rows = ["Harlow Machine", "Borden Tool", "Cask & Co"].map((who, i) => ({ line: i + 2, who, invoice: `A${i}`, when: `2026-10-0${i + 1}`, what: "Hex bolt", code: "HB-8", qty: 2, unitCents: 71337, cents: 142674 }));
const SETUP = { business: "Marlow Fabrication", steps: { opened_at: "2026-10-01T00:00:00Z" }, kinds: { machine: MACHINE }, entered: {
  machine: [{ machine: "Press 1", state: "Running", next_service: "2026-10-05", leased: true, bay: "A" }, { machine: "Press <2>", state: "Running", next_service: "2026-10-20", leased: false }, { machine: "Lathe 3", state: "Down" }, { machine: "Mill 4", bay: "B" }],
  job: [{ job: "J-1", account: "Harlow Machine", what: "Brackets", due: "2026-10-12", price_usd: 5317.91, status: "open" }, { job: "J-2", account: "Borden Tool", what: "Rail", due: "2026-10-08", price_usd: 812.5, status: "done", done: "2026-10-07", order: "A1" }],
  quote: [{ quote: "Q-1", account: "Harlow Machine", date: "2026-10-03", what: "Spring run", total_usd: 9241.57, status: "open" }, { quote: "Q-2", account: "Cask & Co", date: "2026-10-01", what: "Gate", total_usd: 300, status: "lost", decided: "2026-10-02" }] } };
const IN = { rows, files: { invoices: "MADE-UP-sales.csv" }, setup: SETUP };
const ONT = ontologyOf(IN), MAP = mapShape(SETUP);
const tool = (of, block, more = {}) => { const c = checkTool({ name: "One view", of, blocks: [{ id: "b", ...block }], ...more }, MAP); assert.ok(c.tool, c.say); return c.tool; };
const run = (t, ont = ONT, opts = {}) => runTool(t, ont, opts).blocks.at(-1);
const seen = (b) => b.columns.map((c) => [c.at, c.cards.map((x) => x.title)]);
const say = (of, block) => checkTool({ name: "One view", of, blocks: [{ id: "b", ...block }] }, MAP).say;
const move = (inputs, kind, key, property, to, was, seat = undefined, more = {}) => moveAnswer(inputs, { kind, key, property, to, was, ...more }, { day: "2026-10-21", at: "2026-10-21T09:00:00Z", ...(seat ? { seat } : {}) });
const after = (r, inputs = IN) => ({ ...inputs, setup: r.setup });
const the = (inputs, kind, key) => ontologyOf(inputs).get(kind, key);

test("a board has a column for each value the owner set up, in their order, empty ones too, and one for no value", () => {
  const b = run(tool("machine", { block: "board", by: "state", show: ["bay", "next_service"] }));
  assert.deepEqual(seen(b), [[null, ["Mill 4"]], ["Running", ["Press 1", "Press <2>"]], ["Waiting on parts", []], ["Down", ["Lathe 3"]]]);
  assert.deepEqual(b.move, { can: true, clear: true });
  assert.deepEqual(b.columns.map((c) => c.to), [["Running", "Waiting on parts", "Down"], ["Waiting on parts", "Down"], ["Running", "Down"], ["Running", "Waiting on parts"]]);
  assert.deepEqual(run(tool("machine", { block: "board", by: "leased" })).columns.map((c) => c.at), [null, "Yes", "No"]);
});

test("a job is finished and a quote is won or lost by its own action, and what its guardrail refuses is not offered", () => {
  const j = run(tool("job", { block: "board", by: "status" })), q = run(tool("quote", { block: "board", by: "status", measure: { op: "sum", property: "total_usd" } }));
  assert.deepEqual(j.columns.map((c) => [c.at, c.to]), [["open", ["done"]], ["done", ["open"]]]);
  assert.deepEqual(q.columns.map((c) => [c.at, c.value, c.to]), [["open", 9241.57, ["won", "lost"]], ["won", null, ["open"]], ["lost", 300, ["open"]]]);
});

test("what a file says is not moved, and the board says so; what no file can say is", () => {
  assert.match(run(tool("order", { block: "board", by: "account" })).move.why, /comes from your files/);
  assert.match(run(tool("order", { block: "calendar", date: "date" })).move.why, /comes from your files/);
  assert.match(moverOf(ONT, "machine", "machine").why, /names each machine/);
  assert.deepEqual(moverOf(ONT, "customer", "kind"), { can: true });
  assert.match(move(IN, "order", ONT.things("order")[0]._key, "date", "2026-10-09", "2026-10-01").say, /comes from your files/);
});

test("a board by a word nobody listed shows the most used, and the rest together, so it adds up to the set", () => {
  const machine = Array.from({ length: 20 }, (_, i) => ({ machine: `M${i}`, bay: `Bay ${String(i).padStart(2, "0")}` })), o = ontologyOf({ ...IN, setup: { ...SETUP, entered: { machine } } });
  const b = run(tool("machine", { block: "board", by: "bay" }), o);
  assert.equal(b.columns.length, MAX_COLUMNS + 1);
  assert.equal(b.columns.reduce((n, c) => n + c.n, 0), 20);
  assert.deepEqual([b.columns.at(-1).rest, b.columns.at(-1).cards[0].at], [8, "Bay 12"]);
});

test("a calendar is whole weeks of a month or one week, with what has no day beside it", () => {
  const t = tool("machine", { block: "calendar", date: "next_service" }), m = run(t, ONT, { view: { today: "2026-10-21" } });
  assert.deepEqual([m.from, m.to, m.before, m.next, m.total, m.days.length], ["2026-10-01", "2026-10-31", "2026-09-01", "2026-11-01", 2, 35]);
  assert.deepEqual([m.days[0].day, m.days[0].outside, m.days.at(-1).day], ["2026-09-27", true, "2026-10-31"]);
  assert.deepEqual(m.undated.things.map((x) => x.title), ["Lathe 3", "Mill 4"]);
  const w = run(t, ONT, { view: { today: "2026-10-21", at: "2027-01-01", span: "week" } });
  assert.deepEqual([w.from, w.to, w.before, w.next, w.total, w.near], ["2026-12-27", "2027-01-02", "2026-12-20", "2027-01-03", 0, "2026-10-20"]);
  assert.equal(run(t, ONT, { view: { today: "nonsense", at: "2026-02-31" } }).from, "2026-10-01", "no day given: the day the files end");
  for (let i = 0; i < 24; i++) { const at = new Date(Date.UTC(2026, i, 15)).toISOString().slice(0, 10), d = run(t, ONT, { view: { at } }).days; assert.equal(d.length % 7, 0, at); assert.equal(new Set(d.map((x) => x.day)).size, d.length, at); assert.equal(d.filter((x) => !x.outside).length, new Date(Date.UTC(2026, i + 1, 0)).getUTCDate(), at); }
});

test("what a builder gets wrong is said in words they can act on, and a good one is said in the owner's", () => {
  assert.match(say("machine", { block: "board", by: "next_service" }), /not a word or yes\/no/);
  assert.match(say("machine", { block: "calendar", date: "state" }), /not a date/);
  assert.match(say("machine", { block: "board", by: "state", show: ["bay", "leased", "next_service", "state", "machine"] }), /at most 4/);
  assert.match(say("machine", { block: "calendar", date: "next_service", span: "year" }), /month or week/);
  assert.ok(toolSaid(tool("machine", { block: "board", by: "state", show: ["bay"] }), MAP).includes("A board by state, each card with bay. A card moved to another column changes it."));
  assert.ok(toolSaid(tool("order", { block: "calendar", date: "date" }), MAP).includes("A calendar by date, a month at a time."));
});

test("a tool that is only a board can be kept: Today shows what is on it, less what is finished", () => {
  const spec = { name: "Jobs", of: "job", blocks: [{ id: "b", block: "board", by: "status", show: ["account", "due"] }] };
  const own = readOwn({ name: "Jobs", asked: "Show me my jobs by status.", tool: spec, every: "day" }, { rows, map: MAP }).own;
  const r = ownResult(own, IN, "2026-10-03", { max: 5 });
  assert.equal(r.total, 1);
  assert.match(`${r.rows[0].who} ${r.rows[0].says}`, /Harlow Machine.*Oct 12/);
  assert.match(readOwn({ name: "Jobs", asked: "x", tool: { ...spec, blocks: [{ id: "c", block: "connection" }] } }, { rows, map: MAP }).say, /a board or a calendar/);
  assert.equal(blockPrint(run(own.tool)).says, "open 1, done 1");
  assert.equal(blockPrint(run(tool("job", { block: "calendar", date: "due" }))).says, "month of 2026-10-01, 2 things, 0 with no day");
});

test("a move of a machine is an edit: kept on it, in the log with what it was, and put back the same way", () => {
  const r = move(IN, "machine", "press 1", "state", "Down", "Running");
  assert.equal(r.said, "Moved Press 1 to Down.");
  assert.equal(the(after(r), "machine", "press 1").state, "Down");
  assert.equal(r.log.what, "action_taken");
  assert.deepEqual([r.log.detail.action, r.log.detail.who, r.log.detail.day, r.log.detail.moved], ["edit", "owner", "2026-10-21", { property: "state", from: "Running", to: "Down" }]);
  const back = moveAnswer(after(r), r.undo, { day: "2026-10-22" });
  assert.deepEqual(back.setup.entered, SETUP.entered);
  assert.equal(SETUP.entered.machine[0].state, "Running", "what was passed in is not changed");
  assert.equal(the(after(move(IN, "machine", "press 1", "leased", "No", "Yes")), "machine", "press 1").leased, false);
});

test("a thing given its first value goes back to none, and a day can be taken off", () => {
  const r = move(IN, "machine", "lathe 3", "next_service", "2026-10-30", "");
  assert.equal(r.said, "Moved Lathe 3 to Oct 30, 2026.");
  const back = moveAnswer(after(r), r.undo, { day: "2026-10-22" });
  assert.equal(back.said, "Lathe 3 has no next service now.");
  assert.deepEqual(back.setup.entered.machine, SETUP.entered.machine);
  // a customer's kind stands on a file's row: the owner's value is laid over it, and taken off again
  const k = ONT.get("customer", "Borden Tool")._key, c = move(IN, "customer", k, "kind", "machine shop", "");
  assert.equal(the(after(c), "customer", k).kind, "machine shop");
  assert.equal(the(after(moveAnswer(after(c), c.undo, { day: "2026-10-22" })), "customer", k).kind ?? null, null);
  assert.match(move(IN, "job", "J-1", "due", "", "2026-10-12").say, /Every job needs a due/);
});

test("a job finished by a move is done that day; put back it is open, and put back again it has the day and order it had", () => {
  const r = move(IN, "job", "J-1", "status", "done", "open");
  assert.deepEqual([the(after(r), "job", "J-1").status, the(after(r), "job", "J-1").done, r.log.detail.action], ["done", "2026-10-21", "finish_job"]);
  const open = move(IN, "job", "J-2", "status", "open", "done"), x = the(after(open), "job", "J-2");
  assert.deepEqual([x.status, x.done ?? null, x.order ?? null, open.log.detail.action], ["open", null, null, "reopen_job"]);
  const again = the(after(moveAnswer(after(open), open.undo, { day: "2026-10-25" })), "job", "J-2");
  assert.deepEqual([again.status, again.done, again.order], ["done", "2026-10-07", the(IN, "job", "J-2").order]);
  const q = move(IN, "quote", "Q-1", "status", "won", "open");
  assert.deepEqual([the(after(q), "quote", "Q-1").status, the(after(q), "quote", "Q-1").decided], ["won", "2026-10-21"]);
  assert.match(move(IN, "quote", "Q-2", "status", "won", "lost").say, /already lost/);
  assert.equal(the(after(move(IN, "job", "J-1", "due", "2026-10-19", "2026-10-12")), "job", "J-1").due, "2026-10-19");
});

test("a card somebody else moved since is never moved over, and nonsense moves nothing", () => {
  const r = move(IN, "machine", "lathe 3", "state", "Running", "Waiting on parts");
  assert.deepEqual([r.stale, r.setup], [true, undefined]);
  assert.equal(r.say, "Someone moved Lathe 3 since this was drawn: it is Down. Nothing was changed.");
  assert.equal(move(IN, "machine", "gone", "state", "Down", "Running").stale, true);
  for (const [kind, key, p, to, was] of [["machine", "press 1", "state", "On fire", "Running"], ["machine", "press 1", "next_service", "soon", "2026-10-05"], ["machine", "press 1", "machine", "Press 9", "Press 1"], ["nothing", "x", "y", "z", ""], ["machine", "press 1", "constructor", "z", ""], ["job", "J-1", "status", "toString", "open"], ["machine", "press 1", "state", "running", "Running"], ["job", "J-1", "price_usd", "1", "5317.91"]]) {
    const x = move(IN, kind, key, p, to, was);
    assert.ok(x.say && !x.setup, `${kind}.${p} to ${to}`);
  }
  assert.ok(moveAnswer(IN, { kind: {}, key: 3 }).say);
});

test("each role moves what its actions let it, sees no figure held back from it, and is told who can", () => {
  const seat = (role) => seatOf({ role, sees_costs: ROLES[role].costs, sees_prices: ROLES[role].prices });
  assert.ok(move(IN, "job", "J-1", "status", "done", "open", seat("warehouse")).setup);
  assert.ok(move(IN, "quote", "Q-1", "status", "won", "open", seat("sales")).setup);
  for (const [role, kind, key, p, to, was] of [["sales", "job", "J-1", "status", "done", "open"], ["warehouse", "quote", "Q-1", "status", "won", "open"], ["warehouse", "job", "J-1", "due", "2026-10-19", "2026-10-12"], ["office", "machine", "press 1", "state", "Down", "Running"]]) {
    const r = move(IN, kind, key, p, to, was, seat(role));
    assert.ok(r.say && !r.setup, `${role} moves a ${kind} by ${p}`);
  }
  const house = mapFor(ONT, seat("warehouse")), t = tool("job", { block: "board", by: "status", show: ["due", "price_usd"], sort: [{ by: "price_usd" }], measure: { op: "sum", property: "price_usd" } });
  const cut = cutTool(t, house, seat("warehouse"));
  assert.deepEqual([cut.blocks[0].show, cut.blocks[0].sort, cut.blocks[0].measure], [["due"], [], undefined]);
  assert.equal(cutTool(tool("job", { block: "calendar", date: "due", show: ["price_usd"] }), house, seat("warehouse")).blocks[0].show.length, 0);
  assert.deepEqual(run(cut, mapFor(ONT, seat("sales"))).move, { can: false, why: "Only the owner, manager, office or warehouse can move these." });
});

test("every kind of the business's own has its views on its page, and the screen says each move without a drag", () => {
  assert.deepEqual(viewsOf(ONT, "machine").map((v) => v.name), ["Board by state", "Board by leased", "Calendar by next service"]);
  assert.deepEqual(viewsOf(ONT, "customer"), []);
  const page = businessScreen(IN, businessParams("thing=machine"), { day: "2026-10-21" });
  assert.ok(page.includes(businessHref({ thing: "machine", view: "board", by: "state" }).replace(/&/g, "&amp;")));
  const html = businessScreen(IN, businessParams("thing=machine&view=board&by=state"), { day: "2026-10-21" });
  assert.equal((html.match(/draggable="true"/g) ?? []).length, 4);
  assert.equal((html.match(/<button type="button" class="ws-btn bd-m" data-move aria-haspopup="dialog" aria-label="Move /g) ?? []).length, 4, "a button beside each card that can be dragged");
  assert.ok(html.includes("Press &lt;2&gt;") && !html.includes("Press <2>"));
  assert.match(businessScreen(IN, businessParams("thing=machine&view=board&by=bay"), {}), /isn&#39;t here any more/);
  assert.match(businessScreen(IN, businessParams("thing=machine&view=calendar&by=next_service&at=2027-05-01"), { day: "2026-10-21" }), /May 2027[\s\S]*The closest is .*October 20, 2026/);
  // turned to, and nothing an address says is taken as a day unless it is one
  assert.deepEqual(businessParams("thing=machine&view=calendar&by=next_service&at=99999-01-01&span=year"), { ...businessParams("thing=machine"), view: "calendar", by: "next_service" });
});

const A = "11111111-1111-4111-8111-111111111111";
function rig() {
  const store = memoryStore({ clients: { [A]: { setup: SETUP, invoices: { name: "MADE-UP-sales.csv", rows, at: "2026-10-04T00:00:00Z" } } } });
  const people = ["warehouse", "sales"].map((role, i) => ({ id: `p${i}`, client_id: A, user_id: role, email: `${role}@marlow.example`, name: role, role, sees_costs: ROLES[role].costs, sees_prices: ROLES[role].prices, added_at: "2026-10-01T00:00:00Z", removed_at: null }));
  const db = fakeDb({ clients: [{ id: A, company_name: "Marlow Fabrication", contact_name: "Ada Marlow" }], client_users: [{ user_id: "ua", client_id: A }], business_people: people, access_log: [] },
    { users: [{ id: "ua", email: "ada@marlow.example" }], sessions: Object.fromEntries(["ua", "warehouse", "sales"].map((id) => [`tok-${id}`, { id, email: `${id}@marlow.example` }])) });
  const ask = async (who, method = "GET", body = null, query = "") => {
    const r = await handleOwner(new Request(`https://www.hubricon.com/api/owner${query}`, { method, headers: { authorization: `Bearer tok-${who}`, "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined }),
      { env: { SUPABASE_URL: "x", SUPABASE_SERVICE_ROLE_KEY: "x" }, db, makeStore: () => store, now: () => new Date("2026-10-21T18:00:00Z") });
    return { status: r.status, body: await r.json() };
  };
  return { store, ask, opened: () => db.store.access_log };
}

test("a value of the owner's laid over a file's is taken off again by its way back, never written down as theirs", () => {
  const rowsOf = rows.map((r) => ({ ...r, supplier: "Fastenal" })), base = { ...IN, rows: rowsOf }, k = ontologyOf(base).things("item")[0]._key, was = the(base, "item", k).product_line ?? "";
  const r = move(base, "item", k, "product_line", "Fasteners", String(was));
  assert.ok(r.setup, r.say);
  assert.equal(r.undo.to, "", "there was no value of the owner's: the way back is to have none");
  const back = moveAnswer(after(r, base), r.undo, { day: "2026-10-22" });
  assert.ok(back.setup, back.say);
  assert.equal(the(after(back, base), "item", k)._edited, undefined);
  assert.equal(String(the(after(back, base), "item", k).product_line ?? ""), String(was));
  // one the owner had set themselves goes back to that
  const again = move(after(r, base), "item", k, "product_line", "Bolts", "Fasteners");
  assert.equal(again.undo.to, "Fasteners");
});

test("put back, a job has just what it had, and of two with one name neither is guessed at", () => {
  const odd = { ...IN, setup: { ...SETUP, entered: { ...SETUP.entered, job: [{ job: "J-3", account: "Borden Tool", what: "Sill", due: "2026-10-09", status: "open", order: "A1" }, { job: "J-4", account: "Borden Tool", what: "Post", due: "2026-10-09", status: "done" }] } } };
  for (const [key, to, was] of [["J-3", "done", "open"], ["J-4", "open", "done"]]) {
    const r = move(odd, "job", key, "status", to, was), back = moveAnswer(after(r, odd), r.undo, { day: "2026-10-25" });
    assert.deepEqual(ontologyOf(after(back, odd)).things("job").map((x) => [x.status, x.done ?? null, x.order ?? null]), [["open", null, "A1"], ["done", null, null]], key);
  }
  const twice = { ...IN, setup: { ...SETUP, entered: { machine: [{ machine: "Press 1", state: "Running" }, { machine: "press 1", state: "Down" }] } } };
  const r = move(twice, "machine", "press 1", "state", "Waiting on parts", "Running");
  assert.ok(!r.setup && /Two of your machines are called press 1/i.test(r.say), r.say);
});

test("a job past its day and still open is late, on its card, over its column and on the calendar, and nowhere its day is hidden", () => {
  const view = { today: "2026-10-21" }, b = run(tool("job", { block: "board", by: "status" }), ONT, { view }), c = run(tool("job", { block: "calendar", date: "due" }), ONT, { view: { ...view, at: "2027-01-01" } });
  assert.deepEqual(b.columns.map((x) => [x.at, x.late ?? 0, x.cards.map((y) => Boolean(y.late))]), [["open", 1, [true]], ["done", 0, [false]]]);
  assert.deepEqual(c.late, { n: 1, at: "2026-10-12" });
  assert.equal(run(tool("job", { block: "board", by: "status" }), ONT, { view: { today: "2026-10-12" } }).columns[0].late, undefined, "due today is not late");
  assert.match(businessScreen(IN, businessParams("thing=job&view=calendar&by=due&at=2027-01-01"), { day: "2026-10-21" }), /at=2026-10-12[^>]*>1 late</);
});

test("kept, a calendar of jobs is what is still to do, each by its own name; the day they were done is the done ones", () => {
  const list = (date, where = []) => ownResult(readOwn({ name: "Jobs", asked: "x", tool: { name: "Jobs", of: "job", where, blocks: [{ id: "c", block: "calendar", date, show: ["account"] }] }, every: "day" }, { rows, map: MAP }).own, IN, "2026-10-03", { max: 5 }).rows;
  assert.deepEqual(list("due").map((r) => [r.who, r.at]), [["J-1: Brackets for Harlow Machine", { kind: "job", key: ONT.things("job")[0]._key }]]);
  assert.deepEqual(list("done").map((r) => r.who.slice(0, 3)).at(0), "J-2");
  assert.equal(list("due", [{ property: "status", op: "=", value: "done" }]).length, 1, "a stage the owner asked for is the one shown");
});

test("a choice said twice is one column", () => {
  const spec = checkKind({ name: "Press", means: "Each press.", properties: { press: { type: "text", means: "its name" }, state: { type: "text", means: "how it stands", choices: ["Up", "Down", "up"] } } }).kind.spec;
  assert.deepEqual(spec.properties?.state?.choices ?? spec.fields?.state?.choices ?? spec.choices?.state, ["Up", "Down"]);
});

test("asked as the app asks: kept, logged under who moved it, two at once both kept, and one overtaken refused", async () => {
  const { store, ask, opened } = rig(), M = (move) => ({ move: { today: "2026-10-21", ...move } });
  const stamp = async () => (await ask("ua", "GET", null, "?stamp=1")).body.stamp, first = await stamp();
  assert.ok(first);
  // a screen says which save it was drawn from, and asking for both at once is still the screen being opened
  const both = await ask("warehouse", "GET", null, `?business=${encodeURIComponent("thing=job&view=board&by=status")}&stamp=1`);
  assert.equal(both.body.stamp, first);
  assert.equal(opened().at(-1)?.what, "kind");
  assert.equal(await stamp(), first, "nothing saved, nothing to draw again");
  const job = await ask("warehouse", "POST", M({ kind: "job", key: "J-1", property: "status", to: "done", was: "open" }));
  assert.deepEqual([job.status, job.body.said], [200, "Moved J-1: Brackets for Harlow Machine to Done."]);
  assert.notEqual(await stamp(), first);
  const line = store.logs.at(-1);
  assert.deepEqual([line.what, line.detail.action, line.detail.role, line.detail.by, line.detail.moved.from], ["action_taken", "finish_job", "warehouse", "warehouse@marlow.example", "open"]);
  const two = await Promise.all([["press 1", "Running"], ["lathe 3", "Down"]].map(([key, was]) => ask("ua", "POST", M({ kind: "machine", key, property: "state", to: "Waiting on parts", was }))));
  assert.deepEqual(two.map((r) => r.status), [200, 200]);
  assert.deepEqual((await store.inputs(A)).setup.entered.machine.map((m) => m.state ?? null), ["Waiting on parts", "Running", "Waiting on parts", null]);
  assert.equal((await ask("ua", "POST", M({ kind: "machine", key: "press 1", property: "state", to: "Down", was: "Running" }))).status, 409);
  assert.equal((await ask("sales", "POST", M({ kind: "machine", key: "press 1", property: "state", to: "Down", was: "Waiting on parts" }))).status, 400);
  assert.equal((await ask("nobody", "POST", M({ kind: "machine", key: "press 1", property: "state", to: "Down", was: "Waiting on parts" }))).status, 401);
});

test("a view kept from its page is a list in Hubris, opened with its calendar turned where it was left", async () => {
  const { store, ask } = rig(), key = viewKey("machine", { view: "calendar", by: "next_service" });
  assert.ok(viewProposals(IN).some((p) => p.key === key));
  const r = await ask("ua", "POST", { own: { do: "keep", key } });
  assert.equal(r.body.said, "Turned on: Machines by next service. It shows on Today every morning.");
  assert.equal((await store.inputs(A)).own[0].tool.blocks[0].block, "calendar");
  const open = await ask("ua", "GET", null, `?business=${encodeURIComponent("tool=Machines by next service&at=2026-09-10")}&today=2026-10-21`);
  assert.match(open.body.html, /September 2026/);
  assert.match(open.body.html, /tool=Machines\+by\+next\+service&amp;at=2026-10-01&amp;span=month/);
  assert.equal((await ask("ua", "POST", { own: { do: "keep", key: "view:board:machine:bay" } })).status, 409);
});

test("a board the owner keeps can be changed by hand and stays a board, and nothing moves in the look at it", () => {
  const own = { ...viewProposals(IN).find((p) => p.key === viewKey("machine", { view: "board", by: "state" })).own, made_at: "2026-10-05T00:00:00Z" }, have = { ...IN, own: [own] };
  const open = shapeOf(have, own.name), form = { ...open.form, name: "Shop floor", every: "1" };
  const look = shapeAnswer(have, { do: "look", ...open, form }, { at: "2026-10-06T00:00:00Z" });
  assert.ok(look.preview, look.say);
  assert.ok(/data-board/.test(look.preview) && !/data-move|draggable="true"/.test(look.preview));
  assert.match(look.preview, /Once it is kept, cards are moved on the tool itself\./);
  const r = shapeAnswer(have, { do: "keep", ...open, form }, { at: "2026-10-06T00:00:00Z" });
  assert.ok(r.list, r.say);
  assert.deepEqual([r.list[0].name, r.list[0].every, r.list[0].tool.blocks.filter((b) => b.block !== "check")], ["Shop floor", 1, own.tool.blocks]);
});
