/**
 * The last file of each dated kind the owner sent, and whether it can still be taken back out (lib/file_history.js marks
 * what it did). The record sits in setup, last_files: { invoices: { name, lines, at, first, was: { name, at } } }.
 *
 *   lastFile(inputs, setup, kind) -> the record, or null: none kept, or the lines have changed hands since
 *
 * Pure, and small enough for the views to read.
 */
export const DATED_KINDS = ["invoices", "bills", "statement"];

export function lastFile(inputs, setup, kind) {
  const x = DATED_KINDS.includes(kind) ? setup?.last_files?.[kind] : null, at = inputs?.received?.[kind];
  const rows = { invoices: inputs?.rows, bills: inputs?.bills, statement: inputs?.statement }[kind];
  // a connection's lines among them (lib/live_run.js) are laid over the owner's own, and not to be taken apart here
  return x && at && Date.parse(x.at) === Date.parse(at) && rows?.length && !rows.some((r) => r.src) ? x : null;
}
