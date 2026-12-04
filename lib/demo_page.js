/**
 * Demo mode's two screens (docs/build/SPEC.md section 14.4, task 10d), as HTML strings:
 *
 *   demoStage(pos, ctx)   what the prospect sees at a beat: the owner app on Henderson Supply's sample data, with
 *                         the prospect's name, and the one thing that beat puts on it
 *   presenterStrip(pos, ctx)  Hagen's strip, in a window he does not share: the six steps with the current one
 *                         marked, the minutes left, the next line to say, and the discovery fields
 *
 * ctx: { view (lib/meet.js personalise of assets/demo-henderson.json), answers, figures (lib/demo.js figuresFor),
 *        width, height, phone, left (the minutes left, as words), saved (what saving the answers said) }
 * Nothing here reads a row of anyone's file: the figures are the totals a site booking or a drop on the Meet's file link kept, or the sample's.
 */
import { BEATS, DISCOVERY, STEPS, WAGE_USD, WORK_DAYS, demoTree, rangeSay, replaceShown, sayFor, waitingSay } from "./demo.js";
import { ownerPage, setupScreen } from "./owner_page.js";
import { rosette } from "./rosette.js";
import { CLOSE_ZOOM, drawTapestry, focusOn } from "./tree.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/** The tree's first slipping account: the frayed branch the reveal's second beat glides to. */
export const frayedOf = (tree) => tree.accounts.find((a) => a.state === "slipping")?.name ?? null;

/** The view a beat's tree is drawn from: the sample, with the prospect's tool as its grey root. */
const withTool = (view, answers) => ({ ...view, tree: demoTree(view.tree, answers) });

function treeBeat(view, ctx, extra = "") {
  return `<div class="dm-app">${ownerPage(withTool(view, ctx.answers), { room: "home", width: ctx.width, height: ctx.height, phone: ctx.phone })}${extra}</div>`;
}

const BEAT = {
  tree: (v, c) => treeBeat(v, c),
  listen: (v, c) => treeBeat(v, c),
  replace(v, c) {
    const line = replaceShown(c.answers);
    return treeBeat(v, c, line ? `<p class="dm-replace" data-replace><span class="ow-money">${esc(line)}</span></p>` : "");
  },
  found(v, c) {
    const tree = demoTree(v.tree, c.answers), name = frayedOf(tree);
    const at = name ? focusOn(tree, name, { width: c.width, height: c.height, phone: c.phone, zoom: CLOSE_ZOOM }) : null;
    const svg = drawTapestry(tree, { level: "close", width: c.width, height: c.height, phone: c.phone, view: at });
    const f = c.figures;
    const band = f ? `<div class="hb-band dm-range"><p class="ow-tag">${f.own ? "FOUND IN THE FILE YOU SENT" : "FOUND IN THE SAMPLE FILE"}</p>`
      + `<p class="dm-big"><span class="ow-money">${esc(rangeSay(f))}</span></p>`
      + `<p class="dm-small">An estimate, from ${f.finds?.length ? `${f.finds.length} finds` : "the finds"} in ${f.own ? "your invoices" : "the sample invoices"}: the accounts slipping and the money left on the table.</p></div>` : "";
    return `<div class="dm-found"><figure class="dm-glide" data-glide data-w="${c.width}" data-h="${c.height}"${at ? ` data-to="${at.x} ${at.y} ${Math.round((c.width / at.zoom) * 10) / 10} ${Math.round((c.height / at.zoom) * 10) / 10}"` : ""}>${svg}</figure>${band}</div>`;
  },
  llm() {
    return `<section class="dm-llm" aria-labelledby="dm-llm-h"><p class="ow-tag">BEING BUILT</p>`
      + `<h2 id="dm-llm-h">Connect your LLM</h2><p class="dm-small">Claude, ChatGPT, and others.</p>`
      + `<p>When it's ready, your own AI will read your tree through one address and one key that reaches only your business, and it will be able to build what you want on top of it.</p>`
      + `<p class="dm-small">Nothing your AI sends will seal a call, send a message or charge you: it proposes, and you say yes.</p></section>`;
  },
  waiting(v, c) {
    const line = waitingSay(c.figures);
    return `<div class="dm-alone">${line ? `<p>${esc(line).replace(/(\$[\d,]+)/, '<span class="ow-money">$1</span>')}</p>` : ""}</div>`;
  },
  rosette(v) {
    // one sealed call's rosette, in ink; the blue thread it gains shows what landing looks like, and the caption
    // says so, since the sample's calls are still waiting for their yes
    const cert = v.verdict?.certs?.find((x) => x.fingerprint && x.landed) ?? v.verdict?.certs?.find((x) => x.fingerprint) ?? null;
    if (!cert) return `<div class="dm-alone"></div>`;
    return `<figure class="dm-rosette" data-rosette><div class="dm-ros-ink">${rosette(cert.fingerprint, { size: 420 })}</div>`
      + `<div class="dm-ros-thread">${rosette(cert.fingerprint, { size: 420, landed: true })}</div>`
      + `<figcaption><span class="ow-tag">SEALED BEFORE · GRADED AFTER</span>${esc(cert.words)}`
      + ` ${cert.landed ? "It landed, and gained its blue thread." : "When a call lands, its rosette gains the blue thread."}</figcaption></figure>`;
  },
  setup(v, c) {
    const su = v.demo?.setup;
    if (!su) return `<div class="dm-alone"></div>`;
    return `<div class="dm-app"><div class="ow is-setup${c.phone ? " is-phone" : ""}" data-room="setup"><main class="ow-main">${setupScreen({ ...v, tree: su.tree, setup: { ...su, welcome: su.welcome.replace(/\.\.$/, ".") } }, { width: c.width, phone: c.phone })}</main></div></div>`;
  },
};

/** What the prospect sees at a beat, under the SAMPLE DATA tag. */
export function demoStage(pos, ctx) {
  const b = BEATS[pos] ?? BEATS[0];
  const v = ctx.view;
  const tag = `<p class="fo-demo-tag" aria-label="Sample data">SAMPLE DATA${v.sample?.city ? ` · ${esc(v.sample.city)}` : ""}</p>`;
  return `<div class="is-viewing is-demo dm-stage" data-shows="${b.shows}" data-pos="${pos}">${tag}${BEAT[b.shows](v, ctx)}</div>`;
}

const field = (d, v) => {
  const val = v == null ? "" : String(v);
  const kind = d.kind === "text" ? `type="text" maxlength="300"` : `type="text" inputmode="decimal" maxlength="12"`;
  const ph = d.key === "wage" ? ` placeholder="${WAGE_USD}"` : "";
  return `<label class="dm-field"><span>${esc(d.label)}</span><input ${kind} name="${d.key}" value="${esc(val)}"${ph} data-answer title="${esc(d.q)}"></label>`;
};

/** Hagen's strip: the steps, the clock, the next line, the discovery fields, and the figures' source. */
export function presenterStrip(pos, ctx) {
  const b = BEATS[pos] ?? BEATS[0];
  const steps = STEPS.map((s, i) => `<li class="dm-step${i === b.step ? " is-here" : ""}${i < b.step ? " is-done" : ""}"${i === b.step ? ' aria-current="step"' : ""}>`
    + `<span class="mono-n">${i + 1}</span>${esc(s.title)}${s.beats.length > 1 && i === b.step ? ` <span class="dm-beat">${b.beat + 1} of ${s.beats.length}</span>` : ""}</li>`).join("");
  const f = ctx.figures;
  const source = f ? (f.own ? `Their own file: ${rangeSay(f)}.` : `No file from them: the sample's figures, ${rangeSay(f)}.`) : "No figures yet.";
  const who = ctx.view.sample?.business ?? ctx.view.business;
  return `<aside class="dm-strip" aria-label="Presenter">`
    + `<p class="ow-tag">DEMO · ${esc(who)}${ctx.view.sample?.city ? ` · ${esc(ctx.view.sample.city)}` : ""}</p>`
    + `<ol class="dm-steps">${steps}</ol>`
    + `<p class="dm-left" data-left>${esc(ctx.left ?? "")}</p>`
    + `<p class="ow-tag">NEXT LINE</p><p class="dm-say" data-say>${esc(sayFor(pos, ctx.answers, f))}</p>`
    + `<div class="dm-nav"><button type="button" data-step-by="-1"${pos === 0 ? " disabled" : ""}>← Back</button><button type="button" data-step-by="1"${pos === BEATS.length - 1 ? " disabled" : ""}>Next →</button></div>`
    + `<form class="dm-form" data-discovery autocomplete="off"><p class="ow-tag">DISCOVERY</p>${DISCOVERY.map((d) => field(d, ctx.answers?.[d.key])).join("")}`
    + `<p class="dm-small">Hours at $${esc(ctx.answers?.wage || WAGE_USD)} an hour over ${WORK_DAYS} working days a month.</p>`
    + `<button type="button" data-save-answers>Save the answers</button><p class="dm-small" role="status" aria-live="polite" data-saved>${esc(ctx.saved ?? "")}</p></form>`
    + `<p class="dm-small">${esc(source)}</p><p class="dm-small">← → move between steps.</p></aside>`;
}

/** The minutes left in a step, as the strip says them. */
export function leftSay(pos, startedAt, now = Date.now()) {
  const s = STEPS[(BEATS[pos] ?? BEATS[0]).step];
  if (s.minutes == null) return "One line.";
  const ms = s.minutes * 60000 - (now - (startedAt ?? now));
  return ms > 0 ? `${Math.ceil(ms / 60000)} min left` : `${Math.ceil(-ms / 60000) || 1} min over`;
}
