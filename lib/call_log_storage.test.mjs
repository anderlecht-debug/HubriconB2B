// The log's place in the browser's storage. Every page opened from disk shares one storage, so an older
// build of the page can run next to this one. Every call here is MADE UP.
//   npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { LOG_KEY, OLD_LOG_KEY, MOVED_NOTE, migrateLog } from "./call_log.js";

const fake = (init = {}) => { const m = new Map(Object.entries(init)); return { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => void m.set(k, String(v)) }; };
const call = (n) => ({ id: `c${n}`, at: "2026-11-30T10:00:00.000Z", key: `214555${String(n).padStart(4, "0")}`, name: `MADE-UP Air ${n}`, stage: "owner", words: `MADE-UP words ${n}` });

// a model of the older builds' storage code, after b4e115f (bare list) and fda1bba (v3 under the old key)
function olderBuild(storage, shape) {
  let unreadable = false;
  const readLog = () => {
    try {
      const v = JSON.parse(storage.getItem(OLD_LOG_KEY) ?? "[]");
      if (shape === "list") { if (Array.isArray(v)) return v; throw new Error("not a list"); }
      if (Array.isArray(v)) return v;
      if (v && Array.isArray(v.log)) return v.log;
      throw new Error("not a log");
    } catch { unreadable = true; return []; }
  };
  const change = (fn) => { const log = readLog(); if (unreadable) return false; fn(log); storage.setItem(OLD_LOG_KEY, JSON.stringify(shape === "list" ? log : { v: 3, log, cleared: null })); return true; };
  return { change, readLog, isUnreadable: () => unreadable };
}

test("a v2 list moves to the new key exactly, once, and the old key holds a note that is not a log", () => {
  const log = [call(1), call(2), call(3)];
  const s = fake({ [OLD_LOG_KEY]: JSON.stringify(log) });
  assert.equal(migrateLog(s), "moved");
  assert.deepEqual(JSON.parse(s.getItem(LOG_KEY)), { v: 3, log, cleared: null });
  assert.equal(JSON.parse(s.getItem(OLD_LOG_KEY)), MOVED_NOTE);
  assert.equal(migrateLog(s), "fresh", "the second load moves nothing");
  assert.deepEqual(JSON.parse(s.getItem(LOG_KEY)).log, log);
});

test("a v3 log kept under the old key moves with its clearing", () => {
  const cleared = { through: "2026-11-01T00:00:00.000Z", leads: {} };
  const s = fake({ [OLD_LOG_KEY]: JSON.stringify({ v: 3, log: [call(1)], cleared }) });
  assert.equal(migrateLog(s), "moved");
  assert.deepEqual(JSON.parse(s.getItem(LOG_KEY)), { v: 3, log: [call(1)], cleared });
});

test("an older build, bare-list or v3 shaped, finds the note unreadable and writes nothing to the log", () => {
  for (const shape of ["list", "v3"]) {
    const s = fake({ [OLD_LOG_KEY]: JSON.stringify([call(1), call(2)]) });
    migrateLog(s);
    const before = s.getItem(LOG_KEY), note = s.getItem(OLD_LOG_KEY);
    const old = olderBuild(s, shape);
    assert.equal(old.change((l) => l.push(call(9))), false);
    assert.ok(old.isUnreadable());
    assert.equal(s.getItem(LOG_KEY), before);
    assert.equal(s.getItem(OLD_LOG_KEY), note);
  }
});

test("even an older build that overwrites the old key (its clear step does) cannot touch the new log, and nothing it wrote is lost", () => {
  const s = fake({ [OLD_LOG_KEY]: JSON.stringify([call(1), call(2)]) });
  migrateLog(s);
  const before = s.getItem(LOG_KEY);
  s.setItem(OLD_LOG_KEY, JSON.stringify([]));           // b4e115f's archiveOld: setItem with no read check
  assert.equal(s.getItem(LOG_KEY), before);
  s.setItem(OLD_LOG_KEY, JSON.stringify([call(7)]));    // a call an older page logged since
  assert.equal(migrateLog(s), "moved");
  assert.deepEqual(JSON.parse(s.getItem(LOG_KEY)).log.map((e) => e.id), ["c1", "c2", "c7"]);
  assert.equal(JSON.parse(s.getItem(OLD_LOG_KEY)), MOVED_NOTE);
});

test("a fresh browser gets the note; an old key that is neither log nor note is left alone", () => {
  const s = fake();
  assert.equal(migrateLog(s), "fresh");
  assert.equal(JSON.parse(s.getItem(OLD_LOG_KEY)), MOVED_NOTE);
  assert.equal(s.getItem(LOG_KEY), null);
  const bad = fake({ [OLD_LOG_KEY]: "{not json" });
  assert.equal(migrateLog(bad), "unreadable");
  assert.equal(bad.getItem(OLD_LOG_KEY), "{not json");
  assert.equal(bad.getItem(LOG_KEY), null);
});

import { textTarget, smsHref, toCsv, readExport } from "./call_log.js";
import { readFileSync } from "node:fs";
import { pageHtml } from "./call_log_page.js";

test("the text goes to his cell when one is typed, else the list number, and says which", () => {
  const a = textTarget("(972) 555-0142", "214-555-0101");
  assert.equal(a.href, smsHref("9725550142"));
  assert.equal(a.used, "cell");
  assert.match(a.which, /his cell, \(972\) 555-0142/);
  const b = textTarget("", "214-555-0101");
  assert.equal(b.href, smsHref("2145550101"));
  assert.match(b.which, /^the list number: \(214\) 555-0101/);
  const c = textTarget("555", "214-555-0101");
  assert.equal(c.used, "list");
  assert.match(c.which, /not 10 digits/);
});

test("the cell survives an export and an import, and the page keeps its log under the new key only", () => {
  const e = { id: "c1", at: "2026-11-30T10:00:00.000Z", day: "2026-11-30", hour: 10, key: "2145550101", name: "MADE-UP Air", stage: "reached", cell: "972-555-0142" };
  assert.equal(readExport(toCsv([e])).log[0].cell, "972-555-0142");
  const html = pageHtml({ libSource: readFileSync(new URL("./call_log.js", import.meta.url), "utf8") });
  assert.match(html, /id="cell"/);
  assert.match(html, /migrateLog\(localStorage\)/);
  assert.doesNotMatch(html.slice(html.indexOf("const EMBEDDED")), /localStorage\.(get|set)Item\(OLD_LOG_KEY/);
});

test("a browser with no room for a second copy changes nothing and says so", () => {
  const s = fake({ [OLD_LOG_KEY]: JSON.stringify([call(1)]) });
  const set = s.setItem; s.setItem = (k, v) => { if (k === LOG_KEY) throw new Error("QuotaExceededError"); set(k, v); };
  const before = s.getItem(OLD_LOG_KEY);
  assert.equal(migrateLog(s), "nospace");
  assert.equal(s.getItem(OLD_LOG_KEY), before);
  assert.equal(s.getItem(LOG_KEY), null);
});
