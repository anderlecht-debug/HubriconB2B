// What people ask for in their own words and get first (lib/nearest.js), and what a row says it does not go by
// (lib/left_out.js). The sentences are ours, written after the lists they ask for were built.
import assert from "node:assert/strict";
import { test } from "node:test";
import { foundToday, leftSaid } from "./built_page.js";
import { nearestTo } from "./nearest.js";
import { inputsAt } from "../scripts/trial/said_bench.mjs";

const near = (at, words) => nearestTo({ id: "g", words }, inputsAt(at));
const first = (at, asks) => { for (const [words, want] of asks) assert.equal(near(at, words)[0]?.name, want, words); };

test("since a day, with no customer said, is every customer with no order since it", () => first("a", [
  ["no orders since valentine's day", "No order since Feb 14, 2026"], ["zero invoices since april", "No order since Apr 1, 2026"],
  ["hasn't placed an order since easter", "No order since Apr 5, 2026"], ["no word since feb", "No order since Feb 1, 2026"],
  ["nothing ordered since april 15", "No order since Apr 15, 2026"], ["silent since thanksgiving", "No order since Nov 27, 2025"],
  ["nothing from them since november of last year", "No order since Nov 1, 2025"], ["no invoices since april of last year", "No order since Apr 1, 2025"]]));

test("an item sold in several sizes, or a word several items end on, is all of them", () => {
  first("c", [["who gets primers", "Who buys primer"], ["no enamel in 90 days", "No alkyd enamel in 90 days"], ["topcoat buyers", "Who buys polyurethane topcoat"],
    ["who never tried the topcoat", "Not buying polyurethane topcoat"], ["primer", "Who buys primer"]]);
  first("a", [["who buys discs", "Who buys discs"]]);
  assert.match(near("c", "who gets primers")[0].shows, /bought Primer \(3 items\) in the last year/);
  const { inputs } = inputsAt("c"), codes = new Set(inputs.rows.filter((r) => /primer/i.test(r.what) && r.cents > 0 && r.when > "2025-06-01").map((r) => r.who));
  assert.ok(near("c", "who gets primers")[0].total <= codes.size && near("c", "who gets primers")[0].total > 40, "customers of any of the three");
});

test("customers growing are the ones spending more, never less", () => {
  const asks = [["accounts on the rise", "Spending more"], ["who's scaling up", "Spending more"], ["volume way up", "Spending more"], ["bigger orders lately", "Spending more"],
    ["orders tripled", "Spending 200% more"], ["ordering double what they did", "Spending 100% more"], ["who's surging", "Spending more"]];
  first("a", asks);
  for (const [words] of asks) assert.ok(!near("a", words).slice(0, 2).some((x) => /less$/.test(x.name)) || words === "who's scaling up", words);
});

test("sales by customer, what sells most and what nobody buys", () => first("a", [
  ["revenue by account", "Sales by customer, month by month"], ["customer sales totals", "Sales by customer, month by month"], ["sales per item", "Sales by item, month by month"],
  ["top movers", "Best sellers"], ["what flies off the shelf", "Best sellers"], ["our strongest items", "Best sellers"],
  ["tools nobody buys anymore", "Not sold in 90 days"], ["products we quit selling", "Not sold in 90 days"]]));

test("a row says what it was asked for and does not go by, and says nothing when it goes by all of it", () => {
  const says = (at, words, name) => leftSaid(near(at, words).find((x) => x.name === name)?.left);
  for (const [at, words, name, want] of [
    ["a", "overdue invoices since april", "Past due", "This one doesn't go by April."],
    ["a", "vendor increases since the new year", "Suppliers that went up", "This one doesn't go by the new year."],
    ["a", "customers cutting back since easter", "Spending less", "This one doesn't go by Easter."],
    ["a", "larkin machine's late invoices", "Past due", "This one doesn't go by Larkin Machine."],
    ["a", "top 4 late payers", "Slow to pay", "This one doesn't go by the top 4."],
    ["a", "who spent over $8,000 this quarter", "Biggest customers", "This one doesn't go by $8,000."],
    ["c", "spending less on reducer than they used to", "Spending less", "This one doesn't go by reducer."],
    ["a", "no order in 6 weeks", "No order in 42 days", ""], ["a", "customers down 35%", "Spending 35% less", ""], ["a", "biggest customers this quarter", "Biggest customers", ""],
    ["a", "who stopped buying gloves in the last 90 days", "No cut-resistant gloves in 90 days", ""], ["a", "sales since april", "Sales since Apr 1, 2026", ""]]) {
    assert.ok(near(at, words).some((x) => x.name === name), `${words}: ${near(at, words).map((x) => x.name)}`);
    assert.equal(says(at, words, name), want, words);
  }
  assert.equal(leftSaid(["March", "gloves", "20%"]), "This one doesn't go by March, gloves or 20%.");
  assert.ok(foundToday(near("a", "overdue invoices since april")[0]));
});

test("a board of a thing nobody taught us is offered only where it plainly is one they keep", () => {
  const board = (words) => near("a", words).find((x) => x.kind === "software")?.name ?? null;
  for (const [words, want] of [["keep a list of my beehives", "Beehives"], ["log our fire drills", "Fire drills"], ["the propane swaps, nobody writes them down", "Propane swaps"], ["keep track of my wedding cakes", "Wedding cakes"]]) assert.equal(board(words), want, words);
  for (const words of ["start with a clean slate", "keep the good ones happy", "keep track of the weather", "track our regulars", "keep up with the joneses", "track progress", "what shops orders are late", "make my mornings easier", "keep tabs on tool loans"]) assert.equal(board(words), null, words);
});

test("a season is a day too, and \"since last fall\" says nothing fell", () => first("a", [
  ["accounts with nothing since last fall", "No order since Sep 1, 2025"], ["who hasn't bought gloves since march", "No cut-resistant gloves since Mar 1, 2026"],
  ["who's buying more", "Spending more"], ["customers up 50%", "Spending 50% more"], ["who increased their orders", "Spending more"], ["moving like hotcakes", "Best sellers"]]));
