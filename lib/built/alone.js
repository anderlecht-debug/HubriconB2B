/**
 * Software that opens for the business's owner alone (docs/build/BUILDER.md, section 3). Whether it may be shared with staff is one setting,
 * OWNER_SOFTWARE_SHARING in ./live.js, and off is the default: then every store hands out what it holds as if nobody but the owner had ever been
 * named in it, so whatever a manifest, an older version or an earlier opening says, nothing that reads one can let anybody else in.
 *
 *   ownerOnly(store)     the same store, each piece and version of it for the owner alone. Its own `kept` is what is really there
 *   aloneIn(manifest)    a manifest with nobody in it but the owner, as it was sent or as it is kept. Nothing it says of who may do what is left
 *   aloneFiles(files)    -> { files, said: whether somebody else stood in the manifest }
 *   mayShare(store)      whether anybody but the owner may be let in at all. Anything but a plain yes is a no
 * What is written meanwhile is written for the owner alone, and who sees the money in it is left unanswered: with sharing on later, a new version is
 * needed to open anything to anybody, and the owner is asked about all of it then.
 */
const isObject = (x) => x !== null && typeof x === "object" && !Array.isArray(x), each = (xs, f) => (Array.isArray(xs) ? xs.map((x) => (isObject(x) ? f(x) : x)) : xs);
const none = (x, k) => (x[k] === undefined ? x : { ...x, [k]: [] });
export function aloneIn(m) {
  if (!isObject(m)) return m;
  const out = { ...m, open_to: [] };
  if (m.changes) out.changes = each(m.changes, (c) => ({ ...c, roles: [] }));
  if (m.adds) out.adds = each(m.adds, (k) => (isObject(k.signs) ? { ...k, signs: Object.fromEntries(Object.entries(k.signs).map(([s, x]) => [s, isObject(x) ? { ...x, roles: [] } : x])) } : k));
  if (m.rules) out.rules = each(m.rules, (r) => none(r, "ask"));
  if (m.reminders) out.reminders = each(m.reminders, (r) => ({ ...r, to: ["owner"] }));
  return out;
}
const others = (m) => isObject(m) && [m.open_to, ...each(m.changes ?? [], (c) => c.roles), ...each(m.adds ?? [], (k) => Object.values(isObject(k.signs) ? k.signs : {}).flatMap((x) => x?.roles ?? [])), ...each(m.rules ?? [], (r) => r.ask), ...each(m.reminders ?? [], (r) => (Array.isArray(r.to) ? r.to.filter((t) => t !== "owner") : []))].some((x) => Array.isArray(x) && x.length > 0);
export function aloneFiles(files) {
  let m; try { m = JSON.parse(files["manifest.json"]); } catch { return { files, said: false }; }
  return isObject(m) ? { files: { ...files, "manifest.json": JSON.stringify(aloneIn(m), null, 2) }, said: others(m) } : { files, said: false };
}
/** Whom the owner chose is dropped with the rest. A reminder nobody was to hear stays one nobody hears. */
const pieceAlone = (p) => { if (!p) return p; const { let_in, hide_money, remind_to, ...x } = p; return { ...x, ...(remind_to ? { remind_to: Object.fromEntries(Object.entries(remind_to).map(([k, r]) => [k, { to: r.to?.length ? ["owner"] : [] }])) } : {}) }; };
const versionAlone = (v) => (v?.manifest ? { ...v, manifest: aloneIn(v.manifest) } : v);
export const ownerOnly = (store) => ({
  ...store, sharing: false, kept: store,
  pieces: async (...a) => (await store.pieces(...a)).map(pieceAlone), piece: async (...a) => pieceAlone(await store.piece(...a)), version: async (...a) => versionAlone(await store.version(...a)),
  addVersion: async (...a) => { const r = await store.addVersion(...a); return { ...r, piece: pieceAlone(r.piece), version: versionAlone(r.version) }; },
  commit: (id, c) => store.commit(id, c.piece?.set ? { ...c, piece: { ...c.piece, set: { ...c.piece.set, ...("hide_money" in c.piece.set ? { hide_money: null } : {}), ...("let_in" in c.piece.set ? { let_in: [] } : {}) } } } : c),
  ...(store.open ? { open: () => ownerOnly(store.open()) } : {}),
});
export const mayShare = (store) => store?.sharing === true;
