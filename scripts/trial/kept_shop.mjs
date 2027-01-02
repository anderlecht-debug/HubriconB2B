/**
 * An invented shop over the real route with files of its own on the map, and software written for a list of them, filled from it and turned on, for the tests of what is said
 * once that software keeps the list (lib/built/live_lists.js, lib/built/newer_file.js). Every shop, name and day is the test's own.
 *
 *   keptShop({ [file]: text | { [tab]: text } } | (day) => those, more of appOf)   -> { app, today, day(n), ask(body, as, q), screen(q, as), setup(), drop(files, as), kindOf(file, has), build(manifest, more) -> pid, made(body, as), rows(kind) }
 */
import { ontologyOf } from "../../lib/ontology.js";
import { checkFiles } from "../../lib/built/check.js";
import { writeVersion } from "../../lib/built/door.js";
import { fillFromMap } from "../../lib/built/fill.js";
import { newStore } from "./built_stores.mjs";
import { appOf } from "./serve.mjs";

export const wordsOf = (html) => String(html).replace(/<[^>]+>/g, " ").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

/** A file is its one sheet, or its tabs by name: { [tab]: text }. */
export const tabsOf = (file) => (typeof file === "string" ? [{ name: "", text: file, marks: {} }] : Object.entries(file).map(([name, text]) => ({ name, text, marks: {} })));

export async function keptShop(files, more = {}) {
  const store = newStore(), app = await appOf({ fresh: true, built: store, ...more }), cookies = {}, built = app.built ?? store;
  const door = async (as) => (cookies[as] ??= (await app.fetch(new Request(`http://127.0.0.1/${as ? `as/${as}` : ""}`))).headers.get("set-cookie").split(";")[0]);
  const ask = async (body, as = "", q = "") => { const r = await app.fetch(new Request(`http://127.0.0.1/api/owner${q}`, { method: body ? "POST" : "GET", headers: { cookie: await door(as), origin: "http://127.0.0.1", host: "127.0.0.1", "content-type": "application/json", "sec-fetch-site": "same-origin" }, ...(body ? { body: JSON.stringify(body) } : {}) })); return { status: r.status, ...(await r.json()) }; };
  const good = async (body, as) => { const r = await ask(body, as); if (r.status !== 200) throw new Error(`${r.status} ${r.say ?? JSON.stringify(r).slice(0, 400)}`); return r; };
  const setup = async () => (await app.store.inputs(app.id)).setup, now = () => new Date(app.now?.() ?? Date.now()), today = now().toISOString().slice(0, 10), day = (n) => new Date(Date.parse(today) + n * 86400000).toISOString().slice(0, 10);
  const drop = (more, as) => good({ drop: { do: "in", files: Object.entries(more).map(([name, text]) => ({ name, at: null, sheets: tabsOf(text) })) } }, as);
  await drop(typeof files === "function" ? files(day) : files);
  const made = async (body, as) => good({ made: body }, as);
  return {
    app, ask, good, setup, today, day, drop, made, store: built,
    screen: async (q = "", as = "") => (await ask(null, as, `?business=${encodeURIComponent(q)}`)).html,
    kindOf: async (file, has = null) => { const s = await setup(); return Object.entries(s.pile).find(([id, p]) => p.files.includes(file) && (has == null || s.entered[id].some((r) => Object.values(r).includes(has))))[0]; },
    async build(manifest, { on = true, open_to = [] } = {}) {
      const inputs = await app.store.inputs(app.id), map = ontologyOf(inputs, today), at = now().toISOString(), m = { does: `Keeps ${manifest.adds[0].plural.toLowerCase()}.`, reads: {}, changes: manifest.adds.map((k) => ({ kind: k.id, may: ["add", "edit", "remove"], roles: open_to })), open_to, ...manifest };
      const all = { "manifest.json": JSON.stringify(m), "index.html": "<main></main>", "app.js": "// nothing" }, c = checkFiles(all, { map }); if (c.say?.length) throw new Error([c.say].flat().join(" "));
      const { piece } = await writeVersion(built, app.id, { piece: null, was: null, manifest: c.manifest, files: all, said: "", at, asked: [] });
      await fillFromMap({ built: { store: built }, clientId: app.id, pid: piece.id, map, setup: inputs.setup, me: { id: "owner", name: "The owner" }, at: now() });
      if (on) await made({ do: "on", piece: piece.id, n: 1, keep: true, ...(open_to.length ? { open_to } : {}) }); return piece.id;
    },
    rows: async (kind) => (await built.entries(app.id, [kind])).filter((e) => !e.gone),
  };
}
