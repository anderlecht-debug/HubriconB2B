/**
 * Built once an owner has many tools on (docs/build/SHAPE.md): its table (lib/built_table.js) stands in the groups the owner
 * names, with a box to look through it (assets/shelf.js, as they type). lib/shelf.js puts a tool in a group. The browser
 * loads it, so it imports nothing of the server's.
 *
 *   MANY                 past this many, the table has the box and the groups
 *   groupsOf(lists)      the groups in use, by name, each spelled as it was first
 */

export const MANY = 6;
/** Words as assets/shelf.js reads what is typed. */
export const plain = (s) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
export const same = (a, b) => String(a ?? "").trim().toLowerCase() === String(b ?? "").trim().toLowerCase();

export const groupsOf = (lists) => [...new Map(lists.map((o) => o.group).filter(Boolean).map((g) => [g.toLowerCase(), g]).reverse()).values()].sort((a, b) => a.localeCompare(b));
