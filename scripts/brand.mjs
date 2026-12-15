#!/usr/bin/env node
// The Hubricon logo, written once (the overhaul of 2026-12-15): the mark, the wordmark and every file made from them.
//
// The mark is "the forward H": two stems and a bar, the right stem brought to a point, so the letter moves forward
// the way a forward-deployed engineer does. One colour, one path, readable at 16px. The wordmark is "Hubricon" set in
// Inter 800 at -0.035em and outlined here, so no file needs the font. Blue (#0b5fff) is the site's one accent.
//
//   node scripts/brand.mjs            write the SVGs, then the PNGs and the .ico (needs Chrome, as scripts/shots.mjs)
//   node scripts/brand.mjs --svg      write the SVGs only
//
// Live: /assets/logo/*.svg, /favicon.svg, /favicon.ico, /favicon-32.png, /apple-touch-icon.png, /icon-512.png, /og.png,
// and the app's icons (/assets/app-icon*). For review, never served (.vercelignore): /brand/alternate-*.svg.
// scripts/site-blocks.mjs imports MARK_D for the nav and the footer, so the page and the files are one drawing.
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
import { BLUE, NIGHT_BLUE, INK, NIGHT, WHITE, MARK_D, ALTERNATES, WORD, WORD_COM } from "./brand-marks.mjs";
export * from "./brand-marks.mjs";

const svg = (w, h, body, extra = "") => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"${extra}>${body}</svg>\n`;
/** The mark alone. */
export const markSvg = (fill = BLUE, d = MARK_D) => svg(64, 64, `<path d="${d}" fill="${fill}"/>`, ' role="img" aria-label="Hubricon"');
/** The lockup: the mark, then the wordmark on its baseline. 64 tall, the word's capitals 30. */
export function lockupSvg({ mark = BLUE, word = INK, d = MARK_D, text = WORD } = {}) {
  const w = Math.ceil(64 + 14 + text.w + 4);
  return svg(w, 64, `<path d="${d}" fill="${mark}"/><path transform="translate(78 17)" d="${text.d}" fill="${word}"/>`, ' role="img" aria-label="Hubricon"');
}
/** The tile: the mark in white on the blue, for a favicon, a home-screen icon and a profile picture. */
export const tileSvg = ({ r = 14, bg = BLUE, fg = WHITE } = {}) => svg(64, 64, `<rect width="64" height="64" rx="${r}" fill="${bg}"/><path transform="translate(11.2 11.2) scale(.65)" d="${MARK_D}" fill="${fg}"/>`);
/** The favicon as a data URL, for a page that sets it inline. */
export const FAVICON_HREF = "/favicon.svg";

/** The share image, 1200 by 630: the headline on near-black easing to charcoal, the lockup, the promise. */
export function ogHtml({ head, key, line }) {
  const h = head.replace(key, `<b>${key}</b>`);
  return `<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:opsz,wght@14..32,400;14..32,600;14..32,800&display=swap">
<style>*{margin:0;box-sizing:border-box}body{width:1200px;height:630px;font-family:Inter,sans-serif;background:linear-gradient(160deg,${NIGHT} 0%,#111827 100%);color:#fff;display:flex;flex-direction:column;justify-content:space-between;padding:64px 72px;border-top:14px solid ${BLUE}}
h1{font-size:84px;line-height:1.02;font-weight:800;letter-spacing:-0.04em;max-width:15ch}h1 b{color:${NIGHT_BLUE};font-weight:800}p{font-size:30px;line-height:1.35;color:#c5cad4;max-width:30ch}.l svg{height:56px;width:auto;display:block}.f{display:flex;justify-content:space-between;align-items:flex-end;gap:40px}</style>
<div class="l">${lockupSvg({ mark: NIGHT_BLUE, word: WHITE })}</div><div class="f"><h1>${h}</h1></div><p>${line}</p>`;
}

/** An .ico that holds PNGs (every browser since IE 11 reads them). */
export function ico(pngs) {
  const head = Buffer.alloc(6 + 16 * pngs.length); head.writeUInt16LE(1, 2); head.writeUInt16LE(pngs.length, 4);
  let at = head.length;
  pngs.forEach(({ size, data }, i) => { const o = 6 + 16 * i; head[o] = size % 256; head[o + 1] = size % 256; head.writeUInt16LE(1, o + 4); head.writeUInt16LE(32, o + 6); head.writeUInt32LE(data.length, o + 8); head.writeUInt32LE(at, o + 12); at += data.length; });
  return Buffer.concat([head, ...pngs.map((p) => p.data)]);
}

export function writeSvgs() {
  const put = (f, s) => { mkdirSync(path.dirname(path.join(root, f)), { recursive: true }); writeFileSync(path.join(root, f), s); };
  put("assets/logo/hubricon-mark.svg", markSvg());
  put("assets/logo/hubricon-mark-white.svg", markSvg(WHITE));
  put("assets/logo/hubricon-light.svg", lockupSvg());                                   // for light backgrounds
  put("assets/logo/hubricon-dark.svg", lockupSvg({ mark: NIGHT_BLUE, word: WHITE }));   // for dark backgrounds
  put("assets/logo/hubricon-com-light.svg", lockupSvg({ text: WORD_COM }));
  put("assets/logo/hubricon-com-dark.svg", lockupSvg({ mark: NIGHT_BLUE, word: WHITE, text: WORD_COM }));
  put("favicon.svg", tileSvg());
  put("assets/app-icon.svg", tileSvg({ r: 0 }));
  for (const [name, d] of Object.entries(ALTERNATES)) {
    put(`brand/alternate-${name}-mark.svg`, markSvg(BLUE, d));
    put(`brand/alternate-${name}-light.svg`, lockupSvg({ d }));
    put(`brand/alternate-${name}-dark.svg`, lockupSvg({ mark: NIGHT_BLUE, word: WHITE, d }));
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  writeSvgs();
  if (!process.argv.includes("--svg")) {
    const { chrome } = await import("./shots.mjs");
    const { HOME, promise } = await import("./pages-v2.mjs");
    const browser = await chrome();
    const render = async (html, w, h, clear) => {
      const { targetId } = await browser.send("Target.createTarget", { url: "about:blank" });
      const { sessionId } = await browser.send("Target.attachToTarget", { targetId, flatten: true });
      const S = (m, p) => browser.send(m, p, sessionId);
      await S("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: false });
      if (clear) await S("Emulation.setDefaultBackgroundColorOverride", { color: { r: 0, g: 0, b: 0, a: 0 } });
      await S("Page.enable");
      await S("Page.navigate", { url: `data:text/html;base64,${Buffer.from(html).toString("base64")}` });
      await S("Runtime.evaluate", { expression: `new Promise((r) => document.readyState === "complete" ? r() : addEventListener("load", r)).then(() => document.fonts.ready).then(() => new Promise((r) => setTimeout(r, 300)))`, awaitPromise: true });
      const { data } = await S("Page.captureScreenshot", { format: "png" });
      await browser.send("Target.closeTarget", { targetId });
      return Buffer.from(data, "base64");
    };
    const fit = (s, n) => `<!doctype html><style>*{margin:0}html,body{background:transparent}svg{display:block;width:${n}px;height:${n}px}</style>${s}`;
    try {
      const png = {};
      for (const n of [16, 32, 48]) png[n] = await render(fit(tileSvg(), n), n, n, true);
      writeFileSync(path.join(root, "favicon.ico"), ico([16, 32, 48].map((size) => ({ size, data: png[size] }))));
      writeFileSync(path.join(root, "favicon-32.png"), png[32]);
      writeFileSync(path.join(root, "apple-touch-icon.png"), await render(fit(tileSvg({ r: 0 }), 180), 180, 180, false));
      writeFileSync(path.join(root, "icon-512.png"), await render(fit(tileSvg({ r: 0 }), 512), 512, 512, false));
      writeFileSync(path.join(root, "assets/app-icon-180.png"), await render(fit(tileSvg({ r: 0 }), 180), 180, 180, false));
      writeFileSync(path.join(root, "assets/app-icon-512.png"), await render(fit(tileSvg({ r: 0 }), 512), 512, 512, false));
      writeFileSync(path.join(root, "og.png"), await render(ogHtml({ head: HOME.head, key: HOME.key, line: promise() }), 1200, 630, false));
    } finally { browser.close(); }
  }
  console.log("logo files written");
}
