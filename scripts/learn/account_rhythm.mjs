// The Account Rhythm's figures (/learn/account-rhythm), worked on Henderson Supply's invented invoice
// export (scripts/fixtures/henderson/, made up and labelled so) by the code Hubris itself runs: the
// importer (lib/importer.js), first run's rules (lib/firstrun.js, lib/rules.js) and the come-back rate
// (lib/attack.js). Writes data/learn-account-rhythm.json; scripts/build-pages.mjs prints the course
// from it, so a change to a rule or to the example changes the course, and the stale page fails
// scripts/learn/account-rhythm.test.mjs until it is rebuilt.
//
//   node scripts/learn/account_rhythm.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { importInvoices } from "../../lib/importer.js";
import { ordersOf, firstRun } from "../../lib/firstrun.js";
import { attack, quietComeBackRate } from "../../lib/attack.js";
import { RULES, WORTH } from "../../lib/rules.js";

const root = new URL("../../", import.meta.url);
const FILE = "scripts/fixtures/henderson/MADE-UP-henderson-invoice-lines.csv";
const rows = importInvoices(readFileSync(new URL(FILE, root), "utf8")).rows;
const end = rows.reduce((m, r) => (r.when > m ? r.when : m), "");
const first = rows.reduce((m, r) => (!m || r.when < m ? r.when : m), "");

const DAY = 86400000;
const dayNo = (iso) => Date.parse(`${iso}T00:00:00Z`) / DAY;
const iso = (n) => new Date(n * DAY).toISOString().slice(0, 10);
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); const h = Math.floor(s.length / 2); return s.length ? (s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2) : 0; };
const avg = (xs) => xs.reduce((s, v) => s + v, 0) / Math.max(1, xs.length);

const accounts = ordersOf(rows);
const { finds } = firstRun(rows, { file: "invoices.csv", asOf: end });
const { states } = attack({ rows, asOf: end, file: "invoices.csv" });
const findOf = (who) => finds.find((f) => f.who === who) ?? null;

/** One account as the course reads it: its orders, its usual gap and order, how quiet it is now. */
function account(who) {
  const os = accounts.get(who);
  if (!os) throw new Error(`the example has no account called ${who}`);
  const gaps = os.slice(1).map((o, i) => dayNo(o.when) - dayNo(os[i].when));
  const gap = median(gaps);
  const last = os.at(-1).when;
  const since = dayNo(end) - dayNo(last);
  const year = os.filter((o) => dayNo(end) - dayNo(o.when) < 365);
  const recent = os.slice(-RULES.SLIPPING_LESS.recent).map((o) => o.cents);
  const prior = os.slice(-(RULES.SLIPPING_LESS.recent + RULES.SLIPPING_LESS.before), -RULES.SLIPPING_LESS.recent).map((o) => o.cents);
  const f = findOf(who);
  // the longest quiet spell before the last order, and when it ran
  let longest = { days: 0, from: null, to: null };
  gaps.forEach((g, i) => { if (g > longest.days) longest = { days: g, from: os[i].when, to: os[i + 1].when }; });
  return {
    name: who,
    state: states[who] ?? "healthy",
    orders: os.length,
    orders_year: year.length,
    year_cents: year.reduce((s, o) => s + o.cents, 0),
    gap,
    usual_cents: median(os.slice(-12).map((o) => o.cents)),
    first: os[0].when,
    last,
    since,
    late_by: Math.max(0, since - gap),
    late_at: gap * RULES.SLIPPING_LATE.lateTimesGap,
    lost_at: Math.max(gap * RULES.LAPSED.timesGap, RULES.LAPSED.minDays),
    longest,
    recent_avg_cents: Math.round(avg(recent)),
    prior_avg_cents: prior.length === RULES.SLIPPING_LESS.before ? Math.round(avg(prior)) : null,
    // the last 26 weeks of orders, for the strip each lesson draws
    strip: os.filter((o) => dayNo(end) - dayNo(o.when) < 182).map((o) => ({ when: o.when, cents: o.cents })),
    // the days its rhythm said an order would come, after the last one, up to the file's end
    expected: Array.from({ length: Math.floor(since / gap) }, (_, i) => iso(dayNo(last) + gap * (i + 1))),
    find: f && { kind: f.kind, rule: f.rule, detail: f.detail, low_cents: f.worth.low, high_cents: f.worth.high, assumption: f.assumption, move: f.move },
  };
}

const joe = account("Joe's Diner"), acme = account("Acme Foods"), blue = account("Blue Door Catering"), marigold = account("Marigold Café");
if (acme.find?.rule !== "SLIPPING_LATE" || blue.find?.rule !== "LAPSED" || joe.find || marigold.state !== "won back") {
  throw new Error("the example no longer shows what the lessons teach: Joe's on rhythm, Acme late, Blue Door lost, Marigold back");
}

// Lesson 5: of the spells in this file as quiet as Acme's is now, how many ended in an order within a month anyway
const quiet = quietComeBackRate(rows, acme.since, end);

const count = (s) => Object.values(states).filter((x) => x === s).length;
const out = {
  about: "Worked on Henderson Supply's invented invoice export (scripts/fixtures/henderson/), an invented example, by Hubris's own rules: lib/firstrun.js, lib/rules.js, lib/attack.js.",
  generated_by: "scripts/learn/account_rhythm.mjs",
  file: { name: FILE.split("/").at(-1), lines: rows.length, first, last: end, accounts: accounts.size },
  rules: {
    late_times_gap: RULES.SLIPPING_LATE.lateTimesGap,
    late_min_orders: RULES.SLIPPING_LATE.minOrdersInYear,
    less_recent: RULES.SLIPPING_LESS.recent,
    less_before: RULES.SLIPPING_LESS.before,
    less_under: RULES.SLIPPING_LESS.under,
    lost_times_gap: RULES.LAPSED.timesGap,
    lost_min_days: RULES.LAPSED.minDays,
    worth_slipping: [WORTH.slipping.low, WORTH.slipping.high],
    worth_lost: [WORTH.lapsed.low, WORTH.lapsed.high],
  },
  states: { healthy: count("healthy"), slipping: count("slipping"), lost: count("lost"), won_back: count("won back") },
  joe, acme, blue, marigold,
  // every order of the four, for the worksheet's example rows (scripts/learn/account_rhythm_template.py)
  example_orders: [joe, acme, blue, marigold].flatMap((a) => accounts.get(a.name).map((o) => ({ account: a.name, when: o.when, cents: o.cents }))),
  quiet: { days: acme.since, spells: quiet.spells, back: quiet.back, rate: quiet.rate },
};

/** The figures, worked out afresh on import: scripts/learn/account-rhythm.test.mjs holds the data file to them. */
export const figures = out;

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
writeFileSync(new URL("data/learn-account-rhythm.json", root), JSON.stringify(out, null, 1) + "\n");
console.log(`${out.file.lines} lines, ${out.file.accounts} accounts to ${end}: ${JSON.stringify(out.states)}`);
console.log(`Joe's every ${joe.gap} d; Acme every ${acme.gap} d, ${acme.since} quiet, ${acme.late_by} late, last 3 ${acme.recent_avg_cents} vs ${acme.prior_avg_cents}; Blue Door every ${blue.gap} d, ${blue.since} quiet; Marigold's longest ${JSON.stringify(marigold.longest)}`);
console.log(`spells ${acme.since}+ days quiet: ${quiet.spells}, back within a month ${quiet.back} (${Math.round(quiet.rate * 100)}%)`);
}
