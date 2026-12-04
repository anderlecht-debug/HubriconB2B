// The Audience (docs/build/SPEC.md section 10.6, task 7f-2), on Henderson Supply's made-up bookings: the
// path of stepping stones toward the tree, the soonest nearest and largest, today's on a darker strip
// tagged TODAY; the same bookings by day for two weeks beside it; a booking opened, moved or cancelled;
// "Add a booking"; and with nothing booked, no path and the one sentence. Only the owner's own bookings.
import { test } from "node:test";
import assert from "node:assert/strict";
import { PREFIX, build } from "../scripts/fixtures/henderson/make.mjs";
import { importBills, importInvoices } from "./importer.js";
import { readStatement } from "./bank.js";
import { handleArrival } from "./agent.js";
import { memoryStore, supabaseStore } from "./agent_store.js";
import { fakeDb } from "./checkout_fakes.mjs";
import { NEVER_SAY, ownerView } from "./owner.js";
import { BUYER, BUYER_TIMES, audienceView, buyerBookView, readBooking, readTypes } from "./owner_audience.js";
import { handleOwner } from "./owner_route.js";
import { ownerPage } from "./owner_page.js";
import { drawPath } from "./tree.js";

const { files, golden } = build();
const T0 = new Date(`${golden.fixed_day}T15:00:00Z`);
const DEC1 = new Date("2026-12-01T11:00:00Z");   // 5 AM in Dallas, before the first delivery
const setup = { ...JSON.parse(files[`${PREFIX}setup.json`]), business: "Henderson Supply", steps: { opened_at: T0.toISOString() } };
const A = "11111111-1111-4111-8111-111111111111", B = "22222222-2222-4222-8222-222222222222";
const made = JSON.parse(files[`${PREFIX}bookings.json`]).map((b, i) => ({ id: `bk_${i + 1}`, client_id: A, ...b, note: "", by: "owner", state: "booked" }));
const henderson = (bookings = made) => ({
  setup, bookings,
  invoices: { name: `${PREFIX}invoice-lines.csv`, rows: importInvoices(files[`${PREFIX}invoice-lines.csv`]).rows, at: T0.toISOString() },
  bills: { name: `${PREFIX}supplier-bills.csv`, rows: importBills(files[`${PREFIX}supplier-bills.csv`]).rows, at: T0.toISOString() },
  statement: { name: `${PREFIX}bank-statement.csv`, rows: readStatement(files[`${PREFIX}bank-statement.csv`]).rows, at: T0.toISOString() },
});
globalThis.fetch = () => { throw new Error("nothing here may reach the network"); };
const text = (html) => html.replace(/<svg[\s\S]*?<\/svg>/g, " ").replace(/<[^>]+>/g, " ").replace(/&#39;/g, "'").replace(/&amp;/g, "&").replace(/&quot;/g, '"');

async function read(bookings) {
  const store = memoryStore({ clients: { [A]: henderson(bookings) } });
  await handleArrival({ store, clientId: A, kind: "file", now: T0 });
  return store;
}
const viewAt = async (store, now) => ownerView({ inputs: await store.inputs(A), calls: await store.calls(A), record: await store.record(A), log: await store.recent(A), bookings: await store.bookings(A), owner: { name: "Dale" }, now });

test("the bookings ahead for two weeks, soonest first, today's marked, each with its day, time, type and account", () => {
  const extra = [
    { id: "past", date: "2026-11-28", time: "08:00", type: "Delivery", account: "Acme Foods", state: "booked" },
    { id: "off", date: "2026-12-02", time: "09:00", type: "Pickup", account: "Knox Street Café", state: "cancelled" },
    { id: "late", date: "2026-12-20", time: "09:00", type: "Pickup", account: "Knox Street Café", state: "booked" },
  ];
  const a = audienceView({ bookings: [...made, ...extra], setup, accounts: ["Joe's Diner", "Acme Foods", "Acme Foods"], now: DEC1 });
  assert.equal(a.today, "2026-12-01", "the owner's day in Dallas, not the server's");
  assert.deepEqual(a.stones.map((s) => s.id), ["bk_1", "bk_2", "bk_3"], "past, cancelled and later than two weeks are left off");
  const [first] = a.stones;
  assert.deepEqual([first.day, first.when, first.tag, first.today], ["Tue, Dec 1", "6:30 AM", "DELIVERY · JOE'S DINER", true]);
  assert.deepEqual(a.days.map((d) => d.day), ["Today, Dec 1", "Wednesday, Dec 2", "Thursday, Dec 3"]);
  assert.equal(a.line, null);
  assert.deepEqual(a.accounts, ["Acme Foods", "Joe's Diner"]);
  assert.deepEqual(a.types, ["Delivery", "Pickup"], "a setup that names no types offers deliveries and pickups");
  assert.equal(audienceView({ bookings: [], setup, now: DEC1 }).line, "Nothing booked. Buyers book from their ordering link.");
  assert.equal(audienceView({ bookings: [extra[2]], setup, now: DEC1 }).line, "Nothing booked in the next two weeks. The next is pickup for Knox Street Café, Sun, Dec 20 at 9:00 AM.");
});

test("the path: a stone a booking, the soonest the largest, today's on a strip tagged TODAY, the same every time", () => {
  const a = audienceView({ bookings: made, setup, now: DEC1 });
  const svg = drawPath(a.stones, { width: 720 });
  assert.equal(svg, drawPath(a.stones, { width: 720 }));
  assert.equal((svg.match(/class="au-stone"/g) ?? []).length, 3);
  const size = (id) => Number(new RegExp(`data-booking="${id}"[^]*?font-size="([\\d.]+)"`).exec(svg)[1]);
  assert.ok(size("bk_1") > size("bk_2") && size("bk_2") > size("bk_3"), "the soonest is drawn nearest and largest");
  assert.ok(svg.includes(`data-booking="bk_1" data-today tabindex="0" role="button" aria-label="Tue, Dec 1, 6:30 AM: Delivery for Joe's Diner"`));
  assert.match(svg, /class="au-strip"/);
  assert.match(svg, />TODAY</);
  const tomorrow = drawPath(audienceView({ bookings: made, setup, now: new Date("2026-11-30T15:00:00Z") }).stones, { width: 720 });
  assert.doesNotMatch(tomorrow, /au-strip|TODAY/, "no strip on a day with nothing booked");
});

test("the room: the path beside the list, a card for each booking, Add a booking; with nothing booked, no path and one sentence", async () => {
  const v = await viewAt(await read(), DEC1);
  const page = ownerPage(v, { room: "audience", width: 1120 });
  assert.ok(page.includes('class="ow-room is-here" href="#audience"'));
  assert.ok(page.includes('<figure class="au-path">'));
  assert.equal((page.match(/data-booking-card="/g) ?? []).length, 3);
  assert.equal((page.match(/data-booking-open="/g) ?? []).length, 3);
  assert.ok(page.includes(">Add a booking<") && page.includes('<form class="au-add" data-booking-add hidden>'));
  assert.ok(page.includes('<option value="Acme Foods">'), "the owner's accounts are offered by name");
  assert.ok(page.includes('name="date" value="2026-12-01" min="2026-12-01"'));
  assert.doesNotMatch(text(page), NEVER_SAY, text(page).match(NEVER_SAY)?.[0]);
  assert.doesNotMatch(text(page), /!/);
  assert.equal(v.tree.stones.length, 3, "Home's tree draws the same bookings as stones on its path");
  const none = ownerPage(await viewAt(await read([]), DEC1), { room: "audience", width: 1120 });
  assert.ok(!none.includes("au-path"));
  assert.ok(none.includes("Nothing booked. Buyers book from their ordering link."));
});

test("a booking is read the way an owner types it, or told the one thing to fix", () => {
  const o = { today: "2026-12-01", types: ["Delivery", "Pickup"] };
  assert.deepEqual(readBooking({ date: "2026-12-04", time: "07:30", type: "delivery", account: "  Joe's   Diner ", note: " Back door " }, o).booking,
    { date: "2026-12-04", time: "07:30", type: "Delivery", account: "Joe's Diner", note: "Back door" });
  assert.equal(readBooking({ date: "2026-11-30", time: "07:30", type: "Delivery", account: "X" }, o).say, "Pick a day from today on.");
  assert.equal(readBooking({ date: "2026-02-30", time: "07:30", type: "Delivery", account: "X" }, o).say, "Pick a day for it.");
  assert.equal(readBooking({ date: "2028-01-01", time: "07:30", type: "Delivery", account: "X" }, o).say, "Pick a day within the next year.");
  assert.equal(readBooking({ date: "2026-12-04", time: "7:30", type: "Delivery", account: "X" }, o).say, "Pick a time, like 7:00 AM.");
  assert.equal(readBooking({ date: "2026-12-04", time: "07:30", type: "Tasting", account: "X" }, o).say, "Pick one of your booking types.");
  assert.equal(readBooking({ date: "2026-12-04", time: "07:30", type: "Pickup", account: " " }, o).say, "Say who it's for.");
  assert.deepEqual(readTypes(["tasting", "Delivery", "Tasting", " Ice delivery "]).types, ["Tasting", "Delivery", "Ice delivery"]);
  assert.equal(readTypes([]).say, "Pick at least one booking type.");
  assert.equal(readTypes(Array.from({ length: 9 }, (_, i) => `T${i}`)).say, "Keep it to eight booking types.");
});

// ── the route ──
const ENV = { SUPABASE_URL: "https://x.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "service" };
const db = () => fakeDb({
  clients: [{ id: A, company_name: "Henderson Supply", contact_name: "Dale Henderson" }, { id: B, company_name: "Other Foods", contact_name: "Pat" }],
  client_users: [{ user_id: "ua", client_id: A }, { user_id: "ub", client_id: B }],
}, { sessions: { "tok-a": { id: "ua" }, "tok-b": { id: "ub" } } });
const post = (deps, token, body) => handleOwner(new Request("https://www.hubricon.com/api/owner", {
  method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify(body),
}), deps);

test("the route: a booking added, moved and cancelled, each in the log; another owner can touch none of them", async () => {
  const store = await read();
  store.inputsOf[B] = henderson([]);
  const deps = { env: ENV, db: db(), makeStore: () => store, now: () => DEC1 };
  const add = await post(deps, "tok-a", { booking: { do: "add", account: "Knox Street Café", type: "Pickup", date: "2026-12-04", time: "15:00", note: "Two cases" } });
  assert.equal(add.status, 200);
  const added = await add.json();
  assert.equal(added.said, "Booked: pickup for Knox Street Café, Fri, Dec 4 at 3:00 PM.");
  const knox = added.view.audience.stones.find((s) => s.account === "Knox Street Café");
  assert.deepEqual([knox.note, knox.by], ["Two cases", "owner"]);
  assert.equal((await post(deps, "tok-a", { booking: { do: "add", account: "Knox", type: "Tasting", date: "2026-12-04", time: "15:00" } })).status, 422);
  // another owner cannot move or cancel it
  assert.equal((await post(deps, "tok-b", { booking: { do: "cancel", id: knox.id } })).status, 404);
  assert.equal((await post(deps, "tok-b", { booking: { do: "move", id: knox.id, date: "2026-12-05", time: "09:00" } })).status, 404);
  const moved = await (await post(deps, "tok-a", { booking: { do: "move", id: knox.id, date: "2026-12-05", time: "09:00" } })).json();
  assert.equal(moved.said, "Moved: pickup for Knox Street Café, now Sat, Dec 5 at 9:00 AM. Let Knox Street Café know.");
  const cancelled = await (await post(deps, "tok-a", { booking: { do: "cancel", id: knox.id } })).json();
  assert.match(cancelled.said, /^Cancelled: pickup for Knox Street Café, Sat, Dec 5\./);
  assert.ok(!cancelled.view.audience.stones.some((s) => s.id === knox.id));
  assert.equal((await post(deps, "tok-a", { booking: { do: "cancel", id: knox.id } })).status, 409);
  assert.deepEqual(store.logs.filter((l) => l.what.startsWith("booking_")).map((l) => [l.client_id, l.what]),
    [[A, "booking_added"], [A, "booking_moved"], [A, "booking_cancelled"]]);
  assert.deepEqual(await store.bookings(B), [], "nothing reached the other business");
  // what buyers can book is saved in setup, and Add a booking follows it
  const types = await (await post(deps, "tok-a", { bookingTypes: ["Delivery", "Tasting"] })).json();
  assert.deepEqual(types.view.audience.types, ["Delivery", "Tasting"]);
  assert.equal((await post(deps, "tok-a", { booking: { do: "add", account: "Knox", type: "Tasting", date: "2026-12-04", time: "15:00" } })).status, 200);
  assert.equal((await post(deps, "tok-a", { bookingTypes: [] })).status, 422);
});

test("the Supabase store keeps each client's bookings apart", async () => {
  const d = fakeDb({ owner_bookings: [] });
  const s = supabaseStore(d);
  const b = { id: "bk_x", client_id: "c1", date: "2026-12-04", time: "07:30", type: "Delivery", account: "Joe's Diner", note: "", by: "owner", state: "booked", made_at: "2026-12-01T11:00:00Z", updated_at: "2026-12-01T11:00:00Z" };
  await s.putBooking(b);
  await s.putBooking({ ...b, state: "cancelled", updated_at: "2026-12-02T11:00:00Z" });
  assert.equal(d.store.owner_bookings.length, 1);
  assert.equal(d.store.owner_bookings[0].note, null, "an empty note is kept as none");
  assert.deepEqual((await s.bookings("c1")).map((x) => [x.id, x.date, x.time, x.state]), [["bk_x", "2026-12-04", "07:30", "cancelled"]]);
  assert.deepEqual(await s.bookings("c2"), []);
});

test("what a buyer can book (task 15a): the owner's own types, deliveries on delivery days, the rest Monday to Friday, two weeks from the cut-off", () => {
  const own = { ...setup, booking_types: ["Delivery", "Tasting", "Equipment demo"] };
  const v = buyerBookView({ bookings: made, setup: own, account: "Joe's Diner", now: DEC1 });
  assert.deepEqual(v.types.map((t) => t.type), ["Delivery", "Tasting", "Equipment demo"]);
  // Tuesday 5 AM in Dallas, before the cut-off: from Wednesday to two weeks out; Henderson delivers Mondays and Thursdays
  assert.deepEqual(v.types[0].days.map((d) => d.date), ["2026-12-03", "2026-12-07", "2026-12-10", "2026-12-14"]);
  assert.deepEqual(v.types[1].days.map((d) => d.date), ["2026-12-02", "2026-12-03", "2026-12-04", "2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-14", "2026-12-15"]);
  assert.equal(BUYER_TIMES.length, 21);
  assert.deepEqual([...v.taken].sort(), ["2026-12-02 07:00", "2026-12-03 10:00"], "today's booking is outside the window; the others close their slots");
  assert.deepEqual(v.mine.map((m) => [m.type, m.words]), [["Delivery", "Tuesday 1 December at 6:30 AM"]], "Joe's own, the owner's for it too, from today");
  assert.ok(!JSON.stringify(v).includes("Acme") && !JSON.stringify(v).includes("Bishop"), "never another account's");
  // a business with no delivery days set delivers Monday to Friday; a day with every time taken is not offered
  const full = BUYER_TIMES.map((time, i) => ({ id: `f${i}`, date: "2026-12-02", time, type: "Pickup", account: "Acme Foods", by: "owner", state: "booked" }));
  const plain = buyerBookView({ bookings: full, setup: { time_zone: "America/Chicago" }, account: "Joe's Diner", now: DEC1 });
  assert.deepEqual(plain.types[0].days.slice(0, 3).map((d) => d.date), ["2026-12-03", "2026-12-04", "2026-12-07"]);
  // four of the account's own bookings ahead, and no more
  const four = ["2026-12-03", "2026-12-04", "2026-12-07", "2026-12-08"].map((date, i) => ({ id: `j${i}`, date, time: "09:00", type: "Pickup", account: "Joe's Diner", by: "buyer", state: "booked" }));
  assert.equal(BUYER.ahead, 4);
  assert.equal(buyerBookView({ bookings: four, setup, account: "Joe's Diner", now: DEC1 }).full, true);
  assert.equal(buyerBookView({ bookings: four.slice(1), setup, account: "Joe's Diner", now: DEC1 }).full, false);
});

test("four stones close together: no stone's day and time runs into another's (a buyer's booking made it four)", () => {
  const joes = { id: "bk_buyer", date: "2026-12-03", time: "07:30", type: "Delivery", account: "Joe's Diner", note: "", by: "buyer", state: "booked" };
  for (const [width, height, phone] of [[717, 440, false], [366, 340, true]]) {
    const svg = drawPath(audienceView({ bookings: [...made, joes], setup, now: DEC1 }).stones, { width, height, phone });
    // each label's box, from its day line and its tag line, measured the rough way a reader's eye would
    const boxes = [...svg.matchAll(/<text class="au-day" x="([\d.-]+)" y="([\d.-]+)" text-anchor="(\w+)" font-size="([\d.]+)">([^<]+)<\/text><text class="au-tag" [^>]*font-size="([\d.]+)">([^<]+)</g)]
      .map(([, x, y, a, dp, day, tp, tag]) => {
        const w = Math.max(day.replace(/&[^;]+;/g, "x").length * dp * 0.45, tag.replace(/&[^;]+;/g, "x").length * tp * 0.65);
        const x0 = a === "start" ? +x : a === "end" ? x - w : x - w / 2;
        return [x0, y - dp, x0 + w, +y + +tp + 5];
      });
    assert.equal(boxes.length, 4);
    for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) {
      const [a, b] = [boxes[i], boxes[j]];
      assert.ok(!(a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]), `labels ${i} and ${j} overlap at ${width}px`);
    }
  }
});
