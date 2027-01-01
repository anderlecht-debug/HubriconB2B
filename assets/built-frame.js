// The page's side of the closed frame a piece of the owner's own software runs in (docs/build/BUILDER.md, sections 3, 4 and 6; the frame's side
// is built-frame.html). The frame can ask seven things over one channel: read, save, history, me, open, print, sheet. A run for a check, which
// nobody looks at, may also ask to be woken after a while. Everything else it says is ignored. What it asks is
// sent to the server, which decides; nothing here takes the frame's word for who is asking or for what the piece may do.

// a run apart, for a check, is nobody waiting at a screen: it has room of its own, and its calls are not counted with theirs
import { appFace } from "/assets/app-face.js";
import { later, sightClock } from "/assets/in-sight.js";
import { hand, typing } from "/assets/typed.js";
import { hold, paperFaults, pressed, printNow, save, saidYes, sheetsOf } from "/assets/made-paper.js";

const FRAME = "/built-frame", PER = { calls: 60, apart: 400, ms: 10000 }, CHECK = { one: 10000, all: 30000 }, CHARS = 100000, FILE = 4000000, TALL = 12000, PING = 1000, QUIET = 5000, PRESS = 5000, STEPS = 20;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/** What a run is allowed is counted on this: whole in sight, half while this page is behind another window. */
const clock = sightClock();
let shell = null;

const within = (it, ms) => { let done = false; it.then(() => { done = true; }); return Promise.race([it, clock.limit(ms, () => done)]); };
/** From here on this page may hold a frame at that one address and nowhere else, so a frame that sends itself away takes nothing with it. */
function narrow() {
  if (document.querySelector("meta[data-built-frame]")) return;
  const m = Object.assign(document.createElement("meta"), { httpEquiv: "Content-Security-Policy", content: `frame-src ${location.origin}${FRAME}` });
  m.dataset.builtFrame = ""; document.head.append(m);
}
const tops = () => window.navigation?.entries?.().length ?? 0;
/**
 * Places a piece made in its own page stay in the way of Back when its frame goes before it took them back. The page goes to where the person was before
 * this screen and straight here again, which lands on the first step of it: it is over before a screen is drawn, and nothing here hears of it. Opened by its own link there
 * is nowhere before it, so it goes back by as many as were made. many: how many, where nothing took any of them back; else null.
 */
async function unwind(many) {
  const nav = window.navigation, here = nav?.currentEntry, was = here ? nav.entries()[here.index - 1] : null, hush = (e) => e.stopImmediatePropagation(), y = scrollY;
  for (const e of ["popstate", "hashchange"]) addEventListener(e, hush, true);
  try { if (was?.sameDocument) { await nav.traverseTo(was.key).finished; await nav.traverseTo(here.key).finished; } else if (many > 0) history.go(-many); await wait(150); } catch { /* the person went somewhere else meanwhile */ }
  finally { for (const e of ["popstate", "hashchange"]) removeEventListener(e, hush, true); } if (scrollY !== y) scrollTo({ top: y, behavior: "instant" });
}
/** What every frame is given: the house's own colours and sizes from hubricon.css, the app's own face, and the parts kit. */
async function shellOf() {
  if (shell) return shell;
  const text = async (at) => { const r = await fetch(at); if (!r.ok) throw new Error(`${at} didn't load`); return r.text(); };
  const [face, css, amount, kit, look, clash, seen, paper, picture] = await Promise.all([appFace(), ...["/assets/hubricon.css", "/lib/built/amount.js", "/assets/built-kit.js", "/assets/built-kit.css", "/assets/clash.js", "/assets/built-seen.js", "/assets/built-paper.js", "/assets/built-picture.js"].map(text)]);
  return (shell = { tokens: /:root\s*\{[^}]*\}/.exec(css)?.[0] ?? "", kit: `${amount.replace(/^export /gm, "")}\n${kit}\n${clash}\n${seen}\n${paper}\n${picture}`, look: `${face}\n${look}` });
}

/**
 * One piece running in `box`. data: what { made: { do: "open" } } answered. post(body) -> { status, data }. apart: a run of a draft nobody works in,
 * for a check. What it saves goes with its own next calls, in trial, and is kept nowhere; empty: over nothing entered. on: { ready, error(words), refused(words), saved(answer), open(kind, key), hung(), left(), filled() }.
 */
export async function runPiece({ box, data, post, as = null, apart = false, empty = false, width = null, on = {} }) {
  const trial = apart || empty ? [] : null;
  narrow();
  const given = await shellOf(), frame = document.createElement("iframe"), calls = [], printed = [], asked = new Map(), filled = typing(), hands_ = hand();
  let port = null, loads = 0, over = false, heard = performance.now(), pings = 0, ticking = null, up = null, press = -Infinity, brought = null, inIt = -Infinity, stepped = 0, taken = false, turn = 0;
  const began = history.length, topped = tops();
  const ready = new Promise((r) => { up = r; });
  frame.setAttribute("sandbox", "allow-scripts");
  frame.setAttribute("title", data.name);
  frame.setAttribute("referrerpolicy", "no-referrer");
  if (width) frame.style.width = `${width}px`;

  function stop() { if (over) return; over = true; removeEventListener("scroll", sight); removeEventListener("resize", sight); keys(false); hands(false); clearInterval(ticking); port?.close(); frame.remove(); up(false); for (const r of asked.values()) r(null); asked.clear(); }
  /** Gone, and whatever it left in the way of Back with it. Fifty steps is all a browser holds: from there on a new one shows in nothing, so it is always looked at. */
  const gone = async () => { const was = !over && !trial; stop(); if (was && (history.length !== began || tops() !== topped || began >= 50)) await unwind(taken ? null : history.length - began); };
  /** The time where the business is: the server's when this opened, and what has passed since. A saved "now" is always the server's own. */
  const nowThere = () => { const s = data.me.now, off = s.slice(16); return `${new Date(Date.parse(`${s.slice(0, 16)}Z`) + performance.now() - opened).toISOString().slice(0, 16)}${off}`; }, opened = performance.now();
  const answer = (id, m) => { if (!over) port.postMessage({ id, ...m }); };
  const no = (id, say, code) => { on.refused?.(say, code); answer(id, { no: { say, code } }); };

  async function asks({ id, call, arg }) {
    if (call === "me") return answer(id, { ok: { ...data.me, now: nowThere() } });
    const now = performance.now(); while (calls.length && calls[0] < now - PER.ms) calls.shift();
    if (calls.length >= (trial ? PER.apart : PER.calls)) return no(id, `That is more than ${PER.calls} calls in 10 seconds. Ask for more in each read: one trip holds 12.`, "rate");
    calls.push(now);
    if (call === "print" || call === "sheet") {
      if (trial) { if (call === "print" && printed.length < 6) printed.push(arg && typeof arg === "object" ? arg : null); return answer(id, { ok: true }); }   // a check presses by itself: nothing is printed, and what would be is looked over
      const say = await pressed(call, frame, press); if (over) return; if (say) return no(id, say, "press");
      if (call === "print") { printNow(arg); return answer(id, { ok: true }); }
      if (JSON.stringify(arg ?? null).length > FILE) return no(id, "That is more than one file holds. Save fewer lines at a time.");
      const { status, data: got } = await post({ do: "file", piece: data.piece, n: data.n, file: arg, ...(as ? { as } : {}) }); if (over) return;
      if (status !== 200) return no(id, got?.say ?? "The connection dropped. Try it again.", got?.code ?? "lost");
      save(got); return answer(id, { ok: true });
    }
    if (call === "open") {
      const kind = String(arg?.kind ?? ""), key = String(arg?.key ?? "").slice(0, 300);
      if (!data.reads.includes(kind) || !key) return no(id, "Only a thing from the owner's files, of a kind this piece reads, can be opened.");
      // one press in it opens one thing. By itself it opens nothing, or Back would only ever lead here
      if (!trial) { if (performance.now() - press > PRESS) return no(id, "It tried to open something and nobody had pressed for it, so nothing was opened.", "press"); press = -Infinity; }
      // the places it made in its own page go first: a frame that is taken away can't take them back any more
      if (!trial) { const home = await ask("home", { home: true }, QUIET - 1000); if (over) return; if (!home) { await gone(); return on.filled?.(); } }
      on.open?.(kind, key); return answer(id, { ok: true });
    }
    let size = 0; try { size = JSON.stringify(arg).length; } catch { /* refused below */ }
    if (!size || size > CHARS) return no(id, "That is more than one call can hold.");
    const near = hands_.near(performance.now()), back = hands_.asked(performance.now()), by_ = { turn, began: performance.now() }, by = call === "save" && !trial ? filled.of(arg) : null;    // the owner's own in a draft is what they typed, and near hidden money what nobody typed is hidden too
    const send = (yes = null) => post({ do: call, piece: data.piece, n: data.n, ...(yes ? { yes } : {}), ...(call === "history" ? { kind: String(arg?.kind ?? ""), key: arg?.key == null ? null : String(arg.key) } : { [call === "read" ? "asks" : "ops"]: arg }), ...(as ? { as } : {}), ...(by ? { hands: by.hands, how: by.how, ...(data.draft ? { typed: by.typed, pressed: near || yes !== null } : {}) } : {}), ...(trial ? { trial, ...(empty ? { empty: true } : { apart: true }) } : {}) });
    let { status, data: got } = await send();
    // a rule that asks first: asked by this page, once a person has pressed for the save, and never by the piece
    if (status !== 200 && got?.code === "ask" && !trial && !over && performance.now() - press < PRESS) { press = -Infinity; const yes = got.asks.map((x) => x.say); if (await saidYes(got.asks)) ({ status, data: got } = await send(yes)); else { by?.back(); if (!over) answer(id, { no: { say: "That asks first, and the answer was no. Nothing was saved.", code: "ask" } }); return; } }
    back(performance.now()); if (status !== 200) by?.back();
    if (over) return;
    if (status !== 200) return no(id, got?.say ?? "The connection dropped. Try it again.", got?.code ?? "lost");
    if (call === "save") { trial?.push(arg); on.saved?.(got, by_); return answer(id, { ok: got.saved }); }
    answer(id, { ok: call === "history" ? got.history : got.read });
  }
  function said(m) {
    heard = performance.now();
    if (m === null || typeof m !== "object") return;
    if (Number.isInteger(m.id) && ["read", "save", "history", "me", "open", "print", "sheet"].includes(m.call)) return void asks(m).catch(() => no(m.id, "The connection dropped. Try it again.", "lost"));
    // a run behind another window waits by this page's clock: its own would go once a minute
    if (trial && Number.isInteger(m.wait)) return later(() => { if (!over) port.postMessage({ woke: m.wait }); }, Math.min(Math.max(0, Number(m.ms) || 0), 600000));
    if (m.ready === true) { up(true); return on.ready?.(); }
    if (m.pressed === true) { press = heard; turn += 1; if (m.pointer === true) inIt = heard; return; }
    if (m.hand === true) return hands_.pressed(heard);
    if (m.filled !== undefined) return filled.heard(m.filled);
    if (m.bring !== undefined) return bring(m.bring);
    if (m.moves === true) { freed = heard; return; }
    if (m.pong !== undefined && m.pong === asking) return judged(m.took === true);
    if (typeof m.stepped === "boolean") return back(m.stepped);
    if (m.paper?.press === true) { if (!trial) pressed("print", frame, press).then((say) => { if (over) return; if (say) on.refused?.(say, "press"); else printNow(); }); return; }
    if (m.paper !== undefined) return void (trial || hold(frame, data.name, m.paper));
    if (typeof m.error === "string") return on.error?.(m.error.slice(0, 500));
    if (typeof m.tall === "number") return grow(m.tall);
    if (typeof m.redrawn === "boolean") return on.redrawn?.(m.redrawn);
    if (typeof m.refused === "string") return on.refused?.(m.refused.slice(0, 500), typeof m.code === "string" ? m.code.slice(0, 20) : undefined);
    const key = m.home === true ? "home" : m.look ? `look${m.look}` : m.picture ? `picture${m.picture}` : typeof m.check === "string" ? `check ${m.check}` : null;
    if (key && asked.has(key)) { asked.get(key)(m); asked.delete(key); }
  }
  /** A place in its own page is a step for Back to go through. The frame takes each back as it is made, and a piece that goes on making them is stopped, once those it made are gone. */
  function back(on_) {
    taken = true;
    if (on_) { took = performance.now(); if (settle !== null && !theirs()) undo(); }
    const end = () => { if (!over) { gone(); on.filled?.(); } };
    if (stepped > STEPS) { if (!on_) end(); return; } if (!on_) return;
    stepped += 1; if (stepped > STEPS) { port.postMessage({ quit: true }); return void setTimeout(end, 3000); }
    if (stepped === 1) setTimeout(() => { if (stepped <= STEPS) stepped = 0; }, 2000);
  }
  // The keys are the person's to move. While they type in something around the piece, nothing in it can take focus; a pointer over it, or Tab, lets it
  // again. And if it gets focus with neither a press in it nor a Tab into it, what had it before has it back
  // For a few seconds after a press in it a browser lets the frame take the keys, inert or not. Handing a permission on, to this page itself, uses that
  // press up, for every frame in the page: so it is done as somebody starts to write around the piece, before it could take one
  const WORDS = "textarea, [contenteditable], input:not([type=file], [type=checkbox], [type=radio], [type=button], [type=submit])";
  const spent = () => { if (navigator.userActivation?.isActive) try { window.postMessage(null, { targetOrigin: location.origin, delegate: "fullscreen" }); } catch { /* not in this browser: what had the keys has them back, below */ } };
  let had = null, tabbed = -Infinity, quiet = null; const loose = () => { clearTimeout(quiet); frame.inert = false; };
  const typed = (e) => { if (e.key === "Tab") { tabbed = performance.now(); return loose(); } if (!document.activeElement?.matches("input, textarea, select, [contenteditable]")) return; if (!frame.inert && e.key.length === 1 && document.activeElement.matches(WORDS)) spent(); clearTimeout(quiet); frame.inert = true; quiet = setTimeout(loose, 1500); };
  const held = (e) => { if (!(e.target instanceof Element) || e.target === frame) return; had = e.target; if (had.matches(WORDS)) spent(); };
  const lost = () => {
    const was = had, at = performance.now(); if (document.activeElement !== frame || at - tabbed < 500 || !was?.isConnected) return;
    setTimeout(() => { if (!over && document.activeElement === frame && inIt < at - 500 && was.isConnected) was.focus({ preventScroll: true }); }, frame.inert ? 0 : 120);   // typing a moment ago, with the pointer elsewhere: no press of theirs is on its way
  };
  function keys(on) { if (trial) return; const f = on ? "addEventListener" : "removeEventListener"; document[f]("keydown", typed, true); document[f]("focusin", held, true); window[f]("blur", lost); box[f]("pointermove", loose); if (!on) loose(); }
  // How far down the page they are is the person's too. Once the keys are in the frame, a box, a dialog or a place of its own making that takes them
  // would bring itself into sight, and the page with it. So a scroll that follows no wheel, key or drag of theirs is asked about: the frame says whether
  // focus had just been moved in there by code, and if it had, the page goes back to where they were. Anything else that scrolls, a screen reader too, is let be
  let freed = -Infinity, stood = scrollY, asking = null, edge_ = false, took = -Infinity, settle = null;
  const mineIs = () => !trial && document.activeElement === frame && document.hasFocus() && !edge_, moved = () => { freed = performance.now(); }, near = (e) => { edge_ = e.target !== frame && e.clientX > innerWidth - 24; if (e.buttons) moved(); };
  const theirs = () => !mineIs() || performance.now() - freed < 700, here = () => { clearTimeout(settle); settle = null; stood = scrollY; }, undo = () => { clearTimeout(settle); settle = null; if (scrollY !== stood) scrollTo({ top: stood, behavior: "instant" }); };
  function scrolled() { if (over || !port) return; if (theirs()) return here(); if (asking === null && scrollY !== stood) port.postMessage({ ping: (asking = pings += 1), at: performance.timeOrigin + performance.now() }); }
  function judged(code) { asking = null; if (over) return; if (theirs()) return here(); if (code || performance.now() - took < 500) return undo(); clearTimeout(settle); settle = setTimeout(here, 300); }
  const HANDS = ["wheel", "keydown", "pointerdown", "touchmove"];
  function hands(on) { if (trial) return; const f = on ? "addEventListener" : "removeEventListener"; for (const n of HANDS) window[f](n, moved, { capture: true, passive: true }); for (const n of ["pointermove", "pointerover"]) window[f](n, near, { capture: true, passive: true }); window[f]("scroll", scrolled, { passive: true }); }
  // as tall as what is in it, so nobody scrolls in two places. A piece that is as tall as its frame and a little more would grow for ever: it is let
  // grow a few times on its own account, and then scrolls inside. A run apart has one size
  let grown = 0, grewAt = 0;
  function grow(px) {
    if (trial || width) return; const now = performance.now(), to = Math.min(TALL, Math.max(0, px) + 2);
    if (to > frame.clientHeight) { grown = now - grewAt < 400 ? grown + 1 : 0; grewAt = now; if (grown > 5) return; }
    frame.style.height = `${to}px`; sight();
  }
  /** To a box of its form that was left empty, close after a press of theirs and once for each: no further than it takes, and never past the frame. By itself a piece moves nothing. */
  function bring(b) {
    const now = performance.now(); if (over || trial || now - press > 1500 || brought === press || !Number.isFinite(b?.top) || !Number.isFinite(b?.bottom)) return; brought = press;
    const r = frame.getBoundingClientRect(), at = (y) => r.top + Math.min(r.height, Math.max(0, y)), top = at(b.top) - 40, bottom = at(b.bottom) + 40, by = top < edge() ? top - edge() : bottom > innerHeight ? bottom - innerHeight : 0;
    if (by) { moved(); scrollBy({ top: by, behavior: "instant" }); here(); }
  }
  const edge = () => Math.max(0, ...[...(box.parentElement?.querySelectorAll("[data-over], .md-said.is-no") ?? [])].map((e) => e.getBoundingClientRect().bottom));
  /** Which part of it is in sight, told each time that changes. The line that says who wrote it (data-over) always stands over it, and so does what was refused. */
  function sight() {
    if (over || !port || trial) return; const r = frame.getBoundingClientRect(), low = edge(), top = Math.max(0, low - r.top), height = Math.max(0, Math.min(innerHeight, r.bottom) - Math.max(low, r.top));
    port.postMessage({ view: { top: Math.round(top), height: Math.round(height) } });
  }
  addEventListener("scroll", sight, { passive: true }); addEventListener("resize", sight);
  // it is asked for a sign of life, and given time again whenever this page was out of sight, when a browser slows everything
  const awake = () => { heard = performance.now(); };
  document.addEventListener("visibilitychange", awake);
  let last = performance.now();
  function tick() {
    const now = performance.now(); if (now - last > PING * 3) heard = now; last = now;   // this page itself was held up: that is not the piece's silence
    if (!frame.isConnected) { document.removeEventListener("visibilitychange", awake); return stop(); }
    if (document.hidden) return;
    if (now - heard > QUIET) { document.removeEventListener("visibilitychange", awake); gone(); return on.hung?.(); }
    port?.postMessage({ ping: (pings += 1) });
  }
  frame.addEventListener("load", () => {
    loads += 1;
    // it loads once. A second time it has tried to go somewhere else, or to start itself again without us
    if (loads > 1) { gone(); return on.left?.(); }
    const c = new MessageChannel(); port = c.port1; port.onmessage = (e) => { if (!over) said(e.data); };
    heard = performance.now();
    // "*": the frame has no address of its own to name. It is the only thing the port is ever given to
    frame.contentWindow.postMessage({ ...given, today: data.me.today, files: data.files, live: !trial }, "*", [c.port2]);
    ticking = setInterval(tick, PING); sight();
  });
  frame.src = FRAME; if (!trial) hold(frame, data.name, null);
  box.append(frame); keys(true); hands(true); if (!frame.isConnected) stop();
  const ask = (key, m, ms) => (over ? Promise.resolve(null) : within(new Promise((r) => { asked.set(key, r); port.postMessage(m); }), ms));
  // taken off the page before it had loaded, it would never say it is up
  const up_ = () => within(ready, 15000);
  /** Whether it has stopped: silent for longer than a piece at work ever is. Behind another window nobody asked it for a sign of life, so it is asked now. */
  async function stuck() { if (performance.now() - heard <= 3000) return false; if (!document.hidden || over) return true; const from = heard; port?.postMessage({ ping: (pings += 1) }); await clock.limit(3000, () => heard > from); return heard <= from; }
  let looks = 0, drawn = 0;
  return { stop, ready, frame, sight, printed, show: (kind, key) => { if (!over) port?.postMessage({ show: { kind, key } }); }, silent: () => performance.now() - heard, stuck, changed: () => { if (!over) port?.postMessage({ changed: true }); },
    async look() { return (await up_()) ? ask(`look${(looks += 1)}`, { look: looks }, 9000) : null; },
    async picture(m = {}) { return (await up_()) ? ask(`picture${(drawn += 1)}`, { ...m, picture: drawn }, 9000) : null; },
    async check(name, ms = CHECK.one) { return (await up_()) ? ask(`check ${name}`, { check: name }, ms) : null; },
    /** What Today would say of what this run holds, and on which day. */
    async today() { const { status, data: got } = await post({ do: "today", piece: data.piece, n: data.n, ...(trial ? { trial, ...(empty ? { empty: true } : { apart: true }) } : {}) }); return status === 200 ? got.today : []; } };
}

const words = (x, most) => (Array.isArray(x) ? x : []).filter((s) => typeof s === "string").slice(0, 20).map((s) => s.slice(0, most));
/** What nobody could read on the paper a run would print: each part it gave to print, and the piece as it stands. The same paper is looked at once. */
function onPaper(run, l, name, had) {
  const out = []; for (const [tree, given] of [...run.printed.map((t) => [t ?? l?.prints, true]), [l?.prints, false]]) {
    if (!tree || typeof tree !== "object") continue; const key = JSON.stringify(tree); if (had.has(key)) continue; if (had.size > 40) break; had.set(key, { tree, given, whole: had.size === 0 });
    const { say, torn } = paperFaults(tree, name); out.push(...(given || had.size === 1 ? say : torn));
  }
  return [...new Set(out)].slice(0, 8);
}
/**
 * How a draft looks, for whoever wrote it and can't be at the screen: drawn in its closed frames and handed to software_check, which keeps none of them. The first
 * page of the screen at both widths comes first, then each sheet it prints, then how each look and each role left it, then further down the screen.
 */
const SHOTS = { most: 16, sheets: 8, chars: 2_800_000, widths: [1440, 1280], down: 3, high: 800 }, PICTURE = /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+=*$/;
function album(shut = () => null) {
  const got = [], no = new Set();
  return { async add(rank, of, run, m) { const p = shut() ? { no: shut() } : await run.picture(m); if (typeof p?.src === "string" && PICTURE.test(p.src) && p.width > 0 && p.height > 0) got.push({ rank, of, src: p.src, width: Math.round(p.width), height: Math.round(p.height) }); else no.add(typeof p?.no === "string" ? p.no.slice(0, 200) : "it didn't answer in time"); return p; },
    all() { const out = []; let chars = 0, over = 0; got.sort((a, b) => a.rank - b.rank).forEach(({ rank, ...p }) => { if (out.length >= SHOTS.most || chars + p.src.length > SHOTS.chars) { over += 1; return; } chars += p.src.length; out.push(p); }); return { pictures: out, ...(over ? { over } : {}), ...(no.size ? { no: [...no].slice(0, 3) } : {}) }; } };
}
const seenIn = (l) => (l ? { drawn: String(l.drawn ?? "").slice(0, 9500), wide: words(l.wide, 300), unprinted: words(l.unprinted, 160), errors: words(l.errors, 500), refused: words(l.refused, 500) } : null);

/**
 * What a run of a draft found, for software_check: what it draws, what each role it is open to would see, and each written check in a frame of its own with the
 * screen as it stood at the end, and how long it took: a check on an empty copy, a look over what is really entered. Neither keeps anything. The roles come before the checks, each with its own time, so no long check
 * leaves a role unseen. aside: a box out of sight, as wide as a real screen. A check that ran out of time
 * is not one that failed, and says so: ok is null.
 */
export async function reportOf({ data, post, aside, width }) {
  const began_ = performance.now(), start = clock.now(), until = start + CHECK.all, late = () => clock.now() > until || !aside.isConnected, run = (more = {}, of = data) => runPiece({ box: aside, data: of, post, apart: true, width, ...more }), days = data.today > 0;
  // a screen wider than most shows what a smaller one cuts off, so it is drawn at that width too
  const less = Math.round(width) - Math.max(0, innerWidth - 1280), [first, narrow] = await Promise.all([run(), less >= 600 && less < width - 40 ? run({ width: less }) : null]), drew = await first.look(), seen = seenIn(drew) ?? { drawn: "", errors: [await first.stuck() ? "It stopped answering, so what it draws couldn't be read." : "It hadn't settled after 9 seconds, so what it draws couldn't be read."] };
  if (narrow) { const w = seenIn(await narrow.look())?.wide ?? []; seen.wide?.push(...w.filter((x) => !seen.wide.includes(x)).map((x) => `on a screen 1,280 px wide, ${x}`)); }
  // behind another window drawing is what the browser puts last, and a picture can take many times as long there: the checks go first, and the pictures have what is left
  const away = document.hidden, after_ = [], snap = async (f) => void (away ? after_.push(f) : await f()), LATE = "Hubricon was behind another window, where drawing is slow, and the time was up";
  const papers = new Map(), shots = album(() => (away && late() ? LATE : null)), slim = !away && less >= 600 && less < width - 40, half = until - CHECK.all / 2;
  const report = { n: data.n, width: Math.round(width), ...seen, paper: onPaper(first, drew, data.name, papers), ...(days ? { today: await first.today() } : {}), checks: [], roles: [] };
  if (drew) await snap(async () => { for (const w of SHOTS.widths) {
    // as wide as it stands with the window that wide
    const wide = Math.max(320, Math.round(width) + w - innerWidth), p_ = wide === Math.round(width) ? first : narrow && wide === less ? narrow : await run({ width: wide }); let tall = 0;
    for (let i = 0; i < SHOTS.down && (!i || i * SHOTS.high < tall - 8); i += 1) { const p = await shots.add(i ? 30 + i : 0, `the screen, ${w.toLocaleString("en-US")} px wide${i ? `, further down (${i + 1})` : ""}`, p_, { wide, top: i * SHOTS.high }); if (!p?.src) break; tall = p.long; if (i === SHOTS.down - 1 && tall > SHOTS.down * SHOTS.high + 8) report.below = Math.max(report.below ?? 0, Math.round(tall - SHOTS.down * SHOTS.high)); }
    if (p_ !== first) p_.stop();
  } }); else narrow?.stop();
  report.roles = await Promise.all((data.roles ?? []).map(async ({ id: as }) => {
    const got = await post({ do: "open", piece: data.piece, draft: true, as }); if (got.status !== 200) return { role: as, errors: [got.data?.say ?? "it didn't open"], drawn: "" };
    const p = await run({ as }, got.data), was = await p.look(), l = seenIn(was), hung = !l && await p.stuck(); if (l && !away) await shots.add(20, `the screen as ${as} sees it`, p, { top: 0 }); p.stop(); if (l && away) after_.push(async () => { const p2 = late() ? null : await run({ as }, got.data); if (p2) await p2.look(); await shots.add(20, `the screen as ${as} sees it`, p2, { top: 0 }); p2?.stop(); }); return { role: as, prices: got.data.me.sees_prices === true, ...(l ? { ...l, drawn: l.drawn.slice(0, 2500) } : { late: true, ...(hung ? { hung } : {}) }) };
  }));
  // all of them share one half minute, less what drawing the piece took. One that didn't get its time says what had it, by name
  const drew_ms = Math.round(clock.now() - start), secs = (ms) => `${(ms / 1000).toFixed(1)} s`, spent = (but = null) => { const all = [["drawing the piece and what each role sees", drew_ms], ...report.checks.filter((k) => k !== but && k.ms).map((k) => [`"${String(k.name).slice(0, 80).replace(/"/g, "'")}"`, k.ms])].sort((a, b) => b[1] - a[1]).slice(0, 3); return `Of the ${CHECK.all / 1000} seconds they share, ${all.map(([w, ms]) => `${w} had ${secs(ms)}`).join(", ")}`; };
  // the looks first: what the owner's own lines show matters most
  for (const [name, look] of [...(data.looks ?? []).map((x) => [x, true]), ...(data.checks ?? []).map((x) => [x, false])]) {
    if (late()) { report.checks.push({ name, ...(look ? { look } : {}), ok: null, said: `it never started. ${spent()}` }); continue; }
    // each beside itself as a smaller screen draws it, while there is time: what is cut off there only once something is pressed is seen too
    const began = clock.now(), how = look ? {} : { empty: true }, has = Math.min(CHECK.one, Math.max(1500, until - began)); let ms = 0; const [p, q] = await Promise.all([run(how), slim && began < half ? run({ ...how, width: less }) : null]);
    const [r, there] = await Promise.all([p.check(name, has).then((x) => { ms = Math.round(clock.now() - began); return x; }), q?.check(name, has)]), hung = !r && await p.stuck(), cut = words(there?.wide, 300).filter((x) => !words(r?.wide, 300).includes(x)).map((x) => `on a screen 1,280 px wide, ${x}`); q?.stop();
    report.checks.push({ name, ...(look ? { look } : {}), ms, ok: r ? r.ok === true : hung ? false : null, ...(r?.looked === false ? { looked: false } : {}), ...Object.fromEntries(["again", "past"].map((w) => [w, (Array.isArray(r?.[w]) ? r[w] : []).filter((x) => typeof x === "string" && /^[\w.]{1,121}$/.test(x)).slice(0, 40)]).filter(([, xs]) => xs.length)), ...(r?.ok === true ? {} : { said: String(r?.said ?? (hung ? "it stopped answering" : has < CHECK.one ? `it was the one running when the time was up, ${secs(ms)} after it began. ${spent()}` : `it wasn't done after ${CHECK.one / 1000} seconds, which is all one check has`)).slice(0, 400) }), errors: words(r?.errors, 400), refused: words(r?.refused, 400), wide: [...words(r?.wide, 300), ...cut], paper: onPaper(p, r, data.name, papers), drawn: String(r?.drawn ?? "").slice(0, look ? 5000 : 1500), ...(days && r ? { today: await p.today() } : {}) });
    if (look && r) await snap(async () => { await shots.add(10, `the screen when look ${data.looks.indexOf(name) + 1} ended`, p); p.stop(); }); else p.stop();
  }
  for (const f of after_) await f();
  // what a press prints before what the browser's own Print would make of the whole
  let sheets = 0; const given = [...papers.values()].filter((x) => x.given || x.whole).sort((a, b) => b.given - a.given); if (drew) for (const { tree, given: by } of given) { const all = sheetsOf(tree, data.name); for (const [k, s] of all.entries()) { if ((sheets += 1) > SHOTS.sheets) break; await shots.add(1, `on paper${given.length > 1 ? `, ${by ? "one it prints" : "all of it, as the browser prints it"}` : ""}, sheet ${k + 1} of ${all.length}`, first, s); } }
  first.stop(); const { pictures, ...rest } = shots.all(); if (clock.slowed(began_)) report.behind = true;
  return aside.isConnected ? { report: { ...report, ...rest, ...(sheets > SHOTS.sheets ? { more_paper: true } : {}), ...(given.some((x) => x.given) ? {} : { pressed_paper: false }) }, pictures } : null;
}
