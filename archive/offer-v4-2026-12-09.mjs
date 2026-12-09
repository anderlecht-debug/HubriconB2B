// SUPERSEDED on 2026-12-09 by offerBlocks in scripts/pages-v2.mjs (the offer as it stands since SPEC 0.6 and 0.7).
// Kept as it was and not run: /offer's v4 value stack (2026-11-30), the referee's call card and four lines of what it bought.

/* ---------------------------------------------------------------------- /offer ---- */
// /offer, cut to its value stack on 2026-11-30 (the founder: "There's still so many words that people
// don't want to read"): one call beside the price, four lines of what it buys, the first moves, your part,
// where it is written down, and the close.
export const BUYS = [
  "Every call checked by the founder",
  "Each move, ours or yours, in dollars first",
  "Each one checked on your own numbers",
  "Export your Record free, any day",
];
/** One call of the invented shop, start to check: the raise, what we said before, what it made after. */
export function callCard({ ex = json("data/referee-example.json"), fig = "" } = {}) {
  const pm = ex.price_move, R = refereeCalls(ex);
  const c = R.rows.find((r) => r.call === `${pm.job}, ${usd(pm.from)} to ${usd(pm.to)}`);
  if (!c || c.range.join() !== pm.range.join()) throw new Error("referee example: the price move is not one of its calls");
  return V.frame({ url: "hubricon.com/app", label: ex.label, fig,
    screen: { kind: "ledger", title: `${pm.job} · ${usd(pm.from)} → ${usd(pm.to)}`,
      figure: { value: rangeText(pm.range), money: true, k: "a month, in writing before" },
      lines: [{ glyph: c.hit ? "check" : "cross", mark: c.hit ? "hit" : "miss", what: `It made, on ${c.basis}`, eff: `+${usd(c.graded)}`, money: true }],
      caption: [c.hit ? "In its range," : "Outside its range,", "checked on your own numbers."] } });
}
export function offerBlocks() {
  const offer = json("data/offer.json");
  return {
    "offer-record": callCard({ fig: "Fig. 01" }),
    "offer-buys": `<div class="worklist buys" data-v-play>
  <div class="wl-head"><span>No.</span><span>What it buys</span></div>
  <ol>${BUYS.map((t, i) => `
    <li style="--i:${i}"><span class="mono-n" aria-hidden="true">${String(i + 1).padStart(2, "0")}</span><div><p class="wl-t">${esc(t)}</p></div></li>`).join("")}
  </ol>
</div>`,
    "offer-first": V.fullbleed({ id: "first", eyebrow: "The first moves", title: "We start where checks come fastest.", cards: [
      { glyph: "receipt", title: "What you charge", sub: "Checked on 4–8 weeks of invoices.", href: CALL.href, go: "Start here" },
      { glyph: "card", title: "What you pay", sub: "Checked on your next statement.", href: CALL.href, go: "Start here" },
    ] }),
    "offer-part": stepCards([
      { glyph: "file", time: "Each week", t: "Send your invoices." },
      { glyph: "check", time: "Each call", t: "Say yes or no." },
      { glyph: "seal", time: "After", t: "Read your Record." },
      // the connector, in the present tense since task 13 (docs/mcp/PLAN.md, "What can be said, and when")
      { glyph: "terminal", time: "Optional", t: "Ask from ChatGPT or Claude." },
    ]),
    "offer-close": closeBlock("offer-close"),
  };
}
