#!/usr/bin/env node
/**
 * The ear's bench (docs/build/PROVING.md, "The ear"): what Hubris takes an owner's sentence to mean (lib/ear.js), set
 * beside what was meant, through the same path a gap said in the app takes (lib/own_propose.js proposeForGaps).
 *
 * Two sets. `taught` is what the ear learned from or was looked at while it was built: it shows only that nothing was
 * lost. `kept` was written apart from the ear and is read only to measure it. Every sentence is invented, and the kept
 * ones and the lessons were written by the same AI model, so the shares say how the ear does on these, not how owners
 * talk. Owners' own sentences replace them once there are owners who agree to it.
 *
 *   node scripts/trial/ear.mjs             both sets: right, another thing, nothing (about 5 seconds)
 *   node scripts/trial/ear.mjs --misses    each miss in the taught set, by its sentence
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { World } from "./world.mjs";
import { COMPANIES } from "./companies.mjs";
import { importInvoices } from "../../lib/importer.js";
import { importBills } from "../../lib/bill_import.js";
import { proposeForGaps } from "../../lib/own_propose.js";
import { nearestTo } from "../../lib/nearest.js";

/** What was meant, then the sentences. a: said at the wholesaler (Ashgrove); c: at the maker (Corvale). */
export const TAUGHT = [
  ["quiet", "a", "I keep a spreadsheet of who hasn't ordered lately"],
  ["quiet", "c", "Our batch software tracks what we make, not who has stopped buying it."],
  ["quiet", "a", "Customers drift off and nobody notices for months."],
  ["quiet", "a", "I want to know when a regular hasn't placed an order in longer than normal."],
  ["late", "a", "I chase late invoices by phone on Fridays"],
  ["late", "a", "Every week I print the aging report and call everyone who is past due."],
  ["late", "c", "Who owes me money right now?"],
  ["slowpay", "c", "Two of my big accounts stretch me to sixty days and I only notice when cash gets tight. Who's paying late?"],
  ["slowpay", "a", "Some customers take forever to pay and I couldn't tell you which."],
  ["item", "a", "Tell me when a shop stops buying cutting fluid before they're gone for good."],
  ["item", "c", "Show me which fabricators have gone quiet on zinc primer."],
  ["item", "a", "Who used to buy welding wire from us and doesn't any more?"],
  ["never", "a", "Every machine shop I sell to uses carbide inserts. Which ones aren't buying them from me?"],
  ["never", "a", "Which customers have never bought gloves... I mean the cut-resistant gloves?"],
  ["stock", "a", "Every Monday I walk the shelves to see what to buy. Tell me what's about to run out."],
  ["stock", "a", "We find out we're out of something when a customer is standing at the counter."],
  ["material", "c", "We ran out of zinc dust in March and lost a week of production. Warn me before a material runs short."],
  ["supplier", "a", "Norden put fasteners up again and I only saw it when the bill came. Which suppliers went up on me, and on what?"],
  ["supplier", "a", "Vendor costs creep up and nobody catches it."],
  ["agreed", "a", "QuickBooks gives every customer the same price list, so the contract prices live in my head."],
  ["agreed", "c", "Sales keeps the price sheets in a shared folder and nobody knows which customer is on which year's sheet."],
  ["agreed", "a", "Some accounts are still paying prices from three years ago."],
  ["margin", "c", "Resin went up twice this year and our prices didn't move. Which products am I making less on now?"],
  ["margin", "a", "My costs go up and I forget to raise my prices."],
  ["less", "c", "Tell me when one of my top accounts orders half what they normally do."],
  ["less", "a", "I can't see who is ordering less than they used to."],
  ["opened", "c", "Which accounts did we open this year, and have they reordered?"],
  ["opened", "a", "How many new customers came back for a second order?"],
  ["biggest", "a", "Who are my twenty biggest accounts this quarter, and is each one up or down?"],
  ["biggest", "c", "I build a top ten customer report in Excel every month."],
  ["quotes", "a", "I send quotes out of Word and never find out which ones turned into orders."],
  ["quotes", "c", "Half our estimates just disappear and nobody follows up."],
  [null, "a", "My drivers write delivery changes on paper and I retype them every night."],
  [null, "a", "It's slow and the screens are confusing."],
  [null, "a", "I pay $499 a month for it"],
  [null, "c", "Safety data sheets go out by hand with every shipment."],
  [null, "a", "Payroll takes me all of Thursday."],
  [null, "c", "Scheduling the mixing tanks is on a whiteboard."],
  // from the first set kept aside: the rules were then written by someone who had written these, so they measure nothing
  ["quiet", "a", "Somebody quits ordering and I hear about it six months later from their buyer."],
  ["quiet", "c", "Which customers are overdue for an order?"],
  ["quiet", "a", "My reps should be calling accounts that have gone cold, but there's no list."],
  ["quiet", "c", "I'd like a heads up when a good customer goes silent."],
  ["quiet", "a", "We lose accounts and don't find out until year end."],
  ["late", "a", "Collections is me and a yellow legal pad."],
  ["late", "c", "I need to see every invoice that's past its due date."],
  ["late", "a", "My wife goes through unpaid invoices every Sunday night."],
  ["late", "c", "We don't know who's behind on their bill until month end."],
  ["slowpay", "a", "Which customers always pay after sixty days?"],
  ["slowpay", "c", "I'd love to know who my slowest payers are."],
  ["slowpay", "a", "Terms are net 30 but some of them take 60 or 70."],
  ["item", "a", "Let me know if anybody drops shop rags."],
  ["item", "c", "Who quit buying the clear sealer?"],
  ["item", "a", "Which shops haven't reordered flap discs in a while?"],
  ["never", "a", "Who buys hose from me but has never ordered quick couplers?"],
  ["never", "c", "Which of my accounts should be buying the floor coating kit and isn't?"],
  ["stock", "a", "I never know what to reorder until the bin is empty."],
  ["stock", "a", "Stockouts are killing us."],
  ["stock", "c", "Tell me what I'm going to run out of next week."],
  ["material", "c", "Running out of resin shuts the line down. I need warning."],
  ["material", "c", "Our raw materials are counted on a clipboard and we get caught short."],
  ["supplier", "a", "My suppliers sneak in price increases."],
  ["supplier", "c", "I want to catch it when a vendor bill comes in higher than last time."],
  ["supplier", "a", "Which of my vendors raised prices this year?"],
  ["agreed", "a", "Everybody has special pricing and it's all in a binder."],
  ["agreed", "c", "I think we have customers on old pricing but can't prove it."],
  ["agreed", "a", "Did the last price increase actually reach everyone?"],
  ["margin", "a", "I don't know which items I'm losing money on since costs jumped."],
  ["margin", "c", "Which products have the margin slipped on?"],
  ["less", "a", "Big accounts slowly shrink and we miss it."],
  ["less", "c", "Which of my best customers are down from last year?"],
  ["less", "a", "Flag anyone whose orders are getting smaller."],
  ["opened", "a", "I want to see how the new accounts are doing."],
  ["opened", "c", "Did the customers we signed this year ever order again?"],
  ["biggest", "a", "My accountant wants sales by customer, biggest first."],
  ["biggest", "c", "Who are our best customers?"],
  ["quotes", "a", "We quote all day and have no idea what our win rate is."],
  ["quotes", "c", "Nobody tracks which bids we won."],
  [null, "a", "I type every purchase order into the computer twice."],
  [null, "c", "The lab keeps batch records in three-ring binders."],
  [null, "a", "Our website is ten years old."],
  [null, "a", "Two people call in sick and nobody knows the routes."],
  [null, "c", "Labels get printed wrong at least once a week."],
  [null, "a", "Customers call all day asking where their order is."],
  [null, "a", "I want to stop paying for three different programs."],
  [null, "c", "It takes a day to work out what a custom color will cost us."],
  ["quiet", "a", "Hank at the front desk remembers who used to come in every week. When he retires that's gone."],
  ["quiet", "a", "If a customer skips their normal order I want somebody to pick up the phone."],
  ["quiet", "c", "We had a tank builder leave us and it took a quarter before anybody said anything."],
  ["quiet", "c", "Which customers are we about to lose?"],
  ["quiet", "a", "Who should I be calling this week?"],
  ["quiet", "a", "Give me a list of dormant accounts."],
  ["late", "a", "I spend half of Friday begging people to pay their bills."],
  ["late", "c", "Show me what's outstanding and how old it is."],
  ["late", "a", "Our bookkeeper keeps the overdue list in her notebook."],
  ["late", "c", "I'm tired of being the bank for my customers."],
  ["slowpay", "a", "Which accounts drag their feet on paying?"],
  ["slowpay", "c", "Who takes longer than their terms to pay us?"],
  ["slowpay", "a", "I'd like to put the slow ones on credit hold but I don't know who they are."],
  ["item", "a", "Did anyone switch away from our cut-off wheels?"],
  ["item", "c", "I want to know the minute a contractor stops ordering epoxy primer."],
  ["item", "a", "Who hasn't bought welding wire since summer?"],
  ["never", "a", "Lots of shops get gloves somewhere else. Who never bought cut-resistant gloves from us?"],
  ["never", "c", "Who could we sell the floor coating kit to that doesn't buy it yet?"],
  ["stock", "a", "My warehouse guy eyeballs it and half the time he's wrong. We keep running out."],
  ["stock", "a", "I'd like a reorder list every Monday morning."],
  ["stock", "c", "How many weeks of product do we have left on the floor?"],
  ["material", "c", "We get stuck waiting on pigment because nobody saw it was low."],
  ["material", "c", "Tell purchasing before we run low on titanium dioxide."],
  ["supplier", "a", "Halvard's prices went up twice and nobody told me."],
  ["supplier", "c", "What are my suppliers charging me now compared to last year?"],
  ["supplier", "a", "Every vendor sends a new price list and I can't keep up with what changed."],
  ["agreed", "a", "I gave a guy a deal in 2021 and he's still getting it."],
  ["agreed", "c", "Two customers buy the same drum and pay completely different prices."],
  ["agreed", "a", "My salesmen all quote different numbers and I can't see who's paying what."],
  ["margin", "a", "I have no idea what I actually make on each item."],
  ["margin", "c", "Xylene keeps climbing and I'm eating it."],
  ["margin", "a", "Our cost went up on hose and we're still selling it at the old number."],
  ["less", "c", "One of our distributors went from a truckload a month to a few pails."],
  ["less", "a", "Which customers are buying less than last year?"],
  ["less", "a", "Tell me when a big account starts tapering off."],
  ["opened", "a", "How many first-time buyers turned into regulars?"],
  ["opened", "c", "List every account we added since January."],
  ["biggest", "a", "I want a ranking of customers by revenue."],
  ["biggest", "c", "Which ten accounts make up most of our sales?"],
  ["quotes", "a", "I don't follow up on quotes the way I should."],
  ["quotes", "c", "How many of the jobs we price do we actually get?"],
  [null, "a", "The phones ring off the hook and orders get written on sticky notes."],
  [null, "c", "Every batch ticket is typed from scratch."],
  [null, "a", "I can't take a vacation because everything runs through me."],
  [null, "a", "We ship the wrong part about twice a week."],
  [null, "c", "Our formulas are in one guy's head."],
  [null, "a", "Truck maintenance is tracked on a calendar in the break room."],
  [null, "c", "I need to know which drums go on which truck."],
  [null, "a", "Entering the same order in two systems eats up my morning."],
  [null, "a", "I'd like to collect more reviews from customers."],
  [null, "c", "Getting paid time off approved is a mess of emails."],
];

/**
 * Written by an agent that had seen neither the ear, its lessons nor these files, in fifteen invented people's voices.
 * All are said at the wholesaler. Never move one into data/ear.json without replacing this set: a sentence the ear was
 * taught says nothing about how it hears.
 */
export const KEPT = JSON.parse(readFileSync(new URL("./ear_kept.json", import.meta.url), "utf8")).map(([meant, words]) => [meant, "a", words]);

/** What a built list is, in the bench's own words, whichever part it was built from. */
export function kindOf(own) {
  if (!own) return null;
  if (own.recipe) return { gone_quiet: "quiet", item_lapsed: "item", late_invoices: "late", prices_behind: "agreed", supplier_rises: "supplier", running_low: own.inputs?.materials ? "material" : "stock",
    never_bought: "never", biggest: "biggest", quotes: "quotes", margin_fell: "margin", slow_payers: "slowpay", ordering_less: "less", opened: "opened", cost_up_price_not: "margin" }[own.recipe] ?? "other";
  if (own.reading) return { slipping: "quiet", lapsed: "quiet", stale_prices: "margin", slow_payers: "slowpay", supplier_rises: "supplier", running_low: "stock", dropped: "dropped" }[own.reading] ?? "other";
  if (own.measure) return { days_past_usual: "quiet", days_since_order: "quiet", spend_change_pct: "less", days_to_pay: "slowpay", days_since_item: "item", item_fit_pct: "never", days_of_stock: "stock" }[own.measure] ?? "other";
  // "no welding wire since June 1" and "no order since June 1", read off what the list goes by
  if (own.tool?.where?.some((c) => /_since$/.test(c.property) && c.op === "=" && c.value === 0)) return "item";
  if (own.tool?.of === "customer" && own.tool.where?.length === 1 && own.tool.where[0].property === "last_order" && own.tool.where[0].op === "<") return "quiet";
  if (own.tool) return JSON.stringify(own.tool.blocks).includes("margin_pct") && own.name.startsWith("Margin") ? "margin" : "other";   // lib/own_asks.js
  // the two lists a number said out loud becomes a query for (lib/own_propose.js carrying)
  if (own.query) return own.query.where.some((w) => w.field === "margin_pct") ? "margin" : own.query.table === "accounts" && own.query.where.some((w) => w.field === "orders") ? "opened" : "other";
  return "other";
}

export function inputsOf(company, seed = 101) {
  const world = new World(company, { seed });
  world.advanceTo(-1);
  const f = world.files(0, "full"), rows = importInvoices(f.invoices).rows;
  return { inputs: { rows, bills: importBills(f.bills).rows, own: [] }, asOf: rows.reduce((m, r) => (r.when > m ? r.when : m), "") };
}

/** The same business with one quote logged in Hubris. With none, an ask about quotes is answered with software to keep them in, not an empty list. */
const logged = new Map();
export function withQuote({ inputs, asOf }) {
  if (!logged.has(inputs)) logged.set(inputs, { asOf, inputs: { ...inputs, setup: { ...inputs.setup, entered: { ...inputs.setup?.entered, quote: [{ quote: "Q-1", account: inputs.rows[0].who, what: "A first order", date: asOf, total_usd: 100, status: "open" }] } } } });
  return logged.get(inputs);
}

/** Each sentence as if said in the app: what was built from it, beside what was meant. */
export function hear(set, files) {
  return set.map(([meant, at, words], i) => {
    const { inputs, asOf } = withQuote(files[at]), p = proposeForGaps({ inputs, asOf, gaps: [{ id: `g${i}`, words }] })[0] ?? null;
    const got = p ? kindOf(p.own) : null;
    return { words, meant, got, near: p ? [] : nearestTo({ words }, { inputs, asOf }).filter((x) => x.own).map((x) => kindOf(x.own)), name: p?.name ?? null, guess: Boolean(p?.guess), as: got === meant ? "right" : got == null ? "nothing" : "another" };
  });
}
export const count = (rows) => ({ said: rows.length, ...Object.fromEntries(["right", "another", "nothing"].map((k) => [k, rows.filter((r) => r.as === k).length])) });

const here = fileURLToPath(import.meta.url);
if (process.argv[1] && path.resolve(process.argv[1]) === here) {
  const files = { a: inputsOf(COMPANIES.ashgrove), c: inputsOf(COMPANIES.corvale) };
  for (const [name, set] of [["taught", TAUGHT], ["kept", KEPT]]) {
    const rows = hear(set, files), built = rows.filter((r) => r.meant), not = rows.filter((r) => !r.meant);
    const a = count(built), b = count(not);
    console.log(`${name}: of ${a.said} sentences asking for something the book builds, ${a.right} heard right, ${a.another} as another thing, ${a.nothing} as nothing; of ${b.said} asking for something it does not build, ${b.right} heard as nothing, ${b.another} as something; ${rows.filter((r) => r.as === "another" && !r.guess).length} wrong ones claimed, the rest asked back as a guess`);
    // what the app shows for a sentence the ear makes nothing of (lib/nearest.js)
    const asked = built.filter((r) => !r.got);
    if (asked.length) console.log(`  of the ${asked.length} heard as nothing, the right list is among the three shown in ${asked.filter((r) => r.near.includes(r.meant)).length}`);
    if (process.argv.includes("--misses") && name === "taught") for (const r of rows) if (r.as !== "right") console.log(`  meant ${r.meant ?? "nothing"}, got ${r.got ?? "nothing"}: ${r.words}`);
  }
}
