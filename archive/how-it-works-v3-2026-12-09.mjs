// SUPERSEDED on 2026-12-09 by howBlocks in scripts/pages-v2.mjs (/how-it-works for a wholesale distributor: invoices in,
// an ordering system out, SPEC sections 0.6 to 0.8). Kept as it was and not run: /how-it-works v3 (2026-11-30), the
// referee step by step. Its layer stack, the invented A/C shop's Record on the blueprint sheet, the referee's four kinds of
// grade, the check as a terminal and the close "See which one paid.". The page itself is archive/how-it-works-2026-12-09.html.

/* ------------------------------------------------------------ shared pieces ---- */
/** The invented shop's Record as a still frame: every call, called and graded (the hero's still screen). */
export function recordFrame({ ex = json("data/referee-example.json"), fig = "" } = {}) {
  const R = refereeCalls(ex);
  return V.frame({
    url: "hubricon.com/app", tabs: ["Your Record", "Calls", "Grades"], status: "2 months", label: ex.label, fig,
    screen: { kind: "table", head: ["The call", "Called before", "Graded after", "Landed?"],
      rows: R.rows.map((r) => ({ what: r.call, sub: `${r.kind} · ${r.basis}`, a: rangeText(r.range), b: `+${usd(r.graded)}`, mark: r.hit ? "hit" : "miss", gap: r.gap })),
      marks: { hit: "Landed in its range", miss: "Missed its range" }, legend: "✓ landed in its range · ✗ missed it · dollars kept a month",
      caption: [`${Word(R.hits)} of ${word(R.rows.length)} calls landed in range.`, `The miss${R.misses === 1 ? "" : "es"} stay${R.misses === 1 ? "s" : ""} on the Record.`] },
  });
}
/**
 * The kinds of grade, each saying how it is known (referee-copy.md, part 4). A price is read from
 * invoices, which count the price paid and the jobs done; a customer who said no leaves none. A new
 * card rate is isolated: the fee moves with how much is paid by card, so the grade is the rate on the
 * next statement (fees over card sales) times the card sales taken, never the bill alone.
 */
export const GRADES = [
  { k: "Direct", glyph: "check", t: "The charge stopped.", s: "Read on your next statement: a cut shows as a debit that drops or stops." },
  { k: "Isolated", glyph: "card", t: "The rate, not the bill.", s: "A new card rate: your next statement's fees over card sales, times the sales you took." },
  { k: "Price realised", glyph: "receipt", t: "What customers paid.", s: "Read from your invoices: what each job sold for, and how many were done, before and after." },
  { k: "Forecast check", glyph: "scale", t: "Inside the range, or out.", s: "Your numbers landed inside the sealed range, or outside it. Either way it stays." },
];

/** The close every page ends on: the copy chief's line, the one button, the price as the checkout charges it today. */
export function closeBlock(cta) {
  return V.closeCard({ title: `See which one ${V.chip("paid.", { money: true })}`, button: { label: CALL.label, href: CALL.href, cta }, note: priceLine() });
}
/**
 * The check, as a terminal: what the export's own checker does, run in an export's folder on the file
 * every export holds (RECORD_FILE), so the command the button copies is the one that works on any
 * client's export. Its log is what the checker prints, on the invented shop's Record.
 */
export function checkTerminal(ex = json("data/referee-example.json")) {
  const R = refereeCalls(ex);
  const cmd = `node verify-record.mjs ${RECORD_FILE}`;
  return V.terminal({
    bar: ["verify-record.mjs", RECORD_FILE, "intact"], about: cmd,
    title: "Don't trust us. Check us.",
    body: "Every Record export carries its own checker. Run it in the export's folder, or drop the export on hubricon.com/verify: each entry against its seal, in the order sealed, nothing taken out.",
    cmd, link: { label: "Check a Record", href: "/verify" },
    list: { k: "what-it-checks", items: [
      { t: "Each entry against its seal", s: "A call says today what it said the moment it was sealed, before its email went out." },
      { t: "The order it was sealed in", s: "Entries in the order they were sealed, with nothing taken out." },
      { t: "Each grade against its call", s: "Every grade answers the call it claims to, and says how it is known." },
    ] },
    // the checker's own lines (scripts/verify-record.mjs main): the count, then OK
    log: { k: "check.log", n: `${R.rows.length * 2} entries`, lines: [
      { p: "›", t: `${R.rows.length * 2} entries: ${R.rows.length} called, ${R.rows.length} measured` },
      { p: "✓", tone: "ok", t: CHECK_OK },
    ] },
    status: ["INTACT", RECORD_FILE], label: ex.label,
  });
}

/* ------------------------------------------------- the pages that open on words ---- */
/** /verify, /call, /lateness, /honesty, /manifesto and /your-data each open on a visual made of that

/* --------------------------------------------------------------- /how-it-works ---- */
export function howBlocks() {
  const offer = json("data/offer.json"), ex = json("data/referee-example.json"), R = refereeCalls(ex);
  return {
    "how-iso": V.isoStack({
      layers: [{ label: "Your own records" }, { label: "Read and joined" }, { label: "Each move, sized in dollars" }, { label: "Sealed before you act", strong: true }, { label: "Graded on your numbers" }],
      tiles: [{ label: "Bank\nfile", glyph: "file" }, { label: "Invoices", glyph: "receipt" }, { label: "Prices", glyph: "card" }, { label: "Shopify", glyph: "store" }, { label: "Amazon", glyph: "box" }, { label: "Vendor\npitch", glyph: "ad" }, { label: "Software\ntip", glyph: "terminal" }, { label: "Your\nhunch", glyph: "user" }],
      callout: { k: "All refereed on", title: "Your Record", sub: "every call sealed before, graded after" },
      scale: "Five layers · file to grade",
    }),
    "how-steps": stepCards([
      { glyph: "file", time: "Today", t: "See your numbers.", html: "Drop your file on the page. Read in this browser." },
      { glyph: "card", time: "Today", t: "Pay on the page.", html: `<span data-fill="offer_fee">$${n(offer.monthly_fee_usd)}</span> a month. <span data-fill="charge_line">${esc(offer.charge_line)}</span>` },
      { glyph: "seal", time: "Every call", t: "We call it. You make it.", html: "Each call sealed with its dollars before you act, then graded. Misses stay on." },
    ]),
    "how-sheet": V.blueprint({ cols: 6, rows: 4, divider: "Sheet 2 · How a grade is known",
      block: { Project: ex.shop, "Fig.": "02 · Sealed, then graded", Data: ex.label, Sheet: "1 of 2" },
      inner: `
    ${V.vhead({ eyebrow: "Sheet 1 · Every call, sealed then graded", title: `Your Record: every call, ${V.chip("graded.")}`, lede: "The move, what it should earn, what it earned, and how we know." })}
    <div class="bp-grid">${recordFrame()}${V.worklist({ head: ["No.", "The calls", "Status"], active: 1, label: ex.label,
      rows: R.rows.map((r) => ({ title: r.call, short: r.call.split(",")[0], text: `${rangeText(r.range)} called · +${usd(r.graded)} graded · ${r.kind.toLowerCase()}`, flag: r.hit ? { text: "Landed", kind: "hit" } : { text: "Missed", kind: "miss" } })) })}</div>` }),
    "how-grades": gradeCards(),
    "how-who": V.brackets(V.titleBlock({ Founder: "Hagen Simmons", Trained: "Applied mathematics", Based: "Dallas", Reads: "Every call, before it reaches you" })),
    "how-check": checkTerminal(ex),
    "how-close": closeBlock("how"),
  };
}
