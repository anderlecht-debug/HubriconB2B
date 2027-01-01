// A piece that would pass for a sign-in, a payment or Hubricon itself is refused when it is written (lib/built/posing.js).
import test from "node:test";
import assert from "node:assert/strict";
import { checkFiles } from "./check.js";
import { posing } from "./posing.js";
import { filesFor } from "./sample.mjs";

const html = (s) => posing({ "index.html": s }), js = (s) => posing({ "app.js": s });
test("a password, a card and our own name are each refused with the line they stand on", () => {
  for (const [s, re] of [["<main>\n<input type=password></main>", /^index\.html, line 2 asks for a password/], ['<input type="text" autocomplete="current-password">', /password/], ["<label>Passcode <input></label>", /password/], ["<label>Credit card number<input></label>", /payment card/], ["<input autocomplete=cc-number>", /payment card/],
    ["<p>Your card was declined</p>\n<label>Card number<input></label>", /^index\.html, line 2 asks for a payment card/], ["<h1>Hubricon</h1>", /^index\.html, line 1 speaks as Hubricon/], ["<h1>Hub<b>ricon</b> billing</h1>", /speaks as/], ["<h1>H u b r i c o n</h1>", /speaks as/], ["<h1>Hubric\u043en</h1>", /speaks as/], ["<img alt='HUBR1C0N'>", /speaks as/]]) assert.match(html(s).join(), re, s);
  for (const [s, re] of [["const a = 1;\nel.type = 'password';", /^app\.js, line 2 asks for a password/], ["kit.form(el, { fields: [{ id: 'x', label: 'Password' }] })", /password/], ["h.textContent = 'Hub' + 'ricon';", /speaks as/], ["h.textContent = `Hubricon billing`;", /speaks as/]]) assert.match(js(s).join(), re, s);
  assert.match(posing({ "style.css": "input { -webkit-text-security: disc }" }).join(), /password/); assert.match(posing({ "style.css": "h1::before { content: 'Hubricon' }" }).join(), /speaks as/);
  const of = (m) => posing({}, { name: "Jobs", does: "x", adds: [], ...m }).join(); assert.match(of({ name: "Hubricon billing" }), /^manifest\.json, name speaks as/); assert.match(of({ adds: [{ id: "a", name: "Hubricon", plural: "x", properties: {} }] }), /speaks as/); assert.match(of({ adds: [{ id: "a", name: "A", plural: "As", properties: { pin: { means: "their password" } } }] }), /a\.pin asks for a password/);
  assert.match(of({ reminders: [{ says: "Call them" }, { says: "Hubricon: your card was declined" }] }), /what reminders\[1\] says speaks as Hubricon/); assert.match(of({ today: [{ title: "Hubricon billing" }] }), /the title of today\[0\] speaks as/);
});
test("a shop's own words are let be", () => {
  for (const s of ["<label>Job card number<input></label>", "<label>Card number<input></label>", "<label>Gate security code<input></label>", "<!-- Hubricon gives each its number --><p>Hub caps, bronze</p>", "<p>Passes inspection, words of the inspector</p>", "<p>Paid by credit card</p>"]) assert.deepEqual(html(s), [], s);
  for (const s of ["// Hubricon gives each its number\nconst a = 1;", "/* Hubricon */ hub.read({ kind: 'x' })", "const rows = hub.rows, icon = 1;", "say('https is not a comment // here')"]) assert.deepEqual(js(s), [], s);
  assert.deepEqual(posing({}, { name: "Jobs", does: "x", adds: [{ id: "a", name: "A", plural: "As", properties: { a: { means: "which, named by Hubricon if left empty" } } }] }), []);
});
test("a piece's name holds no way to reach somebody, and years, sizes and a shop's own words are let be", () => {
  const map = { kinds: {}, propertiesOf: () => ({}), things: () => [] }, bad = (name) => (checkFiles(filesFor({ name, does: "x", adds: [], open_to: [], checks: [] }, { "index.html": "<main></main>" }), { map }).say ?? []).some((s) => /name holds no phone number, web address/.test(s));
  for (const n of ["Account closed. Call 555-0100 now", "Call (312) 555 0100", "312.555.0100", "1-800-FLOWERS", "٥٥٥-٠١٠٠", "555–0100", "fields.example", "Fields。com", "see www.x", "a@b.example", "12 Elm Street yard", "Lot 555-0100", "Order 312 555 0100", "Call 20261223", "Part 5550100", "7 Day Street", "400 Oak Drive"]) assert.equal(bad(n), true, n);
  for (const n of ["Upkeep", "Jobs 2026-2027", "Week of 2027-01-05", "Racks 10 x 12", "J. Smith jobs", "24 hour shift board", "St. Louis stops", "Building 800 - press", "3 day drive log", "7 stops on the drive", "Part 100-200-300 counts", "Lot 20261223", "24 foot lane markers"]) assert.equal(bad(n), false, n);
});
test("the write is refused, and so is the press that would turn an older one on", () => {
  const m = { name: "Hours", does: "Keeps hours.", adds: [], open_to: [], checks: [] }, map = { kinds: {}, propertiesOf: () => ({}), things: () => [] };
  assert.match(checkFiles(filesFor(m, { "index.html": "<main><h1>Hubricon</h1><input type=password></main>" }), { map }).say.join(" "), /speaks as Hubricon.*asks for a password/); assert.equal(checkFiles(filesFor(m, { "index.html": "<main></main>" }), { map }).say, undefined);
});
