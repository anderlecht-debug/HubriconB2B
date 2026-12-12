// Loaded with --import by CI's "another day, another time zone" job: every clock the tests read runs
// HUBRICON_SHIFT_DAYS days ahead. CLAUDE.md: "A test that passes today and fails next month is a bug in the
// test." This makes that rule a run instead of a sentence: a test that reads the real clock without pinning
// its day fails here first.
const ms = Number(process.env.HUBRICON_SHIFT_DAYS || 0) * 86400000;
if (ms) {
  const Real = Date;
  globalThis.Date = class extends Real {
    constructor(...a) { if (a.length === 0) super(Real.now() + ms); else super(...a); }
    static now() { return Real.now() + ms; }
  };
}
