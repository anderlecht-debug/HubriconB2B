/**
 * The connector's two stores, both inside Hubricon only (docs/build/FDE.md, "The connector's building blocks
 * (2026-12-12)"):
 *
 *   draft            a note to an account, a price change for an account, or an order to a supplier, kept as a draft
 *                    for the owner, on Today (lib/owner_needs.js). Nothing leaves Hubricon: a buyer or a supplier hears of
 *                    it only when the owner copies it and sends it as themselves (the founder, 2026-12-12: nothing the connector does may send,
 *                    charge, seal a call or change the owner's books).
 *   ask_for_a_part   the owner's words for something no part does yet, kept for Hagen. The one rule (FDE.md): a request
 *                    no part covers is counted and built once, for everyone, never as code for one client.
 *
 * Each account, supplier and item a draft names must be one of the owner's own, read from their files, so a draft
 * never carries a name the files do not bear out. Stored by mcp_draft and mcp_part_ask
 * (supabase/migrations/20261212000002_connector_parts.sql, in production since 2026-12-13), which take the key's hash, never a
 * client id. What is kept is disclosed on /privacy (#llm) and /your-data.
 */
import { accountsNamed, itemNamed } from "../own.js";
import { hubrisOf } from "./data.js";
import { ToolError } from "./protocol.js";
import { join, table } from "./report.js";
import { centsEach } from "../unit_cost.js";
import { isBought } from "../orders.js";
import { daysWait } from "../line_names.js";
import { ontologyOf } from "../ontology.js";
import { cleanNote } from "../ai_read_back.js";
import { plainWords } from "../ai_words.js";

export const DRAFT_KINDS = ["note", "price", "order"];
export const MAX_WORDS = 1000;
/** To four decimals: a washer sells for a fraction of a cent, and rounded to cents it would be another price. */
const four = (v) => Math.round(Number(v) * 1e4) / 1e4;
/** A price in a draft as the owner's buyer would read it, every digit of it. */
const exact = (v) => `$${Number(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`;
const fold = (s) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const tidy = (s, max) => (typeof s === "string" ? s.replace(/[ \t]+/g, " ").trim().slice(0, max) : "");

/** The one supplier a word names, from the bills, purchase orders and stock count. */
function supplierNamed(word, inputs) {
  const all = [...new Set([...(inputs.bills ?? []), ...(inputs.pos ?? []), ...(inputs.sheet ?? [])].map((r) => r.supplier).filter(Boolean))];
  const want = fold(word);
  if (!all.length) return { say: "An order goes to a supplier your files name, and no supplier bills, purchase orders or stock count are on file yet." };
  const exact = all.filter((s) => fold(s) === want);
  const hits = exact.length ? exact : want ? all.filter((s) => fold(s).includes(want)) : [];
  if (hits.length === 1) return { supplier: hits[0] };
  return { say: hits.length ? `"${tidy(word, 60)}" could be ${hits.slice(0, 5).join(", ")}. Ask the owner which one.` : `No supplier in your files matches "${tidy(word, 60)}". The suppliers: ${all.slice(0, 12).join(", ")}.` };
}

/** The account's last unit price for an item, in cents, from the invoices. */
function lastPrice(rows, who, code) {
  let at = "", cents = null;
  for (const r of rows) if (isBought(r) && r.who === who && (r.code ?? r.what) === code && r.unitCents != null && r.when >= at) { at = r.when; cents = centsEach(r); }
  return cents;
}

/** Words for a customer that name the day they last ordered, or how often they do, while either may be another day once the owner says what a name on their invoices is (lib/line_names.js). */
export function saysTheirDay(words, account, inputs) {
  const ont = ontologyOf(inputs), c = ont.get("customer", ont.same("customer", account)), text = words.toLowerCase();
  if (!c?.last_order || !daysWait(ont, c._key)) return false;
  const [y, m, d] = c.last_order.split("-").map(Number), month = new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", { month: "long", timeZone: "UTC" }).toLowerCase(), near = `(?:${month}|${month.slice(0, 3)}\\.?)`;
  return new RegExp(`\\b${near} ${d}(?:st|nd|rd|th)?\\b|\\b${d}(?:st|nd|rd|th)? (?:of )?${near}|\\b0?${m}/0?${d}\\b|${c.last_order}`).test(text) || (c.usual_gap_days != null && new RegExp(`\\bevery ${c.usual_gap_days} days\\b`).test(text));
}

// ======================================================================== draft --
export async function draft(ctx, args = {}) {
  const kind = args.kind;
  if (!DRAFT_KINDS.includes(kind)) throw new ToolError(`kind is one of ${DRAFT_KINDS.join(", ")}.`);
  const h = await hubrisOf(ctx);
  const words = tidy(cleanNote(args.words), MAX_WORDS);
  const asked = tidy(plainWords(args.asked), 300);
  const items = Array.isArray(args.items) ? args.items.slice(0, 40) : [];
  const out = { kind, words: words || null, asked: asked || null, items: [] };
  const problems = [];

  if (kind === "order") {
    const s = supplierNamed(args.to, h.inputs);
    if (s.say) throw new ToolError(s.say);
    out.to = s.supplier;
    if (!items.length) problems.push("An order needs items: each { item, qty }.");
    const known = [...h.inputs.rows, ...(h.inputs.bills ?? [])];
    items.forEach((x, i) => {
      const it = itemNamed(x.item, known);
      if (it.say) { problems.push(`items[${i}]: ${it.say}`); return; }
      const qty = four(x.qty);
      if (!(qty > 0)) { problems.push(`items[${i}]: qty, how many of ${it.item.what} to order`); return; }
      out.items.push({ code: it.item.code, item: it.item.what, qty });
    });
  } else {
    const a = accountsNamed([tidy(args.to, 120)], h.inputs.rows);
    if (a.say || !a.accounts?.length) throw new ToolError(a.say ?? "Name the account the draft is for, as the invoices write it.");
    out.to = a.accounts[0];
    if (kind === "note" && !words) problems.push("A note needs its words, in the owner's voice.");
    if (kind === "note" && words && saysTheirDay(words, out.to, h.inputs)) problems.push("Leave out the day they last ordered and how often they do: it rests on a name on their invoices the owner has not said yet.");
    if (kind === "price") {
      if (!items.length) problems.push("A price change needs items: each { item, unit_price_usd }.");
      items.forEach((x, i) => {
        const it = itemNamed(x.item, h.inputs.rows);
        if (it.say) { problems.push(`items[${i}]: ${it.say}`); return; }
        const price = four(x.unit_price_usd);
        if (!(price > 0)) { problems.push(`items[${i}]: unit_price_usd, the new unit price of ${it.item.what}`); return; }
        const was = lastPrice(h.inputs.rows, out.to, it.item.code);
        out.items.push({ code: it.item.code, item: it.item.what, unit_price_usd: price, was_usd: was == null ? null : was / 100 });
      });
    }
  }
  if (problems.length) throw new ToolError(`The draft was not kept. Fix these and send it again:\n${problems.map((p) => `- ${p}`).join("\n")}`);

  const got = await ctx.saveDraft(kind, { ...out, made_at: ctx.now().toISOString() });
  if (got?.refused === "daily_cap") throw new ToolError(`The draft was not kept: ${got.cap} drafts a day is the most. Keep it for tomorrow.`);
  if (!got?.id) throw new ToolError("This key is not active, so nothing was kept.");
  const ref = String(got.id).slice(0, 8);
  const what = kind === "note" ? `a note to ${out.to}` : kind === "price" ? `a price change for ${out.to}` : `an order to ${out.to}`;
  const itemSaid = (x) => (x.code && x.code !== x.item ? `${x.item} (${x.code})` : x.item);
  const body = kind === "note" ? `> ${out.words.replace(/\n/g, "\n> ")}`
    : kind === "price" ? table(["Item", "Its price now", "In the draft"], out.items.map((x) => [itemSaid(x), x.was_usd == null ? "never bought" : exact(x.was_usd), exact(x.unit_price_usd)]))
    : table(["Item", "Quantity"], out.items.map((x) => [itemSaid(x), String(x.qty)]));
  const text = join(
    `## Draft ${ref} kept for the owner: ${what}`,
    body,
    kind !== "note" && out.words ? `With it: "${out.words}"` : "",
    `Nothing is sent from here, or by Hubricon. It waits on Today in the owner's signed-in app, where they copy it and send it to the ${kind === "order" ? "supplier" : "buyer"} themselves, or drop it.`,
  );
  return { text, data: { draft: ref, kind, to: out.to, words: out.words, items: out.items, sent: false } };
}

// =============================================================== ask_for_a_part --
export async function askForAPart(ctx, args = {}) {
  const words = tidy(cleanNote(args.words), MAX_WORDS);
  if (!words) throw new ToolError("Give the owner's own words for what they wanted, as they said them.");
  const tried = tidy(plainWords(args.tried), 500);
  const got = await ctx.askForPart(words, tried || null);
  if (got?.refused === "daily_cap") throw new ToolError(`Not kept: ${got.cap} asks a day is the most. Ask again tomorrow.`);
  if (!got?.id) throw new ToolError("This key is not active, so nothing was kept.");
  const ref = String(got.id).slice(0, 8);
  return {
    text: join(
      `## Kept for our team: ${ref}`,
      `What you say they asked for: "${words}"`,
      tried ? `What was tried with the parts: ${tried}` : "",
      `Our team reads what owners ask for that no part does yet. ${ctx.built ? "If people would work in it, write it as software instead (build_guide)." : "A part is built once, for every business on Hubricon, never as code for one."} Tell the owner plainly that this is not something Hubricon does from their files today.`,
    ),
    data: { asked: ref, words, tried: tried || null, kept_for: "our team" },
  };
}
