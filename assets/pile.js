/**
 * Everything they have, dropped in at once (docs/build/ONTOLOGY.md, "Everything at once"): each file opened in this browser, named on the page with what it
 * holds as it is read, and all of them sent together, so the map is drawn once with everything on it. Their rows go to Hubricon and nowhere else.
 *
 *   filesIn(dataTransfer)   the files let go of on the page, and every file in a folder let go of there, however deep
 *   chosen(files)           the same shape for files or a folder chosen with a button
 *   mountPile({ api, saidAt, landed, signin })  ->  { send(files), sheets(file), back() }
 *     sheets(file)          one file opened: { sheets, filled, ask }
 *     back()                puts the reading back on a page drawn afresh
 *     send(files)           reads and sends the pile. landed(data) once it is on the map
 */
const MOST_FILES = 200, PER_DROP = 30_000_000;
const TOO_MANY = `Not read. ${MOST_FILES} files go in at once: send this one after these.`, TOO_BIG = "Too big to go in with the others. Send it by itself.";
const PAPER = /\.(pdf|eml|jpe?g|png|webp|gif|heic|heif)$/i, HIDDEN = /^(?:\.|~\$|thumbs\.db$|desktop\.ini$)/i;
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const n = (x) => x.toLocaleString("en-US"), many = (x, one) => `${n(x)} ${x === 1 ? one : `${one}s`}`;

async function inside(entry, at, out) {
  if (HIDDEN.test(entry.name) || out.length > MOST_FILES * 5) return;
  if (entry.isFile) { const file = await new Promise((ok, no) => entry.file(ok, no)).catch(() => null); if (file) out.push({ file, folder: at }); return; }
  const reader = entry.createReader(), all = [];
  // a folder is handed over a part at a time, until a part is empty
  for (;;) { const some = await new Promise((ok, no) => reader.readEntries(ok, no)).catch(() => []); if (!some.length) break; all.push(...some); }
  for (const e of all.sort((a, b) => a.name.localeCompare(b.name))) await inside(e, entry.name, out);
}
export async function filesIn(data) {
  // asked for before anything is waited on: the browser lets go of them once this event is over
  const entries = [...(data.items ?? [])].filter((i) => i.kind === "file").map((i) => i.webkitGetAsEntry?.()).filter(Boolean), plain = [...(data.files ?? [])];
  if (!entries.some((e) => e.isDirectory)) return chosen(plain);
  const out = []; for (const e of entries) await inside(e, "", out);
  return named(out);
}
export const chosen = (files) => named([...files].filter((f) => !HIDDEN.test(f.name) && !/(^|\/)\./.test(f.webkitRelativePath ?? "")).map((file) => ({ file, folder: (file.webkitRelativePath ?? "").split("/").slice(-2, -1)[0] ?? "" })));
/** Two files of one name in two folders are told apart by the folder. */
function named(list) {
  const times = new Map(), used = new Set(); for (const x of list) times.set(x.file.name, (times.get(x.file.name) ?? 0) + 1);
  return list.map(({ file, folder }) => {
    let name = times.get(file.name) > 1 && folder ? `${folder} ${file.name}` : file.name;
    for (let i = 2; used.has(name); i++) name = file.name.replace(/(\.\w+)?$/, ` (${i})$1`);
    used.add(name); return { file, name };
  });
}

const lines = (text) => text.split("\n").reduce((c, l) => c + (/[^\s,]/.test(l) ? 1 : 0), 0);
async function sheets(file) {
  let got = null;
  try { got = await (await import("/lib/formats.js")).readFile(await file.arrayBuffer(), { apart: true, clocks: "gaps" }); } catch { /* it could not be opened */ }
  if (!got || got.ask) return { sheets: [], filled: 0, ask: got?.ask ?? "I couldn't open that file. Try it again." };
  const list = got.sheets.map((s) => ({ name: s.name, text: s.text, marks: s.marks ?? {} }));
  return { sheets: list, filled: list.filter((s) => s.text.trim()).length, lines: list.reduce((t, s) => t + lines(s.text), 0), ask: null };
}

export function mountPile({ api, saidAt, landed, signin }) {
  let busy = false, box = null, kept = false;   // kept: what came of it still stands there to be read
  const soon = () => new Promise((done) => { requestAnimationFrame(() => setTimeout(done)); setTimeout(done, 60); });
  const head = (text) => { const h = box.querySelector("[data-pile-now]"); if (h) h.textContent = text; };
  const row = (i, text, is = "") => { const li = box.querySelectorAll("li")[i]; if (!li) return; li.dataset.is = is; li.lastElementChild.textContent = text; if (is === "now") li.scrollIntoView({ block: "nearest" }); };
  function open(files) {
    document.querySelector("[data-pile-read]")?.remove();
    box = document.createElement("section"); box.className = "ws-card pl-read"; box.dataset.pileRead = "";
    box.innerHTML = `<p class="pl-now" role="status" aria-live="polite" data-pile-now>Reading ${many(files.length, "file")}.</p><ul>${files.map((f) => `<li><b>${esc(f.name)}</b><span></span></li>`).join("")}</ul>`;
    stand(); box.scrollIntoView({ block: "nearest" });
  }
  /** Where it stands on the page; asked again when the page is drawn afresh under it. */
  function stand() {
    const zone = document.querySelector(".ow-drop"), at = saidAt();
    if (zone?.checkVisibility()) zone.after(box); else if (at) at.after(box); else document.querySelector(".ow-main")?.prepend(box);
  }
  async function send(files, { opened = null } = {}) {
    if (busy || !files.length) return null;
    busy = true; kept = true;
    const pulse = document.querySelector(".ow-pulse"); pulse?.classList.add("is-reading");
    try {
      const at = saidAt(); if (at) at.textContent = "";
      open(files);
      const sent = []; let chars = 0;
      for (const [i, { file, name }] of files.entries()) {
        const x = { name, at: file?.lastModified ?? null, sheets: [], i };
        if (i >= MOST_FILES) { x.ask = TOO_MANY; row(i, TOO_MANY, "out"); sent.push(x); continue; }
        if (PAPER.test(name)) { x.paper = true; x.ask = "A page or a picture. Send the spreadsheet or CSV behind it."; row(i, x.ask, "out"); sent.push(x); continue; }
        row(i, "Reading", "now"); head(`Reading ${n(i + 1)} of ${n(files.length)}: ${name}`);
        await soon();   // on the screen before a large one keeps the page busy
        const got = opened?.name === name ? opened.got : await sheets(file), size = got.sheets.reduce((t, s) => t + s.text.length, 0);
        if (got.ask) { x.ask = got.ask; row(i, got.ask, "out"); }
        else if (chars + size > PER_DROP) { x.ask = TOO_BIG; row(i, TOO_BIG, "out"); }
        else { chars += size; x.sheets = got.sheets; row(i, `${got.filled > 1 ? `${n(got.filled)} tabs, ` : ""}${many(got.lines, "row")}`, "in"); }
        sent.push(x);
      }
      head(sent.some((x) => x.sheets.length) ? "Putting it all on your map." : "None of these could be opened."); await soon();
      if (!sent.some((x) => x.sheets.length)) return null;
      let answer = await api("POST", pileOf(sent));
      // more than one request carries, squeezed: the largest is left for a sending of its own, and it is said
      while (answer.status === 413 && sent.filter((x) => x.sheets.length).length > 1) {
        const big = sent.reduce((a, b) => (sizeOf(b) > sizeOf(a) ? b : a)); big.sheets = []; big.ask = TOO_BIG; row(big.i, TOO_BIG, "out");
        answer = await api("POST", pileOf(sent));
      }
      if (answer.status === 401) { signin(); return null; }
      if (answer.status !== 200) { head(answer.data.say ?? "That didn't go through. Send it all again: nothing is counted twice."); return null; }
      kept = false; box.remove(); box = null; await landed(answer.data);   // gone for good: the page drawn next doesn't get it back
      return answer.data;
    } finally { busy = false; pulse?.classList.remove("is-reading"); }
  }
  return { send, sheets, asText: (text) => ({ sheets: [{ name: "", text, marks: {} }], filled: 1, lines: lines(text), ask: null }), back: () => { if (box && !box.isConnected && (busy || kept)) stand(); } };
}
const sizeOf = (x) => x.sheets.reduce((t, s) => t + s.text.length, 0);
const pileOf = (sent) => ({ drop: { do: "in", files: sent.map(({ name, at, ask, paper, sheets: s }) => ({ name, at, ...(paper ? { paper } : {}), ...(ask ? { ask } : {}), sheets: s })) } });
