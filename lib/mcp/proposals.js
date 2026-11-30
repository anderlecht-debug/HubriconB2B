/**
 * propose_move: the owner's AI, or the owner's accountant through it, sends a move to be called.
 *
 * The move is checked exactly as the referee checks a move file (lib/mcp/move.js, held to
 * engine referee.check by a golden file), then stored in mcp_proposals as a proposal: waiting for
 * Hagen. Nothing is sealed, emailed or charged here. Hagen reads it with `npm run mcp-proposals`,
 * which writes the move file `hubricon call <client> --file` takes; only that seals and sends it.
 */
import * as bank from "../bank.js";
import { ToolError } from "./protocol.js";
import { MoveError, check } from "./move.js";
import { day, join } from "./report.js";
import { usd } from "./record.js";
import { namesIn, onFile, passedExport, verifyRests } from "./check.js";

const STATUS = {
  waiting: "waiting for Hagen",
  called: "called: it is on your Record",
  declined: "not called",
  withdrawn: "withdrawn",
};

const per = (m) => (m.per === "month" ? " a month" : ", once");

export async function proposeMove(args, ctx) {
  const today = (ctx.now?.() ?? new Date()).toISOString().slice(0, 10);
  const { source: who = null, invoices_csv: passed = null, bank_csv: bankCsv = null, ...move } = args;
  ctx.passed = passedExport(passed);
  // a newer statement passed with the move: its lines are checked in place of the copy on file, in memory, never stored
  if (typeof bankCsv === "string" && bankCsv.trim()) {
    let read;
    try { read = bank.readStatement(bankCsv); } catch (err) { throw new ToolError(`The move was not stored: bank_csv does not read as a bank statement: ${err.message}`); }
    ctx._files = { ...(ctx._files ?? {}), bank_statement: { src: { origin: "passed" }, read, sent: null, passed: true } };
  }
  let checked;
  try {
    checked = check(move, today);
  } catch (err) {
    if (err instanceof MoveError) {
      throw new ToolError(`The move was not stored. Fix these and send it again:\n${err.problems.map((p) => `- ${p}`).join("\n")}`);
    }
    throw err;
  }
  // every line it cites, read from the owner's own file: a citation the file does not bear out is
  // refused with the line's real words, before anything is stored
  const cites = await verifyRests(checked, ctx);
  if (cites.problems.length) {
    // a charge newer than the statement on file is not a wrong citation: it needs the newer statement
    const onHand = await onFile(ctx, "bank_statement");
    const newer = onHand?.read && !onHand.passed && cites.problems.some((p) => /bank statement/.test(p))
      ? ` A charge newer than the statement on file (it ends ${day(onHand.read.last)})? Pass this month's statement whole as bank_csv, or send it through your upload link.` : "";
    throw new ToolError(`The move was not stored: what it cites is not what your files show.\n\n${cites.problems.join("\n\n")}\n\nFind the lines it rests on (get_lines, or read_bank_statement with from_upload), fix rests_on, and send it again.${newer}`);
  }
  const got = await ctx.propose(checked, who);
  if (got?.refused === "daily_cap") throw new ToolError(`The move was not stored: ${got.cap} proposals a day is the limit. Send it tomorrow, or reply to any Hubricon email.`);
  if (!got?.id) throw new Error("mcp_propose returned no id");
  const ref = String(got.id).slice(0, 8);
  const checkedLine = [
    cites.checked.length ? `Checked against your files: ${cites.checked.map((c) => `${c.file} line${c.lines.length === 1 ? "" : "s"} ${c.lines.join(", ")}${c.searched ? " (found by searching it)" : ""}`).join("; ")} show what the move says.` : "",
    cites.unchecked.length ? `Not checked here: ${cites.unchecked.map((u) => `rests_on[${u.row}] (${u.why})`).join("; ")}. Hagen reviews every proposal before calling it${cites.unchecked.some((u) => !u.held) ? ", and a move resting on a file Hubricon does not hold waits until that file is shown to him: send it through your upload link, or reply to any Hubricon email with it" : ""}.` : "",
  ].filter(Boolean).join(" ");
  // a payee the move names that the statement on file never shows: likely paid from another account
  let absent = "";
  const statement = cites.unchecked.some((u) => !u.held) ? await onFile(ctx, "bank_statement") : null;
  if (statement?.read) {
    const words = statement.read.rows.map((r) => `${r.description} ${r.payee ?? ""}`.toUpperCase()).join(" ");
    const names = [...new Set(checked.rests_on.flatMap((r) => namesIn(r.says)))];
    if (names.length && !names.some((w) => words.includes(w))) {
      absent = `The bank statement ${statement.passed ? "passed with the move" : "on file"} (${day(statement.read.first)} to ${day(statement.read.last)}) shows no ${names.slice(0, 3).join(", ")}: paid from another account or card? Send that statement through your upload link and the move's lines can be checked.`;
    }
  }
  // a cut graded on the saving alone counts only one side of it
  // a grade that already names a second measure (money in, jobs, calls) counts both sides, and is not warned
  const savingOnly = checked.kind === "cost" && checked.grade.kind === "direct" && /\b(?:drop|cancel|stop|cut|end|quit)\b/i.test(checked.move)
    && !/\b(?:money in|money that came in|deposits?|jobs?|calls?|bookings?|booked|revenue|sales|invoiced|leads?)\b/i.test(checked.grade.on.replace(/\bthe [a-z ]*charge stops\b/i, ""))
    ? "Graded on the saving only: what the move may cost you (calls or jobs missed without it, say) is not in this grade. To count that side too, name a second measure in grade.on, such as money in over the same weeks, and send it again."
    : "";
  // two shapes Hagen looks at twice: an expected figure at the very top of an uncertain range, and a price graded as a bank line
  const topEnd = checked.expected_usd === checked.high_usd && checked.low_usd < checked.high_usd && checked.grade.kind !== "direct"
    ? "The expected figure is the top of its range: the best case, not the middle. If that is not meant, send it again with the expected dollars inside the range." : "";
  const priceDirect = checked.kind === "price" && checked.grade.kind === "direct"
    ? "A price move graded direct counts what came in, not what the raise did: price_realised reads the price paid and the jobs done, 6 weeks after against 6 before, and is the grade a price usually takes." : "";
  const text = join(
    `## Proposal ${ref} is with Hagen`,
    `**${checked.move}**`,
    `Expected ${usd(checked.expected_usd)}${per(checked)}, in a range of ${usd(checked.low_usd)} to ${usd(checked.high_usd)}${per(checked)}; graded ${checked.grade.kind.replace(/_/g, " ")} on ${checked.grade.on}, by ${day(checked.grade.by)}.${who ? ` Advised by: ${String(who).slice(0, 200)}.` : ""}`,
    checkedLine,
    absent,
    savingOnly,
    topEnd,
    priceDirect,
    "It is a proposal, not a call: nothing is sealed, sent or charged. If Hagen calls it, it is written on your Record with its dollars and range, sealed before you make the move and emailed to you, then graded on your numbers by the day above. Either way my_record shows where it stands, with any word from Hagen.",
  );
  return { text, data: { proposal: ref, status: "waiting", move: checked, source: who ?? null, sealed: false, checked_against_files: cites.checked, not_checked: cites.unchecked } };
}

/** The proposals block my_record and this_week show. */
export function proposalsBlock(proposals) {
  if (!proposals?.length) return { text: "", data: [] };
  const rows = proposals.slice(0, 15).map((p) => `- ${String(p.move?.move ?? "a move").replace(/[.!?]+$/, "")} (${String(p.id).slice(0, 8)}, sent ${day(p.created_at)}): ${STATUS[p.status] ?? p.status}${p.note ? `. Hagen: ${p.note.replace(/[.!?]+$/, "")}` : ""}.`);
  return {
    text: ["### Moves you proposed", ...rows].join("\n"),
    data: proposals.map((p) => ({ ref: String(p.id).slice(0, 8), move: p.move?.move ?? null, expected_usd: p.move?.expected_usd ?? null, per: p.move?.per ?? null,
      source: p.source ?? null, status: p.status, note: p.note ?? null, sent: p.created_at, decided: p.decided_at ?? null })),
  };
}
