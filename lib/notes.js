/**
 * The note a buyer gets, in the owner's own voice (docs/build/SPEC.md section 8): short, specific, one ask. Pure, so
 * the demo at hubricon.com/demo shows the very words Hubris writes, and lib/outreach.js sends them.
 *
 *   messageFor(find, { business, owner })    -> the words, or null for a kind of find that never reaches a buyer
 */
const first = (name) => String(name ?? "").trim().split(/\s+/)[0] || "";

/** Each kind of find that reaches a buyer has its own note; any other kind has none (null), so a call
 *  never goes out with another find's words. The small-drop note asks, and names no fee: the owner sets
 *  any minimum or fee, never the message. */
export function messageFor(find, { business, owner } = {}) {
  // the sentence after the name brings its own full stop: "Trinity Produce Co." never signs off with two
  const sign = [first(owner), business].filter(Boolean).join(", ").replace(/\.+$/, "");
  switch (find.kind) {
    case "slipping": return `Hi, it's ${sign}. Your usual order hasn't come in yet this week. Want me to send the same as last time?`;
    case "cross_sell": return `Hi, it's ${sign}. A lot of places like yours also order ${String(find.product).replace(/,.*$/, "").toLowerCase()} from us. Want me to add some to your next order?`;
    case "lapsed": return `Hi, it's ${sign}. It's been a while since your last order, and we'd like to have you back. Want me to set up your usual?`;
    case "stale_price": return `Hi, it's ${sign}. Our costs went up this year and your prices are still last year's. From your next order they'll match what our other customers pay. Any questions, just reply.`;
    case "small_drop":
    case "cost_to_serve": return `Hi, it's ${sign}. Delivering small orders out to you costs us more than they bring in. Could we put your orders together into fewer, bigger deliveries? Happy to find a day that suits you.`;
    case "slow_payer": return `Hi, it's ${sign}. A quick note on your account: a few invoices are past their terms. Could you take a look this week? Happy to resend any of them.`;
    default: return null;
  }
}
