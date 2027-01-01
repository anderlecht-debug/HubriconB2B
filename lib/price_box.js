/**
 * What an owner typed in a price box, read once for the box and for the press that keeps it (docs/build/HANDS.md): a price,
 * or one plain sentence on why it isn't one. Nothing is guessed: "26,50" is not 2,650, and a price more than ten times
 * away from the present one is asked about before it is kept.
 *
 *   readPrice(typed, now, sure)   { price } or { say } or { say, far, price }, where a yes to `say` makes it the price
 *                                 now: what it sells at today, or null; sure: they said yes to one far away
 *
 * Browser-safe, pure.
 */
const TIMES = 10;
const usd = (n) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export function readPrice(typed, now = null, sure = false) {
  const t = String(typed ?? "").trim().replace(/^\$\s*/, "");
  if (!t) return { say: "Type a price first." };
  if (/^-/.test(t)) return { say: "A price can't be under zero." };
  if (/^\d+,\d{1,2}$/.test(t)) return { say: `Use a point for the cents: ${t.replace(",", ".")}.` };
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)?(?:\.\d*)?$/.test(t) || !/\d/.test(t)) return { say: "That isn't a price. Type it like 26.50." };
  const price = Number(t.replace(/,/g, ""));
  if (!Number.isFinite(price)) return { say: "That isn't a price. Type it like 26.50." };
  if (Math.abs(price * 100 - Math.round(price * 100)) > 1e-6) return { say: "A price here goes to the cent, like 26.50." };
  if (!(price > 0)) return { say: "At $0.00 you'd be giving it away. Type what you want to charge." };
  if (now > 0 && !sure && (price > now * TIMES || price < now / TIMES)) return { say: `You sell it at ${usd(now)} now, and ${usd(price)} is more than ${TIMES} times ${price > now ? "that" : "less"}. Is it right?`, far: true, price };
  return { price };
}
