/**
 * money_on_the_table, the connector's answer to "who owes me, and who stopped coming?": the same
 * reading as hubricon.com/money (lib/money.js), for the owner's own AI.
 *
 * Every MCP grader put this between the connector and a 4 of 5 (docs/mcp/PLAN.md). It takes the
 * owner's invoices export as passed by his AI (customer names included: the upload page strips them,
 * so from_upload cannot serve this), or names and amounts typed in. The names are read to answer and
 * kept nowhere: nothing is stored, as for every reading tool. Each name comes back with the text to
 * send, in the owner's voice, which he sends himself from his own phone.
 */
import { moneyOnTable, readCustomers, readTyped, RULES, textFor } from "../money.js";
import { ToolError } from "./protocol.js";

const usd = (c) => `$${(c / 100).toLocaleString("en-US", { minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const day = (iso) => `${MON[+iso.slice(5, 7) - 1]} ${+iso.slice(8, 10)}, ${iso.slice(0, 4)}`;
const rhythm = (d) => (d < 45 ? (Math.round(d / 7) <= 1 ? "every week" : `every ${Math.round(d / 7)} weeks`) : `about every ${Math.max(1, Math.round(d / 30.4))} months`);

export function moneyOnTableAnswer(args, ctx = {}) {
  const today = ctx.now?.() ?? new Date();
  if (!args.csv && !args.typed) throw new ToolError("Give csv (the owner's invoices export, with customer names) or typed (one person a line: \"Johnson 450\").");
  let read;
  try { read = args.csv ? readCustomers(args.csv) : readTyped(args.typed, today); } catch (e) { throw new ToolError(e.message); }
  const m = moneyOnTable(read, { today });
  const me = { name: args.owner_name ?? "", business: args.business ?? "", payLink: /^https:\/\/\S+$/.test(args.pay_link ?? "") ? args.pay_link : "" };
  const typed = read.columns.customer === "typed";
  const lines = [];
  const data = { owed: [], not_due: [], quiet: [], owed_known: read.owedKnown, file_end: m.fileEnd, under_a_year: m.underAYear, rules: RULES };

  if (!read.owedKnown) {
    lines.push("Owed: this file lists what was billed, not what is still owed. Ask the owner to export the list again with its balance or status column (Balance, Open balance or Amount due).");
  } else if (m.owed.length) {
    lines.push(`Owed to the owner, past due: ${usd(m.owedCents)} from ${m.owed.length} ${m.owed.length === 1 ? "customer" : "customers"}. From your file.`);
    for (const o of m.owed) {
      const text = textFor("owed", o, me);
      lines.push(`- ${o.customer}: ${usd(o.cents)}${typed ? "" : `, due ${day(o.due)}, ${o.days} days ago (line${o.invoices.length === 1 ? "" : "s"} ${o.invoices.map((i) => i.line).join(", ")})`}. Text to send: "${text}"`);
      data.owed.push({ customer: o.customer, cents: o.cents, due: o.due, days: o.days, lines: o.invoices.map((i) => i.line), text });
    }
  } else lines.push("Owed to the owner, past due: nobody on this file.");
  if (m.notDue.length) {
    lines.push(`Billed, not due yet (no reminder): ${usd(m.notDueCents)} from ${m.notDue.length} ${m.notDue.length === 1 ? "customer" : "customers"}.`);
    for (const o of m.notDue) data.not_due.push({ customer: o.customer, cents: o.cents, due: o.due });
  }
  if (m.quiet.length) {
    lines.push("", `Regulars who stopped coming: ${m.quiet.length}, about ${usd(m.quietCents)} a year at their usual pace (never more than each was billed the year before). Counted to the end of the file, ${day(m.fileEnd)}.${m.underAYear ? " The file covers under a year, so a customer who only comes in season can show here." : ""} Estimate.`);
    for (const q of m.quiet) {
      const text = textFor("quiet", q, me);
      lines.push(`- ${q.customer}: came ${rhythm(q.every)}, ${q.visits} visits, last ${day(q.last)} (${q.since} days before the file ends), about ${usd(q.yearCents)} a year. Text to send: "${text}"`);
      data.quiet.push({ customer: q.customer, visits: q.visits, every_days: q.every, last: q.last, year_cents: q.yearCents, text });
    }
  } else if (!typed) lines.push("", "Regulars who stopped coming: none on this file.");
  if (read.unread?.length) lines.push("", `Not read, so not on the list: ${read.unread.map((l) => `"${l}"`).join(", ")}.`);
  lines.push("", "The owner sends each text himself, from his own phone, after checking the name and amount: one customer under two spellings shows twice. Hubricon sends nothing and stores none of these names.",
    "How the lists are made: " + RULES.owed + " " + RULES.quiet);
  return { text: lines.join("\n"), data };
}
