/**
 * The Account Rhythm's figures (/learn/account-rhythm and its one page), printed from
 * data/learn-account-rhythm.json, which scripts/learn/account_rhythm.mjs works out with Hubris's own
 * code on Henderson Supply's invented invoices. Nothing here does arithmetic beyond formatting, the
 * share one average is of another, and the rule's own multiples of a gap.
 *
 *   accountRhythmFigures(d) -> { fill, blocks }
 */
import { rhythmSVG } from "../../assets/charts.mjs";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const day = (iso) => `${MONTHS[+iso.slice(5, 7) - 1]} ${+iso.slice(8)}`;
const dayYear = (iso) => `${day(iso)}, ${iso.slice(0, 4)}`;
const monthYear = (iso) => `${MONTHS[+iso.slice(5, 7) - 1]} ${iso.slice(0, 4)}`;
const dollars = (cents) => `$${Math.floor(cents / 100).toLocaleString("en-US")}`; // rounded down, as Hubris prints them
const pct = (v) => `${Math.round(v * 100)}%`;
const num = (v) => (Number.isInteger(v) ? v.toLocaleString("en-US") : String(Math.round(v * 10) / 10));

export function accountRhythmFigures(d) {
  const { joe, acme, blue, marigold, quiet, rules: R, file, states } = d;
  const ratio = acme.recent_avg_cents / acme.prior_avg_cents;
  const fill = {
    learn_ar_lines: num(file.lines), learn_ar_accounts: num(file.accounts), learn_ar_first: monthYear(file.first), learn_ar_last: dayYear(file.last),
    learn_ar_healthy: num(states.healthy),
    learn_ar_late_x: num(R.late_times_gap), learn_ar_late_min: num(R.late_min_orders),
    learn_ar_less_recent: num(R.less_recent), learn_ar_less_before: num(R.less_before), learn_ar_less_under: pct(R.less_under),
    learn_ar_lost_x: num(R.lost_times_gap), learn_ar_lost_days: num(R.lost_min_days),
    learn_ar_worth_lo: pct(R.worth_slipping[0]), learn_ar_worth_hi: pct(R.worth_slipping[1]),
    learn_ar_lost_lo: pct(R.worth_lost[0]), learn_ar_lost_hi: pct(R.worth_lost[1]),
    learn_ar_joe_gap: num(joe.gap), learn_ar_joe_orders: num(joe.orders), learn_ar_joe_usual: dollars(joe.usual_cents), learn_ar_joe_first: monthYear(joe.first),
    learn_ar_joe_late_at: num(joe.late_at), learn_ar_joe_missed: num(Math.floor(30 / joe.gap)),
    learn_ar_acme_gap: num(acme.gap), learn_ar_acme_last: day(acme.last), learn_ar_acme_since: num(acme.since), learn_ar_acme_late_by: num(acme.late_by),
    learn_ar_acme_late_at: num(acme.late_at), learn_ar_acme_year_orders: num(acme.orders_year), learn_ar_acme_usual: dollars(acme.usual_cents),
    learn_ar_acme_expected: acme.expected.map(day).join(" and "),
    learn_ar_acme_last3: dollars(acme.recent_avg_cents), learn_ar_acme_before9: dollars(acme.prior_avg_cents), learn_ar_acme_ratio: pct(ratio),
    learn_ar_acme_year: dollars(acme.year_cents), learn_ar_acme_low: dollars(acme.find.low_cents), learn_ar_acme_high: dollars(acme.find.high_cents),
    learn_ar_blue_gap: num(blue.gap), learn_ar_blue_last: day(blue.last), learn_ar_blue_since: num(blue.since), learn_ar_blue_lost_at: num(blue.lost_at),
    learn_ar_blue_longest: num(blue.longest.days), learn_ar_blue_late_at: num(blue.late_at), learn_ar_blue_window: num(blue.lost_at - blue.late_at),
    learn_ar_blue_low: dollars(blue.find.low_cents), learn_ar_blue_high: dollars(blue.find.high_cents),
    learn_ar_mari_gap: num(marigold.gap), learn_ar_mari_pause: num(marigold.longest.days), learn_ar_mari_from: day(marigold.longest.from), learn_ar_mari_to: day(marigold.longest.to),
    learn_ar_mari_lost_at: num(marigold.lost_at),
    learn_ar_quiet_days: num(quiet.days), learn_ar_quiet_spells: num(quiet.spells), learn_ar_quiet_back: num(quiet.back), learn_ar_quiet_rate: pct(quiet.rate),
    learn_ar_quiet_not: num(quiet.spells - quiet.back),
  };
  const chart = (a, key, extra = {}) => ({
    [`ar-${key}-wide`]: rhythmSVG(a, { id: `ar-${key}-w`, w: 680, h: 220, m: { t: 8, r: 12, b: 34, l: 12 }, font: 13, end: file.last, ...extra }),
    [`ar-${key}-narrow`]: rhythmSVG(a, { id: `ar-${key}-n`, w: 360, h: 200, m: { t: 8, r: 8, b: 30, l: 8 }, font: 12, end: file.last, ...extra }),
  });
  return { fill, blocks: { ...chart(joe, "joe"), ...chart(acme, "acme"), ...chart(blue, "blue"), ...chart(marigold, "mari", { pause: true }) } };
}
