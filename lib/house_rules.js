/**
 * The house rules the owner sets once at setup (docs/history/SPEC.md sections 5 and 10.1): Hubris acts
 * by default inside them, and a move outside them waits for the owner's yes. These are checks, not
 * advice: every planned move passes through allows() before it is sealed or sent.
 *
 *   DEFAULT_RULES                       the pre-filled four, editable in The Wiring
 *   allows(move, { rules, topAccounts, sent, today }) -> { go, needsYes, why }
 *     move: { kind: "price" | "message" | "win_back", who, raisePct?, discountPct?, channel? }
 *     sent: [{ who, date }] messages already sent to buyers
 */
export const DEFAULT_RULES = { max_raise_without_asking_pct: 5, top_accounts_heads_up: 5, win_back_discount_cap_pct: 10, max_messages_per_buyer_per_week: 1 };

export const RULE_SENTENCES = {
  max_raise_without_asking_pct: (n) => `Never raise a price more than ${n}% without asking me.`,
  top_accounts_heads_up: (n) => `Give me a heads-up before contacting any of my top ${n} accounts.`,
  win_back_discount_cap_pct: (n) => `Never offer a win-back discount above ${n}%.`,
  max_messages_per_buyer_per_week: (n) => `Send any one buyer at most ${n} message${n === 1 ? "" : "s"} a week.`,
};

const DAY = 86400000;
const dayNo = (iso) => Date.parse(`${iso}T00:00:00Z`) / DAY;

export function allows(move, { rules = DEFAULT_RULES, topAccounts = [], sent = [], today } = {}) {
  const r = { ...DEFAULT_RULES, ...rules };
  // a discount over the cap is never offered, with or without a yes: the owner's own ceiling
  if (move.discountPct != null && move.discountPct > r.win_back_discount_cap_pct) {
    return { go: false, needsYes: false, why: RULE_SENTENCES.win_back_discount_cap_pct(r.win_back_discount_cap_pct) };
  }
  const contacts = move.kind === "message" || move.kind === "win_back";
  if (contacts && today) {
    const week = sent.filter((s) => s.who === move.who && dayNo(today) - dayNo(s.date) < 7).length;
    if (week >= r.max_messages_per_buyer_per_week) return { go: false, needsYes: false, why: RULE_SENTENCES.max_messages_per_buyer_per_week(r.max_messages_per_buyer_per_week) };
  }
  if (move.kind === "price" && (move.raisePct ?? 0) > r.max_raise_without_asking_pct) {
    return { go: false, needsYes: true, why: RULE_SENTENCES.max_raise_without_asking_pct(r.max_raise_without_asking_pct) };
  }
  if ((contacts || move.kind === "price") && topAccounts.slice(0, r.top_accounts_heads_up).includes(move.who)) {
    return { go: false, needsYes: true, why: RULE_SENTENCES.top_accounts_heads_up(r.top_accounts_heads_up) };
  }
  return { go: true, needsYes: false, why: null };
}
