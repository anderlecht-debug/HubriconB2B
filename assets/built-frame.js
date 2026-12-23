// The page's side of the closed frame a piece of the owner's own software runs in (docs/build/BUILDER.md, sections 3, 4 and 6; the frame's side
// is built-frame.html). The frame can ask four things over one channel: read, save, me, open. Everything else it says is ignored. What it asks is
// sent to the server, which decides; nothing here takes the frame's word for who is asking or for what the piece may do.

const FRAME = "/built-frame", PER = { calls: 60, ms: 10000 }, CHARS = 100000, PING = 1000, QUIET = 5000;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let shell = null;

/** From here on this page may hold a frame at that one address and nowhere else, so a frame that sends itself away takes nothing with it. */
function narrow() {
  if (document.querySelector("meta[data-built-frame]")) return;
  const m = Object.assign(document.createElement("meta"), { httpEquiv: "Content-Security-Policy", content: `frame-src ${location.origin}${FRAME}` });
  m.dataset.builtFrame = ""; document.head.append(m);
}
/** What every frame is given: the house's own colours, sizes and type from hubricon.css, and the parts kit. */
async function shellOf() {
  if (shell) return shell;
  const text = async (at) => { const r = await fetch(at); if (!r.ok) throw new Error(`${at} didn't load`); return r.text(); };
  const [css, kit, look] = await Promise.all(["/assets/hubricon.css", "/assets/built-kit.js", "/assets/built-kit.css"].map(text));
  return (shell = { tokens: /:root\s*\{[^}]*\}/.exec(css)?.[0] ?? "", kit, look });
}

/**
 * One piece running in `box`. data: what { made: { do: "open" } } answered. post(body) -> { status, data }. apart: a run of a draft nobody works in,
 * for a check. What it saves goes with its own next calls, in trial, and is kept nowhere; empty: over nothing entered. on: { ready, error(words), refused(words), saved(answer), open(kind, key), hung(), left() }.
 */
export async function runPiece({ box, data, post, as = null, apart = false, empty = false, width = null, on = {} }) {
  const trial = apart || empty ? [] : null;
  narrow();
  const given = await shellOf(), frame = document.createElement("iframe"), calls = [], asked = new Map();
  let port = null, loads = 0, over = false, heard = performance.now(), pings = 0, ticking = null, up = null;
  const ready = new Promise((r) => { up = r; });
  frame.setAttribute("sandbox", "allow-scripts");
  frame.setAttribute("title", data.name);
  frame.setAttribute("referrerpolicy", "no-referrer");
  if (width) frame.style.width = `${width}px`;

  function stop() { if (over) return; over = true; clearInterval(ticking); port?.close(); frame.remove(); up(false); for (const r of asked.values()) r(null); asked.clear(); }
  const answer = (id, m) => { if (!over) port.postMessage({ id, ...m }); };
  const no = (id, say, code) => { on.refused?.(say, code); answer(id, { no: { say, code } }); };

  async function asks({ id, call, arg }) {
    if (call === "me") return answer(id, { ok: data.me });
    const now = performance.now(); while (calls.length && calls[0] < now - PER.ms) calls.shift();
    if (calls.length >= PER.calls) return no(id, "That is too many calls at once. Ask for more in each read: one trip holds 12.", "rate");
    calls.push(now);
    if (call === "open") {
      const kind = String(arg?.kind ?? ""), key = String(arg?.key ?? "").slice(0, 300);
      if (!data.reads.includes(kind) || !key) return no(id, "Only a thing from the owner's files, of a kind this piece reads, can be opened.");
      on.open?.(kind, key); return answer(id, { ok: true });
    }
    let size = 0; try { size = JSON.stringify(arg).length; } catch { /* refused below */ }
    if (!size || size > CHARS) return no(id, "That is more than one call can hold.");
    const { status, data: got } = await post({ do: call, piece: data.piece, n: data.n, [call === "read" ? "asks" : "ops"]: arg, ...(data.draft && as ? { as } : {}), ...(trial ? { trial, ...(empty ? { empty: true } : { apart: true }) } : {}) });
    if (over) return;
    if (status !== 200) return no(id, got?.say ?? "The connection dropped. Try it again.", got?.code ?? "lost");
    if (call === "save") { trial?.push(arg); on.saved?.(got); return answer(id, { ok: got.saved }); }
    answer(id, { ok: got.read });
  }
  function said(m) {
    heard = performance.now();
    if (m === null || typeof m !== "object") return;
    if (Number.isInteger(m.id) && ["read", "save", "me", "open"].includes(m.call)) return void asks(m).catch(() => no(m.id, "The connection dropped. Try it again.", "lost"));
    if (m.ready === true) { up(true); return on.ready?.(); }
    if (typeof m.error === "string") return on.error?.(m.error.slice(0, 500));
    if (typeof m.redrawn === "boolean") return on.redrawn?.(m.redrawn);
    if (typeof m.refused === "string") return on.refused?.(m.refused.slice(0, 500));
    const key = m.look ? `look${m.look}` : typeof m.check === "string" ? `check ${m.check}` : null;
    if (key && asked.has(key)) { asked.get(key)(m); asked.delete(key); }
  }
  // it is asked for a sign of life, and given time again whenever this page was out of sight, when a browser slows everything
  const awake = () => { heard = performance.now(); };
  document.addEventListener("visibilitychange", awake);
  let last = performance.now();
  function tick() {
    const now = performance.now(); if (now - last > PING * 3) heard = now; last = now;   // this page itself was held up: that is not the piece's silence
    if (!frame.isConnected) { document.removeEventListener("visibilitychange", awake); return stop(); }
    if (document.hidden) return;
    if (now - heard > QUIET) { document.removeEventListener("visibilitychange", awake); stop(); return on.hung?.(); }
    port?.postMessage({ ping: (pings += 1) });
  }
  frame.addEventListener("load", () => {
    loads += 1;
    // it loads once. A second time it has tried to go somewhere else, or to start itself again without us
    if (loads > 1) { stop(); return on.left?.(); }
    const c = new MessageChannel(); port = c.port1; port.onmessage = (e) => { if (!over) said(e.data); };
    heard = performance.now();
    // "*": the frame has no address of its own to name. It is the only thing the port is ever given to
    frame.contentWindow.postMessage({ ...given, files: data.files }, "*", [c.port2]);
    ticking = setInterval(tick, PING);
  });
  frame.src = FRAME;
  box.append(frame);
  const ask = (key, m, ms) => (over ? Promise.resolve(null) : Promise.race([new Promise((r) => { asked.set(key, r); port.postMessage(m); }), wait(ms).then(() => null)]));
  let looks = 0;
  return { stop, ready, frame, silent: () => performance.now() - heard, changed: () => { if (!over) port?.postMessage({ changed: true }); },
    async look() { return (await ready) ? ask(`look${(looks += 1)}`, { look: looks }, 9000) : null; },
    async check(name) { return (await ready) ? ask(`check ${name}`, { check: name }, 6000) : null; } };
}

const words = (x, most) => (Array.isArray(x) ? x : []).filter((s) => typeof s === "string").slice(0, 20).map((s) => s.slice(0, most));
const seenIn = (l) => (l ? { drawn: String(l.drawn ?? "").slice(0, 9500), wide: words(l.wide, 300), errors: words(l.errors, 500), refused: words(l.refused, 500) } : null);

/**
 * What a run of a draft found, for software_check: what it draws, then each written check in a frame of its own on an empty copy, then what
 * somebody without prices would see. running: a run of it apart. aside: a box out of sight, as wide as a real screen.
 */
export async function reportOf({ running, data, post, aside, width }) {
  const report = { n: data.n, width: Math.round(running.frame.clientWidth), ...(seenIn(await running.look()) ?? { drawn: "", errors: ["The piece stopped answering, so what it draws couldn't be read."] }), checks: [], as: null };
  const apart = (more) => runPiece({ box: aside, data, post, apart: true, width, on: {}, ...more });
  const until = performance.now() + 18000;
  for (const name of data.checks ?? []) {
    if (performance.now() > until) { report.checks.push({ name, ok: null, said: "not run: the checks before it took too long" }); continue; }
    const p = await apart({ empty: true }), r = await p.check(name); p.stop();
    report.checks.push({ name, ok: r ? r.ok === true : false, ...(r?.ok === true ? {} : { said: String(r?.said ?? "it never finished").slice(0, 400), errors: (r?.errors ?? []).slice(0, 5) }), drawn: String(r?.drawn ?? "").slice(0, 1500) });
  }
  if (data.check_as) {
    const got = await post({ do: "open", piece: data.piece, draft: true, as: data.check_as });
    if (got.status !== 200) report.as = { role: data.check_as, errors: [got.data?.say ?? "it didn't open"], drawn: "" };
    else { const p = await runPiece({ box: aside, data: got.data, post, apart: true, as: data.check_as, width }); report.as = { role: data.check_as, ...(seenIn(await p.look()) ?? { drawn: "", errors: ["it stopped answering"] }) }; p.stop(); }
  }
  return report;
}
