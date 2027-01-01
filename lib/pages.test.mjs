// Pages (lib/pages.js, lib/pages_page.js; docs/build/PAGES.md): several kept lists on one screen, made the way an owner's
// browser makes them, through /api/owner, and seen by the people they are given to. Every name is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ROLES, mayAsk, seatOf } from "./access.js";
import { memoryStore } from "./agent_store.js";
import { fakeDb } from "./checkout_fakes.mjs";
import { checkKind } from "./ontology.js";
import { businessHref, businessParams, businessScreen } from "./owner_business.js";
import { ownerPage } from "./owner_page.js";
import { handleOwner } from "./owner_route.js";
import { MAX_OFF, MAX_PAGES, MAX_PARTS, listPages, pageAnswer, pageForm, seenPage, todayPages } from "./pages.js";
import { lookHtml, pageScreen } from "./pages_page.js";
import { mayInSitting } from "./sitting.js";

const day = (n) => new Date(Date.UTC(2026, 10, 27 + n)).toISOString().slice(0, 10);
const line = (no, who, when, cents) => ({ line: +no, who, invoice: no, when, what: "Steel plate", code: "SP-2", qty: 1, unitCents: cents, cents, due: new Date(Date.parse(when) + 30 * 86400000).toISOString().slice(0, 10), paid: null });
const ROWS = [line("101", "Harlow Machine", day(-80), 71337), line("102", "Harlow Machine", day(-70), 41011), line("103", "Zeller Tool", day(-60), 12345), line("104", "Zeller Tool", day(0), 99999)];
const { id: PRESS, spec } = checkKind({ name: "Press", plural: "Presses", means: "Each press on the floor.", properties: { press: { type: "text", means: "its name" }, state: { type: "text", means: "running or down", choices: ["running", "down"] }, bay: { type: "text", means: "where it stands" } } }).kind;
const DOWN = { id: "k1", name: "Presses down", asked: "Which presses are down?", every: 0, made_at: "2026-11-01T09:00:00.000Z", tool: { of: PRESS, name: "Presses down", where: [{ property: "state", op: "=", value: "down" }], filters: ["bay"], blocks: [
  { id: "figs", block: "figures", figures: [{ label: "Down now", measure: { op: "count" }, where: [] }] }, { id: "pie", block: "pie", by: "bay", measure: { op: "count" } },
  { id: "rows", block: "table", show: ["press", "bay", "state"], sort: [{ by: "press", dir: "asc" }], limit: 20 }] } };
const OWED = { id: "o1", name: "Who owes us", asked: "Who owes me 4,000?", every: "day", made_at: "2026-11-02T09:00:00.000Z", tool: { of: "order", name: "Who owes us", where: [], filters: [], blocks: [
  { id: "figs", block: "figures", figures: [{ label: "Owed in all", measure: { op: "sum", property: "total_usd" }, where: [] }] }, { id: "bars", block: "bar", x: "account", measure: { op: "sum", property: "total_usd" } },
  { id: "rows", block: "table", show: ["order", "account", "date", "total_usd"], sort: [{ by: "date", dir: "desc" }], limit: 20 }] } };
const QUIET = { id: "q1", name: "Gone quiet", asked: "Who stopped?", measure: "days_since_order", op: "over", value: 45, every: "day", made_at: "2026-11-03T09:00:00.000Z" };
const SETUP = { business: "Marlow Fabrication", steps: { opened_at: "2026-10-01T00:00:00Z", map_at: "2026-10-01T00:00:00Z" }, kinds: { [PRESS]: spec }, entered: { [PRESS]: [{ press: "P-1", state: "down", bay: "North" }, { press: "P-2", state: "down", bay: "South" }, { press: "P-3", state: "running", bay: "North" }] } };
const world = (more = {}) => ({ rows: ROWS, files: { invoices: "sales.csv" }, setup: SETUP, own: [DOWN, OWED, QUIET], ...more });

const SEAT = Object.fromEntries(["owner", "manager", "sales", "warehouse"].map((role) => [role, seatOf({ role, sees_costs: ROLES[role].costs, sees_prices: ROLES[role].prices })]));
const PEOPLE = ["sales", "warehouse"].map((role) => ({ id: `p-${role}`, name: `${role} person`, role, sees_costs: ROLES[role].costs, sees_prices: ROLES[role].prices }));
let tick = 0;
const ctx = (role = "owner", people = PEOPLE) => ({ seat: SEAT[role], me: role === "owner" ? { id: "owner", name: "Ada" } : { id: `p-${role}`, name: `${role} person` }, people, at: new Date(Date.parse("2026-11-30T18:00:00Z") + ++tick * 1000).toISOString() });
const part = (from, as = "rows", more = {}) => ({ as, from, n: "5", width: "half", words: "", ...more });
const FLOOR = { name: "Shop floor", people: ["p-warehouse"], parts: [part("Presses down", "figures"), part("bars|Who owes us", "chart"), part("Presses down", "rows", { width: "full", n: "3" }), part("Gone quiet"), part("", "note", { words: "Second shift starts at 3:00. Check press 4 first." })] };
/** Kept, or the refusal. */
function keep(inputs, form, more = {}, who = ctx()) { const r = pageAnswer(inputs, { ...more, do: "keep", form }, who); return r.say ? r : { ...r, inputs: { ...inputs, setup: r.setup } }; }
const H = { href: businessHref };

test("a page holds which lists, never what is on them, and shows them on today's files", () => {
  const r = keep(world(), FLOOR);
  assert.equal(r.said, "Kept: Shop floor. It is now first on Today for warehouse person.");
  assert.doesNotMatch(JSON.stringify(r.setup.pages), /P-1|Harlow|713/);
  assert.deepEqual(r.log.detail, { id: r.id, name: "Shop floor", parts: 5, for: ["p-warehouse"], was: undefined });
  const p = seenPage(r.inputs, r.id, ctx());
  assert.deepEqual(p.parts.map((x) => [x.as, x.wide]), [["figures", false], ["chart", false], ["rows", true], ["rows", false], ["note", false]]);
  assert.deepEqual([p.parts[0].figures[0].value, p.parts[1].chart.bars.length, p.parts[2].rows.map((x) => x.values[0]), p.from], [2, 2, ["P-1", "P-2"], day(0)]);
  assert.match(p.parts[3].rows[0].who, /Harlow Machine/);
  // a press running again since: the page says so, with nothing kept again
  const fixed = { ...r.inputs, setup: { ...r.inputs.setup, entered: { [PRESS]: [{ press: "P-1", state: "running" }, { press: "P-2", state: "down" }] } } };
  assert.equal(seenPage(fixed, r.id, ctx()).parts[0].figures[0].value, 1);
});

test("a person sees the page they were given, first on their Today, and nothing hidden from them nor that it is there", () => {
  const { inputs, id } = keep(world(), { ...FLOOR, parts: [...FLOOR.parts, part("", "note", { words: "Harlow owes $1,123" })] });
  assert.equal(seenPage(inputs, id, ctx("sales")), null, "not theirs");
  const w = todayPages(inputs, ctx("warehouse")), html = pageScreen(w.first, H) + pageScreen(w.first, { ...H, wall: true });
  assert.equal(w.first.name, "Shop floor");
  assert.deepEqual(w.first.parts.map((p) => p.as), ["figures", "rows", "note"]);
  assert.doesNotMatch(html, /Who owes us|Gone quiet|\$|hidden for|won.t see|Change it|Harlow/);
  assert.equal(todayPages(inputs, ctx("owner")), null, "the owner did not give it to themselves");
  // the owner is told, while they make it, what each of them won't see
  const look = pageAnswer(inputs, { do: "look", ...pageForm(inputs, id) }, ctx());
  assert.deepEqual(look.form.hidden, [{ name: "warehouse person", hidden: ["Who owes us", "Gone quiet", "a note with a figure in it"], none: false }]);
  // a page of nothing they may open is not on their Today at all
  const none = keep(world(), { ...FLOOR, parts: [part("Who owes us", "figures")] });
  assert.equal(todayPages(none.inputs, ctx("warehouse")), null);
  assert.equal(seenPage(none.inputs, none.id, ctx("warehouse")), null);
  // a page called by a figure is not called that to someone figures are hidden from
  const named = keep(world(), { ...FLOOR, name: "Over $5,000" });
  assert.equal(todayPages(named.inputs, ctx("warehouse")).first.name, "Your page");
});

test("the newest page given comes first, the others by name", () => {
  const one = keep(world(), FLOOR), two = keep(one.inputs, { ...FLOOR, name: "Night shift" });
  const t = todayPages(two.inputs, ctx("warehouse"));
  assert.deepEqual([t.first.name, t.more.map((m) => m.name)], ["Night shift", ["Shop floor"]]);
  // changing a page does not give it again
  const o = pageForm(two.inputs, one.id), again = keep(two.inputs, { ...o.form, name: "The floor" }, o);
  assert.equal(again.said, "Kept: The floor.");
  assert.equal(todayPages(again.inputs, ctx("warehouse")).first.name, "Night shift");
});

test("a list renamed keeps its place; one taken out is said to the owner and shows nothing on the wall", () => {
  const { inputs, id } = keep(world(), FLOOR);
  const renamed = { ...inputs, own: [{ ...DOWN, name: "Down today" }, OWED, QUIET, { ...DOWN, name: "Presses down", made_at: "2026-11-20T09:00:00.000Z", tool: { ...DOWN.tool, where: [] } }] };
  const p = seenPage(renamed, id, ctx());
  assert.deepEqual([p.parts[0].name, p.parts[0].figures[0].value, p.gone], ["Down today", 2, []], "the list it was, not the new one of its old name");
  const o = pageForm(renamed, id);
  assert.equal(o.form.parts[0].from, "Down today");
  const gone = { ...inputs, own: [OWED, QUIET] }, seen = seenPage(gone, id, ctx());
  assert.deepEqual([seen.parts.length, seen.gone], [3, ["Presses down"]], "said once, however many parts showed it");
  assert.doesNotMatch(pageScreen(seen, { ...H, wall: true }), /Presses down/);
  assert.match(pageScreen(seen, H), /taken out of Hubris/);
  const f = pageForm(gone, id), look = pageAnswer(gone, { do: "look", ...f }, ctx());
  assert.equal(look.say, undefined);
  assert.match(lookHtml(look, H).form, /Presses down was taken out of Hubris, so this part shows nothing\. Choose another list, or take this part off\./);
  // kept as it is with another part moved, it fills again when the list is put back, even under a new name
  const kept = keep(gone, { ...f.form, parts: [...f.form.parts].reverse() }, f);
  assert.equal(seenPage({ ...kept.inputs, own: [{ ...DOWN, name: "Down again" }, OWED, QUIET] }, id, ctx()).parts.at(-1).name, "Down again");
  assert.equal(listPages(gone).live[0].gone, 2);
});

test("a page taken out can be put back, and two people changing one is said", () => {
  const { inputs, id } = keep(world(), FLOOR), open = pageForm(inputs, id);
  const off = pageAnswer(inputs, { do: "off", id }, ctx()), without = { ...inputs, setup: off.setup };
  assert.equal(off.said, "Taken out: Shop floor. The lists on it stay in Hubris.");
  assert.deepEqual([seenPage(without, id, ctx()), todayPages(without, ctx("warehouse"))], [null, null]);
  assert.equal(keep(without, open.form, open).say, "That page isn't here any more.");
  const back = pageAnswer(without, { do: "back", id }, ctx());
  assert.deepEqual(back.setup.pages, inputs.setup.pages);
  assert.equal(pageAnswer(inputs, { do: "back", id }, ctx()).say, "That page can't be put back any more.");
  const mine = keep(inputs, { ...open.form, name: "Mine" }, open);
  assert.match(keep(mine.inputs, { ...open.form, name: "Theirs" }, open).say, /was changed since you opened this/);
  assert.equal(keep(inputs, open.form, open).say, "Nothing here is different yet.");
});

test("the limits hold, and what is half made says what it needs", () => {
  let inputs = world();
  for (let i = 0; i < MAX_PAGES; i++) inputs = keep(inputs, { ...FLOOR, name: `Page ${i}` }).inputs;
  assert.match(keep(inputs, FLOOR).say, /as many as Hubris keeps/);
  for (const p of listPages(inputs).live) inputs = { ...inputs, setup: pageAnswer(inputs, { do: "off", id: p.id }, ctx()).setup };
  assert.equal(inputs.setup.pages.length, MAX_OFF);
  const say = (form) => keep(world(), { ...FLOOR, ...form }).say;
  assert.equal(say({ name: " " }), "Give it a name you'll know it by.");
  assert.equal(say({ parts: [] }), "Put at least one part on it.");
  assert.equal(say({ parts: Array(MAX_PARTS + 1).fill(part("Presses down")) }), "A page holds 8 parts at most.");
  assert.equal(say({ parts: [part("")] }), "Choose which list each part shows, or take the empty one off.");
  assert.equal(say({ parts: [part("Gone quiet", "chart")] }), "Gone quiet has no chart. Choose one that has, or show its rows.");
  assert.equal(say({ parts: [part("", "note")] }), "Write the note, or take that part off.");
  // half made, what is whole is still drawn beside it
  const look = pageAnswer(world(), { do: "look", form: { ...FLOOR, parts: [part("Presses down"), part("")] } }, ctx());
  assert.deepEqual([look.preview.parts.length, look.form.parts.length], [1, 2]);
});

test("a hand-made ask never throws and nothing typed runs as a page", () => {
  const bad = '"><img src=x onerror=alert(1)>', c = ctx();
  const r = keep(world(), { ...FLOOR, name: bad, parts: [part("", "note", { words: bad }), part("Presses down")] });
  const look = lookHtml(pageAnswer(r.inputs, { do: "look", ...pageForm(r.inputs, r.id) }, c), H);
  assert.doesNotMatch(look.form + look.preview + pageScreen(seenPage(r.inputs, r.id, c), { ...H, wall: true }) + businessScreen(r.inputs, businessParams("pages=pick&add=%3Cimg%3E")), /<img/);
  for (const form of [null, 7, [], { parts: "x" }, { name: {}, people: [{}], parts: [null, 4, { as: "__proto__", from: {}, n: "x" }] }]) for (const act of ["look", "keep", "off", "back", null]) assert.doesNotThrow(() => pageAnswer(world(), { do: act, form, id: {} }, c));
  for (const pages of [null, 7, [null, 3, { id: "a", name: "A", parts: "x", for: 9 }, { id: "b", name: "B", parts: [{ as: "rows", list: {} }, null], for: [null] }]]) {
    const inputs = world({ setup: { ...SETUP, pages } });
    for (const id of ["a", "b", "1", "pick", "nope"]) for (const q of [`page=${id}`, `page=${id}&wall=1`, `pages=${id}`]) assert.equal(typeof businessScreen(inputs, businessParams(q)), "string");
    todayPages(inputs, c); listPages(inputs);
  }
  // people it was not given a name for are not people of this business
  assert.deepEqual(keep(world(), { ...FLOOR, people: ["p-warehouse", "somebody-else"] }).setup.pages[0].for.map((p) => p.id), ["p-warehouse"]);
});

const A = "c0000000-0000-4000-8000-00000000000a";
test("the whole way through /api/owner: made, given, seen by who it was given to, logged, and refused to who may not", async () => {
  const w = world();
  const store = memoryStore({ clients: { [A]: { setup: SETUP, invoices: { name: "invented.csv", rows: ROWS, at: "2026-11-28T09:00:00Z" } } } });
  await store.putInput(A, "own", { name: "Your own", rows: w.own, at: "2026-11-28T09:00:00Z" });
  const users = [{ id: "ua", email: "ada@marlow.example" }, { id: "uw", email: "wes@marlow.example" }], sessions = Object.fromEntries(users.map((u) => [`tok-${u.id}`, u]));
  const db = fakeDb({ clients: [{ id: A, company_name: "Marlow", contact_name: "Ada" }], client_users: [{ user_id: "ua", client_id: A }], business_people: [{ id: "p-w", client_id: A, user_id: "uw", email: "wes@marlow.example", name: "Wes Invented", role: "warehouse", sees_costs: false, sees_prices: false, removed_at: null, added_at: "2026-11-01T00:00:00Z" }] }, { users, sessions });
  let clock = 0;
  const ask = async (who, method, more) => {
    const r = await handleOwner(new Request(`https://www.hubricon.com/api/owner${method === "GET" ? more : ""}`, { method, headers: { authorization: `Bearer tok-${who}`, "content-type": "application/json" }, ...(method === "POST" ? { body: JSON.stringify(more) } : {}) }),
      { env: { SUPABASE_URL: "x", SUPABASE_SERVICE_ROLE_KEY: "x" }, db, makeStore: () => store, now: () => new Date(Date.parse("2026-11-30T18:00:00Z") + 1000 * clock++) });
    return { status: r.status, data: await r.json() };
  };
  const form = { ...FLOOR, people: ["p-w"] };
  const edit = await ask("ua", "GET", "?business=pages%3D1");
  assert.equal(edit.status, 200, edit.data.say);
  assert.match(edit.data.html, /data-page-form/); assert.match(edit.data.html, /Wes Invented/);
  assert.equal((await ask("ua", "POST", { page: { do: "look", form } })).status, 200);
  assert.equal((await store.inputs(A)).setup.pages, undefined, "looking keeps nothing");
  const made = await ask("ua", "POST", { page: { do: "keep", form } });
  assert.equal(made.status, 200, made.data.say);
  assert.match(made.data.html, /Leave it open on a screen/); assert.match(made.data.view.pages.built, /first on Today for Wes Invented/);
  const { view } = (await ask("uw", "GET", "")).data, today = ownerPage(view, { room: "home" });
  assert.match(today, /data-td-folder="card:pages" aria-current="true"/, "their Today opens on it");
  assert.match(today, /data-today-page/); assert.match(today, /Shop floor/); assert.doesNotMatch(today, /data-td-pane=/, "and on nothing else beside it");
  assert.doesNotMatch(view.pages.today, /Who owes us|Gone quiet/);
  const wall = await ask("uw", "GET", `?business=${encodeURIComponent(`page=${made.data.id}&wall=1`)}`);
  assert.match(wall.data.html, /data-wall/); assert.match(wall.data.html, /Files to Nov 27, 2026/);
  assert.doesNotMatch(wall.data.html, /Who owes us|href="#business\?tool/);
  // a wall checks itself all day: one line an hour, not one a look
  await ask("uw", "GET", `?business=${encodeURIComponent(`page=${made.data.id}&wall=1`)}`);
  assert.deepEqual(db.store.access_log.filter((l) => l.what === "page" && l.user_id === "uw").map((l) => l.key), ["Shop floor"]);
  assert.equal((await ask("uw", "POST", { page: { do: "off", id: made.data.id } })).status, 403);
  const off = await ask("ua", "POST", { page: { do: "off", id: made.data.id } });
  assert.match(off.data.view.pages.built, /Put it back/);
  assert.match((await ask("uw", "GET", `?business=${encodeURIComponent(`page=${made.data.id}&wall=1`)}`)).data.html, /isn(&#39;|')t here any more/);
  assert.equal((await ask("ua", "POST", { page: { do: "back", id: made.data.id } })).status, 200);
  assert.deepEqual((await store.recent(A)).map((l) => l.what).filter((x) => x.startsWith("page")).sort(), ["page_back", "page_kept", "page_off"]);
});

test("the owner and a manager who sees everything make pages; nobody else, and nobody before signing in", () => {
  const url = "https://www.hubricon.com/api/owner", ask = { page: { do: "look", form: FLOOR } };
  for (const [role, may] of [["owner", true], ["manager", true], ["sales", false], ["warehouse", false]]) assert.equal(mayAsk(SEAT[role], "POST", url, ask), may, role);
  assert.ok(!mayInSitting("POST", url, ask));
  assert.match(businessScreen(world(), businessParams("pages=1"), { seat: SEAT.sales }), /Your role doesn(&#39;|')t include/);
});

test("an empty page says why: what was on it is out of Hubris, or can't be worked out, never that nothing was put on it", () => {
  const { inputs, id } = keep(world(), { ...FLOOR, parts: [part("Presses down", "rows")] }), said = (own) => pageScreen(seenPage({ ...inputs, own }, id, ctx()), { ...H, wall: true }).replace(/<[^>]+>/g, " ");
  assert.match(said([]), /Presses down was taken out of Hubris, so this page shows nothing\./);
  assert.match(said([{ ...DOWN, tool: { ...DOWN.tool, of: "nothing we know", blocks: "gone" } }]), /Presses down can&#39;t be worked out on your files as they are now, so this page shows nothing\. Open it on Hubris to see why\./);
});
