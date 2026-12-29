/**
 * The store of lib/built/store.js over the database (docs/build/BUILDER.md, section 7; supabase/migrations/20261223000002_owner_software.sql). The same
 * calls with the same answers, held to it by one test file run on both (lib/built/store.test.mjs).
 *
 *   databaseBuilt(db, { sharing })    db: the server's own supabase-js client. For the owner alone unless sharing is true (./alone.js)
 *   tablesThere(db)        whether the tables are in the database yet
 *
 * Every read and every write names the business. What has to happen whole is one database function, so a server that stops half way leaves nothing half
 * written. The database hands over 1,000 lines at most and says nothing of the rest, so every list is read a page at a time.
 */
import { fold } from "../trade_words.js";
import { ownerOnly } from "./alone.js";
import { Changed, Signed, tidy } from "./store.js";

const PAGE = 1000, BIG = 2000;   // BIG: a page that comes as one value, which the limit on lines doesn't touch
const MISSING = new Set(["42P01", "42883", "PGRST202", "PGRST205"]);
const iso = (t) => (t == null ? null : new Date(t).toISOString());
const numberOf = (id, letter) => { const n = new RegExp(`^${letter}(\\d{1,15})$`).exec(String(id ?? ""))?.[1]; return n ? Number(n) : null; };
async function got(q) {
  const { data, error } = await q;
  if (!error) return data;
  if (error.code === "HB001") throw new Signed(String(error.message).replace(/^.*?signed: /, ""));
  throw Object.assign(new Error(`owner's software: ${error.message}`), { code: error.code });
}
/** Every line of a list. ask: (after) => a query for up to PAGE of them past that one, in order of `by`. */
async function every(ask, by = "seq", page = PAGE) {
  for (const out = []; ;) { const rows = await got(ask(out.length ? out.at(-1)[by] : -1).limit(page)); out.push(...rows); if (rows.length < page) return out; }
}

const pieceOf = (r) => ({ id: r.id, on: r.on_version, draft: r.draft_version, before: r.on_before, latest: r.latest, rev: r.rev, made_at: iso(r.made_at), taken_out_at: iso(r.taken_out_at), name: r.name, does: r.does, changed_at: iso(r.changed_at), ...(r.hide_money ? { hide_money: r.hide_money } : {}), ...(r.let_in ? { let_in: r.let_in } : {}), ...(r.remind_to ? { remind_to: r.remind_to } : {}), ...(r.asked ? { asked: r.asked } : {}) });
const versionOf = (r) => ({ n: r.n, manifest: r.manifest, ...(r.files ? { files: r.files } : {}), said: r.said, had: r.had, made_at: iso(r.made_at) });
const entryOf = (r) => ({ kind: r.kind, key: r.key, name: r.name, row: r.row, by: r.made_by, day: r.made_day, made_at: iso(r.made_at), ...(r.books ? { books: r.books } : {}), ...(r.signed ? { signed: r.signed } : {}), ...(r.brought ? { brought: r.brought } : {}), ...(r.wrote ? { wrote: r.wrote } : {}), ...(r.came ? { came: r.came } : {}), ...(r.agreed ? { agreed: r.agreed } : {}), gone: Boolean(r.gone_at), rev: r.rev });
const triedOf = (r) => ({ ...entryOf(r), ...(r.ties ? { ties: r.ties } : {}), rev: `t${r.rev}`, base: r.base_rev, piece: r.piece_id });
const saveOf = (r) => ({ piece: r.piece_id, version: r.version, person: r.person_id, by: r.by, at: iso(r.at), ...(r.what ? { what: r.what } : {}), ...(r.of ? { of: r.of } : {}), ...(r.sheet ? { sheet: r.sheet } : {}), changes: [], id: `s${r.n}`, ...(r.tried ? { tried: true } : {}), revs: {} });
const COLUMN = { on: "on_version", draft: "draft_version", before: "on_before", hide_money: "hide_money", let_in: "let_in", remind_to: "remind_to", asked: "asked", taken_out_at: "taken_out_at", name: "name", does: "does" };
const put = (e) => ({ kind: e.kind, key: e.key, name: e.name, folded: fold(e.name), row: e.row, by: e.by ?? null, day: e.day ?? null, made_at: e.made_at ?? null, gone: Boolean(e.gone), ...(e.books ? { books: e.books } : {}), ...(e.signed ? { signed: e.signed } : {}), ...(e.brought ? { brought: e.brought } : {}), ...(e.wrote ? { wrote: e.wrote } : {}), ...(e.came ? { came: e.came } : {}), ...(e.agreed ? { agreed: e.agreed } : {}), ...(e.ties ? { ties: e.ties } : {}) });
const stampOf = (s) => (s == null ? null : numberOf(String(s).replace("built ", "s"), "s") ?? -1);
const parted = (at) => { const i = at.indexOf("/"); return [at.slice(0, i), at.slice(i + 1)]; };
const some = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v != null && !(Array.isArray(v) && !v.length)));

/** The tables come in one file, in one step: when one is there they all are. Only a table that isn't there is a no; anything else gone wrong is thrown. */
export async function tablesThere(db) {
  const { error } = await db.from("built_business").select("client_id").limit(1);
  if (!error) return true;
  if (MISSING.has(error.code) || /could not find the (table|function)|does not exist/i.test(error.message ?? "")) return false;
  throw new Error(`owner's software: ${error.message}`);
}

export function databaseBuilt(db, { sharing = false } = {}) {
  const from = (id, table, cols) => db.from(table).select(cols).eq("client_id", id), call = (fn, args) => got(db.rpc(fn, args));
  /** What stands entered, or tried, as it was at one moment: read again when something was kept between two pages. */
  async function standing(id, tried, kinds) {
    for (let turn = 0; ; turn += 1) {
      let stamp, out = [], page;
      do { page = await call("built_page", { p_client: id, p_tried: tried, p_kinds: kinds, p_kind: out.at(-1)?.kind ?? "", p_key: out.at(-1)?.key ?? "", p_most: BIG }); stamp = out.length ? stamp : page.stamp; out.push(...page.rows); } while (page.rows.length === BIG && (page.stamp === stamp || turn >= 4));
      if (page.stamp === stamp || turn >= 4) return out.sort((a, b) => a.seq - b.seq).map(tried ? triedOf : entryOf);   // in the order they were first entered
    }
  }
  /** Each save with what it changed. */
  async function changed(id, rows, { kind = null, key = null, brief = false, standing: only = false } = {}) {
    const out = rows.map(saveOf), by = new Map(rows.map((r, i) => [r.n, out[i]])); let last = null, page;
    if (rows.length) do {
      page = (await call("built_changes_page", { p_client: id, p_saves: rows.map((r) => r.n), p_kind: kind, p_key: key, p_brief: brief, p_standing: only, p_after_save: last?.save_n ?? -1, p_after_ord: last?.ord ?? -1, p_most: BIG })).rows; last = page.at(-1);
      for (const c of page) { const s = by.get(c.save_n); s.changes.push({ kind: c.kind, key: c.key, ...(c.followed ? { followed: true } : {}), ...(brief ? {} : { before: c.before, after: c.after }) }); if (c.rev != null) s.revs[`${c.kind}/${c.key}`] = c.rev.startsWith("t") ? c.rev : Number(c.rev); }
    } while (page.length === BIG);
    return out;
  }
  const s = {
    async pieces(id) { return (await every((after) => from(id, "built_pieces", "*").gt("seq", after).order("seq"))).map(pieceOf); },
    async piece(id, pid) { const r = await got(from(id, "built_pieces", "*").eq("id", String(pid)).maybeSingle()); return r ? pieceOf(r) : null; },
    async version(id, pid, n, { files = true } = {}) { if (!Number.isInteger(n)) return null; const r = await got(from(id, "built_versions", files ? "*" : "n, manifest, said, had, made_at").eq("piece_id", String(pid)).eq("n", n).maybeSingle()); return r ? versionOf(r) : null; },
    async addVersion(id, { piece = null, was = null, manifest, files, said = "", at, moved = [], stamp = null, asked = [] }) {
      const r = await call("built_add_version", { p_client: id, p: { ...tidy({ ...some({ asked, piece, was, stamp: stampOf(stamp), name: manifest.name, does: manifest.does }), manifest, said, at, moved: moved.map((e) => ({ kind: e.kind, key: e.key, rev: e.rev, name: e.name, folded: fold(e.name), row: e.row })) }), files } });
      if (r.changed) throw new Changed(r.changed);
      return { piece: pieceOf(r.piece), version: await s.version(id, r.piece.id, r.n) };
    },
    async entries(id, kinds) { return kinds.length ? standing(id, false, kinds) : []; },
    async gone(id, kind) { return (await every((after) => from(id, "built_entries", "*").eq("kind", kind).not("gone_at", "is", null).gt("seq", after).order("seq"))).map(entryOf); },
    async tried(id) { return standing(id, true, []); },
    async marks(id, kinds = null) { return Object.fromEntries((await every((after) => { const q = from(id, "built_kinds", "seq, kind, marks").gt("seq", after).order("seq"); return kinds ? q.in("kind", kinds) : q; })).map((r) => [r.kind, r.marks]).sort(([a], [b]) => (a < b ? -1 : 1))); },
    async numbers(id) { return Object.fromEntries((await got(from(id, "built_numbers", "kind, property, next").order("kind").order("property").limit(PAGE))).map((r) => [`${r.kind}/${r.property}`, r.next])); },
    async history(id, kind, key = null, { tried = false, n = 100 } = {}) { return changed(id, (await call("built_history", { p_client: id, p_kind: kind, p_key: key, p_tried: tried, p_n: n })).rows, { kind, key, standing: true }); },
    async commit(id, { expect = [], puts = [], piece = null, version = null, save = null, tried = null, clear = [], numbers = [], under = null, stamp = null, kinds = {} }) {
      const r = await call("built_commit", { p_client: id, p: tidy(some({ tried, stamp: stampOf(stamp), under, kinds: Object.entries(kinds).filter(([, ms]) => ms.length).map(([kind, marks]) => ({ kind, marks })), expect: expect.map((e) => ({ kind: e.kind, key: e.key, rev: e.rev ?? null })), puts: puts.map(put), numbers: numbers.map((x) => { const [kind, property] = parted(x.at); return { kind, property, was: x.was ?? null, next: x.next, back: x.back === true }; }),
        clear: clear.map((k) => { const [kind, key] = parted(k); return { kind, key }; }), save, version: version && [version].flat().map((x) => ({ piece: x.piece, n: x.n, set: some(x.set) })),
        piece: piece && { id: piece.id, rev: piece.rev, set: Object.fromEntries(Object.entries(piece.set).map(([k, v]) => { if (!COLUMN[k]) throw new Error(`a piece has no ${k}`); return [COLUMN[k], v]; })) } })) });
      if (r.changed) throw new Changed(r.changed);
      return { save: r.save };
    },
    async saves(id, pid, n = 50, { what = null, brief = false } = {}) {
      const rows = [];
      while (rows.length < n) { let q = from(id, "built_saves", "*").eq("piece_id", String(pid)); if (what) q = q.in("what", what); if (rows.length) q = q.lt("n", rows.at(-1).n); const most = Math.min(PAGE, n - rows.length), page = await got(q.order("n", { ascending: false }).limit(most)); rows.push(...page); if (page.length < most) break; }
      return changed(id, rows, { brief });
    },
    async behind(id, pid) { return (await got(from(id, "built_saves", "n, what, sheet").eq("piece_id", String(pid)).in("what", ["on", "behind"]).order("n"))).filter((r) => r.sheet).map((r) => ({ id: `s${r.n}`, what: r.what, sheet: r.sheet })); },
    async save(id, sid) { const n = numberOf(sid, "s"), r = n && await got(from(id, "built_saves", "*").eq("n", n).maybeSingle()); return r ? (await changed(id, [r]))[0] : null; },
    async ask(id, pid, n, at) { return call("built_ask", { p_client: id, p_piece: pid, p_n: n, p_at: at }); },
    // one statement, which looks and writes together: an answer to an older question never lands on a newer one
    async report(id, pid, n, turn, report, pictures = null, at = null) { await got(db.from("built_runs").update({ report: tidy(report), answered: turn, pictures: pictures?.length ? pictures : null, pictured_at: pictures?.length ? at : null }).eq("client_id", id).eq("piece_id", pid).eq("n", n).gte("asked", turn).lt("answered", turn)); },
    /** Taken once: they are gone from here as they are handed over. */
    async pictures(id, pid, n) { const r = await got(from(id, "built_runs", "pictures").eq("piece_id", pid).eq("n", n).maybeSingle()); if (r?.pictures) await got(db.from("built_runs").update({ pictures: null, pictured_at: null }).eq("client_id", id).eq("piece_id", pid).eq("n", n)); return r?.pictures ?? []; },
    async run(id, pid, n) { const r = await got(from(id, "built_runs", "asked, answered, asked_at, report, pictured_at").eq("piece_id", pid).eq("n", n).maybeSingle()); return r ? { asked: r.asked, answered: r.answered, at: iso(r.asked_at), ...(r.pictured_at ? { pictured: iso(r.pictured_at) } : {}), ...(r.answered ? { report: r.report } : {}) } : null; },
    async hold(id, piece, files) { return `h${await call("built_hold", { p_client: id, p_piece: piece ?? null, p_files: files })}`; },
    async held(id, hid) { const n = numberOf(hid, "h"), r = n && await got(from(id, "built_held", "piece_id, files").eq("n", n).maybeSingle()); return r ? { piece: r.piece_id, files: r.files } : null; },
    async putSheet(id, x) { const t = tidy(x); return `f${await call("built_put_sheet", { p_client: id, p_name: t.name, p_sheets: t.sheets, p_at: t.at, p_by: t.by ?? null })}`; },
    async sheets(id, { names = false } = {}) { return (await got(from(id, "built_sheets", names ? "n, name, at, by" : "*").order("n").limit(PAGE))).map((r) => ({ name: r.name, ...(names ? {} : { sheets: r.sheets }), at: iso(r.at), by: r.by, id: `f${r.n}` })); },
    async dropSheet(id, sid) { const n = numberOf(sid, "f"); if (n) await got(db.from("built_sheets").delete().eq("client_id", id).eq("n", n)); },
    async seen(id, at, piece = null) { await got(db.from("built_business").upsert({ client_id: id, seen_at: at, seen_on: piece }, { onConflict: "client_id" })); },
    async screen(id) { const r = await got(from(id, "built_business", "seen_at, seen_on").maybeSingle()); return r?.seen_at ? { at: iso(r.seen_at), piece: r.seen_on } : null; },
    async failed(id, f) {
      const t = tidy(f); await got(db.from("built_failures").insert({ client_id: id, piece_id: t.piece, n: t.n ?? null, at: t.at, what: t.what ?? null, said: t.said ?? null, by: t.by ?? null }));
      const [old] = await got(from(id, "built_failures", "seq").order("seq", { ascending: false }).range(500, 500)); if (old) await got(db.from("built_failures").delete().eq("client_id", id).lte("seq", old.seq));
    },
    async failures(id, pid = null) { return (await every((after) => { const q = from(id, "built_failures", "*").gt("seq", after).order("seq"); return pid == null ? q : q.eq("piece_id", String(pid)); })).map((r) => ({ piece: r.piece_id, n: r.n, at: iso(r.at), what: r.what, said: r.said, by: r.by })); },
    async reminding() { return call("built_reminding", {}); },
    async reminded(id, { day = null } = {}) { const r = await call("built_reminded_of", { p_client: id, p_day: day }); return { day: r.day, ...(r.ended ? { ended: true } : {}), said: r.said.map(([piece, rule, subject, due, on, sent]) => ({ piece, rule, subject, due, day: on, sent })) }; },
    async remind(id, { day, was, marks = [], clear = [] }) { return call("built_remind", { p_client: id, p: { day, ...some({ was, marks: tidy(marks), clear }) } }); },
    async remindSent(id, day) { await got(db.from("built_reminded").update({ sent: true }).eq("client_id", id).eq("said_day", day)); },
    async stamp(id) { return `built ${(await got(from(id, "built_business", "stamp").maybeSingle()))?.stamp ?? 0}`; },
    async all(id) {
      const versions = await every((after) => from(id, "built_versions", "*").gt("seq", after).order("seq"), "seq", 20), entries = await every((after) => from(id, "built_entries", "*").gt("seq", after).order("seq")), saves = await every((after) => from(id, "built_saves", "*").gt("n", after).order("n"), "n");
      return { reminded: await s.reminded(id), sheets: await s.sheets(id), pieces: await s.pieces(id), versions: versions.map((r) => ({ piece: r.piece_id, ...versionOf(r) })), entries: entries.map(entryOf), tried: await s.tried(id), numbers: await s.numbers(id), kinds: await s.marks(id), saves: await changed(id, saves), failures: await s.failures(id) };
    },
    async wipe(id) { await call("built_wipe", { p_client: id }); },
  };
  /** Another server on the same store. */
  s.open = () => databaseBuilt(db, { sharing: true });
  s.sharing = true;
  return sharing === true ? s : ownerOnly(s);
}
