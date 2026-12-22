/**
 * The scored test of the AI that says which column is which (scripts/trial/ai/score.mjs; docs/build/AI_TESTS.md;
 * lib/ai_columns.js). The cases are the invented exports of column_files.mjs, marked against the column each was
 * written with. The values are read first, free (lib/columns.js), and the model is asked only for what they left; where
 * they left nothing the model is still asked for all of it here, so its own reading is marked too.
 */
import { AI, costOf } from "../../../lib/ai_budget.js";
import { askPrompt, guessColumns, worstAsk } from "../../../lib/ai_columns.js";
import { columnsHeld } from "../../../lib/columns.js";
import { emptyBook, readInvoices } from "../../../lib/layouts.js";
import { columnFiles, gradeColumns } from "./column_files.mjs";

let made = null;
const cases = () => (made ??= columnFiles().map((f) => {
  const { missing, suggest, placed } = readInvoices(f.text, emptyBook()).pick;
  const left = missing.filter((k) => !suggest[k]), whole = !left.length;
  return { ...f, held: columnsHeld(f.text), missing, found: suggest, whole, ask: whole ? missing : left, taken: [...placed, ...(whole ? [] : Object.values(suggest))] };
}));

export const COLUMNS = {
  id: "columns",
  what: "says which column is which in an export whose names no rule could place, for the owner to check",
  file: "lib/ai_columns.js",
  // Claude's [inference], Hagen's to change: the owner checks each one, but a wrong one filled in is easy to miss
  bar: { right: 0.85, wrong: 0.07 },
  first: true,
  cases,
  settings: () => AI.reader,
  request: (c) => { const { system, tools, messages } = askPrompt(c.held, c.ask); return { system, tools, messages }; },
  ask: async (c, anthropic) => {
    const r = await guessColumns({ anthropic, held: c.held, missing: c.ask, taken: c.taken });
    return { answer: { ...(c.whole ? {} : c.found), ...r.picks }, usage: r.usage, error: r.error ?? null, why: Object.values(r.picks).join(", ") };
  },
  today: (c) => (c.whole ? c.found : null),
  best: (c) => (Object.keys(c.answer).length ? c.answer : null),
  grade: (c, picks) => gradeColumns(c, picks, c.missing),
  worst: (c) => worstAsk(c.held, c.ask),
  cost: (usage) => costOf(usage),
};
