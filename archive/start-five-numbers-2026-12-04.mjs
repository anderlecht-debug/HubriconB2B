// Retired 2026-12-04 (task 10 fix): the code of /start's "No file handy? Type five numbers." panel, from
// assets/start.js, and the test that held the panel, from scripts/start-page.test.mjs. Kept as they were and
// not run: the name keeps `node --test` from picking it up, and nothing imports it. The panel's HTML is
// archive/start-five-numbers-2026-12-04.html. lib/start.js keeps pricesModel, readPrices and pricesCsv: the
// connector's size_a_raise (lib/mcp/maths.js) and /intake's price list still use them. See README.md.

// ------------------------------------------------------------------------- from assets/start.js --
let pricesM = null;          // the typed numbers, sized
const pricesZone = $("prices-zone");
const PRICES_HEAD = $("prices-h").textContent;

// in place(): the drop zone and the five-numbers form sit on the first screen while it shows, else under the numbers
  const formSlot = first ? "arrive-prices" : "numbers-prices";
  if (pricesZone.parentElement.id !== formSlot) $(formSlot).append(pricesZone);
  $("prices-h").textContent = first ? PRICES_HEAD : "Your prices: type five numbers.";

// ------------------------------------------------------------ the five numbers --
function readForm() {
  const jobs = [];
  for (let i = 1; i <= start.MAX_JOBS; i++) jobs.push({ name: $(`job-${i}`).value, price: $(`price-${i}`).value, perMonth: $(`count-${i}`).value });
  return { jobs, share: $("share").value };
}
function fillForm(input) {
  (input?.jobs || []).slice(0, start.MAX_JOBS).forEach((j, i) => {
    $(`job-${i + 1}`).value = j.name ?? "";
    $(`price-${i + 1}`).value = j.price ?? "";
    $(`count-${i + 1}`).value = j.perMonth ?? "";
  });
  $("share").value = input?.share ?? "";
  if ((input?.jobs || []).slice(2).some((j) => j.price || j.perMonth || j.name)) { $("more-jobs").hidden = false; $("add-job").hidden = true; }
}

pricesZone.addEventListener("input", () => {
  const had = Boolean(pricesM);
  draw();
  if (Boolean(pricesM) !== had && view !== "numbers") show(view);
});
$("add-job").addEventListener("click", () => { $("more-jobs").hidden = false; $("add-job").hidden = true; $("job-3").focus(); });


// in draw()
  pricesM = start.pricesModel(readForm());
  const head = bankM ? bankM.headline : invM ? invM.headline : model ? model.headline : start.HEADLINES.prices;
  // the money word in the five numbers' headline is the copy's one blue word
  $("numbers-head").innerHTML = head === start.HEADLINES.prices ? esc(head).replace(/ keep\.$/, ' <span class="money">keep</span>.') : esc(head);
  $("numbers-line").textContent = bankM ? start.LINES.bank : invM ? start.LINES.invoices : model ? start.LINES.store : start.LINES.prices;
  // the typed numbers
  $("prices").hidden = !pricesM;
  $("prices-live").textContent = pricesM ? `${pricesM.revenueLine} ${pricesM.raiseLine}` : "";
  if (pricesM) {
    $("prices-revenue").textContent = pricesM.revenueLine;
    $("prices-raise").textContent = pricesM.raiseLine;
    $("prices-facts").innerHTML = facts(pricesM.facts);
    $("prices-table").innerHTML = table(pricesM.table.head, pricesM.table.rows);
    $("prices-note").textContent = pricesM.note;
  }

  const calls = start.firstMoves({ bank: bankM, prices: pricesM, invoices: invM });

// after payment: the typed numbers carried to the upload as a price list
  const TYPE = { shopify_products: "shopify_products", shopify_orders: "shopify_orders", bank_statement: "bank_statement", price_list: "price_list", invoices: "invoices" };
      [TYPE.price_list, "3. Your five numbers, optional", "Typed on this page."],
        prices: rec?.prices ? start.pricesModel(rec.prices) : null,
      if (rec?.prices && start.readPrices(rec.prices).jobs.length) carried[TYPE.price_list] = { name: "five-numbers.csv", blob: csv(start.pricesCsv(rec.prices)), period: { period_start: today() } };
    if (carried[type]) return type === TYPE.price_list ? "Here from this page. Not sent yet." : "Here from your reading. Not sent yet.";

// ---------------------------------------------------------- from scripts/start-page.test.mjs --
test("the five numbers: two jobs with their prices and counts, the parts-and-labor share, up to five jobs", () => {
  const form = band("arrive").body.match(/id="prices-zone"[\s\S]*?id="prices-live"[^>]*><\/p>/)[0];
  assert.match(form, /<h3 id="prices-h">No file handy\? Type five numbers\.<\/h3>/);
  assert.match(form, /Your numbers appear as you type\./);
  for (const label of ["Your most common job, and its price.", "How many of those a month.", "Your next most common job, and its price.",
    "Parts and labor, as a share of the price."]) assert.ok(form.includes(label), label);
  assert.match(form, /A rough guess is fine\./);
  for (let i = 1; i <= start.MAX_JOBS; i++) for (const id of [`job-${i}`, `price-${i}`, `count-${i}`]) assert.match(form, new RegExp(`id="${id}"`));
  assert.match(form, /<div class="yours-fields" id="more-jobs" hidden>/, "jobs 3 to 5 wait behind one link");
  assert.match(form, /<button class="link-btn" id="add-job" type="button">Add another job<\/button>/);
  // nothing is sent: no <form> around the five numbers, so no submit can carry a typed number anywhere;
  // the page's one form is the walk-through's booking, in the found band
  assert.doesNotMatch(band("arrive").body, /<form\b/);
  assert.deepEqual([...page.matchAll(/<form\b[^>]*\bid="([^"]+)"/g)].map(([, id]) => id), ["found-meet"]);
  assert.equal((page.match(/<form\b/g) || []).length, 1);
  assert.match(beforePay, /pricesZone\.addEventListener\("input"/, "the numbers appear as they are typed");
});

// ------------------------------------------------------------------------------ from lib/start.js --
// HEADLINES.prices and LINES.prices, the five numbers' headline and line on State B
  prices: "Here's what a raise would keep.",
  prices: "Every figure below is from the numbers you typed, read in this browser.",
// firstMoves' price call when only a bank statement was read
      text: "Your prices. The call: a raise sized with a range. Type five numbers below to size it." });
