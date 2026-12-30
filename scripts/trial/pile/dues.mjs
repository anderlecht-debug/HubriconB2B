/**
 * Invented job boards and work logs with days gone by on them, each beside what is true of every line (scripts/trial/due_bench.mjs).
 *
 *   dueSheets({ set, count, seed }) -> [{ name, sort, file (book.mjs), past: [what names each line whose day has gone by and nothing on the sheet says is over],
 *                                         over: [what names each line the sheet says is over, its day gone by], quiet: true for an old log nobody marked }]
 *
 * Two sets with their own trades, headings and ways of saying a thing: "a" was worked on, "b" was written with it, before the reader, and only scored.
 * The day is DAY on every one. How a shop is behind and how a log looks are a judgement (inference), not counted from real shops.
 */
export const DAY = "2026-06-10";
const at = (n) => new Date(Date.parse(`${DAY}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10), slash = (d) => `${+d.slice(5, 7)}/${+d.slice(8)}/${d.slice(0, 4)}`;
const dice = (s) => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };

const SETS = {
  a: {
    who: ["Old Mill Antiques", "Harlow Dental", "Ruth Ames", "Closed Loop Farm", "Bay Diner", "St. Anne School", "Posted Land Trust", "Kip Moran", "Delivered Hope Church", "Finch & Sons"],
    what: ["Wing chair", "Booth seats", "Bench cushion", "Finished oak shelf", "Gate panel", "Ottoman", "Ready room door", "Sofa", "Storefront sign", "Handrail"],
    due: ["Promised", "Due", "Due date", "Needed by", "Wanted by", "Finish by", "Deadline"], status: ["Status", "Stage", "Where it is"], notes: ["Notes", "Comments"],
    open: ["Cutting", "On the bench", "In progress", "Waiting on fabric", "Not started", "Sewing", "On hold", ""],
    over: ["Done", "Picked up", "Shipped", "Complete", "Delivered", "Paid", "Installed", "Closed", "Ready", "Cancelled", "Billed"],
    says: ["picked up 6/2", "done, called customer", "shipped 5/28", "ready for pickup", "paid in full", "installed Tuesday", "customer collected it", "sent 6/1", "waiting to be picked up", "invoiced 5/30"],
    aside: ["deposit paid", "proof sent", "fabric delivered", "not ready", "call when ready", "half done", "ready for glaze", "waiting on welt", "sent to plater", "needs legs", "", "", ""],
    finish: ["Done", "Finished", "Shipped", "Picked up", "Date out", "Completed"], steps: ["Cut", "Sewn", "Fabric in?"],
    legend: ["green = picked up", "Yellow = done"], legendNot: ["yellow = rush", "pink = waiting on parts"], tabs: ["Open", "Done"], files: ["Shop board.xlsx", "Work orders.xlsx", "jobs.xlsx"], logs: ["Job log.xlsx", "Work orders 2026.xlsx", "all jobs.xlsx"],
  },
  b: {
    who: ["Shipwright Inn", "Marta Oyelaran", "Sent From Above Florist", "Gorham Water Dist", "The Paid Piper Pub", "Lou Trask", "Ferncliff HOA", "Done Right Plumbing", "Isla Brandt", "Calder Hospital"],
    what: ["Awning 12 ft", "Boat cushion set", "Closed cell pad", "Menu board", "Brass plaque", "Collected works cover", "Radiator shroud", "Hopper", "Bimini top", "Sash x6"],
    due: ["Promise date", "Due by", "Req'd by", "Required", "Date needed", "Customer wants it", "Must ship by", "Due out"], status: ["Progress", "State", "Job status"], notes: ["Remarks", "Anything else"],
    open: ["welding", "at the powder coater", "queued", "need drawings", "wip", "2nd coat", "parts on order", ""],
    over: ["Finished", "Out the door", "P/U", "DONE 6/3", "Handed over", "Void", "Gone", "Complete - inv 2231", "Posted", "Returned to customer"],
    says: ["went out 6/1", "all finished, on the shelf", "they came and got it", "dropped off at site 5/29", "job closed", "cust pd & took it", "fitted 6/4", "mailed Monday", "p/u by Dan", "complete"],
    aside: ["hardware shipped", "will be ready Friday", "didn't get paid for the last one", "frame finished, needs paint", "drawings sent for approval", "1 of 2 done", "paid half", "don't start until measured", "", "", ""],
    finish: ["Finished on", "Delivered", "Out", "Date shipped", "Picked up?", "Complete?"], steps: ["Weld", "Paint", "Material here"],
    legend: ["blue means finished", "grey = gone out"], legendNot: ["orange: hot job", "blue = second shift"], tabs: ["Current", "Finished"], files: ["floor.xlsx", "production list.xlsx", "Repairs.xlsx"], logs: ["Orders since January.xlsx", "job book.xlsx", "Repairs 2025-26.xlsx"],
  },
};
const SORTS = ["status", "notes", "finish", "tick", "struck", "color over", "color other", "color unsaid", "two tabs", "steps", "bare", "clean", "big and behind", "log", "log", "log short", "log marked", "log few marks"];

export function dueSheets({ set = "a", count = 180, seed = 1 } = {}) {
  const S = SETS[set], out = [];
  for (let i = 0; i < count; i += 1) {
    const r = dice(seed * 7919 + i * 104729 + (set === "b" ? 55 : 0)), pick = (xs) => xs[Math.floor(r() * xs.length)], int = (a, b) => a + Math.floor(r() * (b - a + 1)), sort = SORTS[i % SORTS.length];
    const log = sort.startsWith("log"), n = sort === "big and behind" ? int(18, 45) : sort === "log short" ? int(11, 18) : log ? int(24, 110) : int(5, 14), numbered = r() < 0.6, dueH = pick(S.due), noteH = pick(S.notes), isDate = r() < 0.6;
    const back = sort === "log short" ? int(70, 160) : log ? int(150, 500) : 0, days = Array.from({ length: n }, (_, k) => (log ? at(-back + Math.round((back + 9) * k / (n - 1))) : at(int(sort === "big and behind" ? -38 : -20, 24))));
    if (sort === "clean") days.forEach((_, k) => { days[k] = at(int(0, 30)); });
    const past = [], over = [], rows = [], done = [], used = new Set(), finishH = pick(S.finish), statusH = pick(S.status);
    for (let k = 0; k < n; k += 1) {
      let who = pick(S.who), what = pick(S.what); while (!numbered && used.has(who + what)) { who = pick(S.who); what = pick(S.what); if (used.size > 95) what = `${what} ${k}`; } used.add(who + what);
      const id = String(4100 + i * 3 + k), gone = days[k] < DAY, key = numbered ? id : `${what}|${who}`;
      const marks = !["bare", "clean", "log", "log short", "big and behind"].includes(sort), isOver = marks && (gone ? r() < (sort === "log marked" ? 0.93 : sort === "log few marks" ? 0.06 : 0.45) : r() < 0.08), row = { id, who, what, day: isDate ? { day: days[k] } : slash(days[k]), over: isOver, key };
      row.note = ["notes", "log marked", "log few marks"].includes(sort) && isOver ? pick(S.says) : r() < (log ? 0.15 : 0.5) ? pick(S.aside) : "";
      row.status = isOver ? pick(S.over) : pick(S.open); row.finish = isOver ? (/\?$/.test(finishH) || r() < 0.3 ? pick(["x", "yes"]) : isDate ? { day: at(-int(1, 9)) } : slash(at(-int(1, 9)))) : "";
      row.tick = isOver ? "x" : ""; row.steps = S.steps.map((_, s) => (isOver ? "x" : s < 2 && r() < 0.5 ? "x" : ""));
      if (gone && !isOver) past.push(key); if (gone && isOver) over.push(key); rows.push(row); done.push(isOver);
    }
    const cols = [...(numbered ? [["Ticket", (x) => x.id]] : []), ["Customer", (x) => x.who], [pick(["Piece", "Job", "What"]), (x) => x.what], [dueH, (x) => x.day], [noteH, (x) => x.note]];
    if (sort === "status") cols.push([statusH, (x) => x.status]); if (sort === "finish") cols.push([finishH, (x) => x.finish]); if (sort === "tick") cols.push([set === "a" ? "Done?" : "Finished?", (x) => x.tick]);
    if (sort === "steps") S.steps.forEach((h, s) => cols.splice(-1, 0, [h, (x) => x.steps[s]]));
    const colorful = sort.startsWith("color"), other = ["color other", "color unsaid"].includes(sort), hot = other ? rows.map((x) => !x.over && r() < 0.35) : done;
    // where the color means something else nothing says a line is over
    if (other) for (const x of rows) if (x.over) { x.over = false; if (over.includes(x.key)) { over.splice(over.indexOf(x.key), 1); past.push(x.key); } }
    const cell = (x, k, v) => (sort === "struck" && x.over && v !== "" ? { v, struck: true } : colorful && hot[k] && v !== "" ? { v, red: true } : v), line = (x, k) => cols.map(([, f]) => cell(x, k, f(x)));
    const top = [...(r() < 0.5 ? [[pick(["WORK ON THE FLOOR", "Shop list", "This is the only copy"])]] : []), ...(sort === "color over" ? [[pick(S.legend)]] : sort === "color other" ? [[pick(S.legendNot)]] : [])], head = cols.map(([h]) => h), body = rows.map(line);
    const sheets = sort === "two tabs" ? S.tabs.map((name, t) => ({ name, rows: [head, ...body.filter((_, k) => done[k] === Boolean(t))] })).filter((s) => s.rows.length > 1) : [{ name: "Sheet1", rows: [...top, ...(top.length ? [[]] : []), head, ...body] }];
    out.push({ name: `${set}${i} ${sort}`, sort, due: dueH, file: { name: pick(log ? S.logs : S.files), sheets }, past, over, ...(log && sort !== "log marked" ? { quiet: true } : {}), lines: n });
  }
  return out;
}
