// Films the site's demo videos from the signed-in product itself, live: real clicks and typing in the real app
// (app.html, assets/owner-app.js, lib/owner_route.js) on the proving ground's invented company, served by
// scripts/trial/serve.mjs. Frames are taken between steps; a soft spotlight follows the action; the last frames fade
// into the first so each film loops. Every film is labelled on the site as the product on an invented company.
//
//   node scripts/trial/serve.mjs ashgrove --day 12 --port 4173     (in another terminal; a fresh start per take)
//   node scripts/broll/film-app.cjs                                 every film, in order, into assets/broll/
//   node scripts/broll/film-app.cjs app-gaps                        just one (the films after it expect its state)
//
// Needs Playwright's Chromium, ffmpeg and Python with Pillow. BASE= points it at another address.
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs');
const FPS = 30, OUT = process.env.OUT || require('path').join(__dirname, '../../assets/broll');
fs.mkdirSync(OUT, { recursive: true });
const ease = (t) => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const SPOT = '#spot{position:absolute;z-index:2147483647;pointer-events:none;border-radius:6px;outline:2px solid #2c63e8;outline-offset:3px;box-shadow:0 0 0 200vmax rgba(18,20,26,.07)}';

async function take(page, name, script) {
  const dir = require('path').join(require('os').tmpdir(), `film-${name}`); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  let n = 0, y = 0, spot = null, op = 0;
  const draw = async () => page.evaluate(({ y, spot, op, css }) => {
    if (!document.getElementById('spot-css')) { const s = document.createElement('style'); s.id = 'spot-css'; s.textContent = css; document.head.appendChild(s); }
    let d = document.getElementById('spot'); if (!d) { d = document.createElement('div'); d.id = 'spot'; document.body.appendChild(d); }
    document.documentElement.style.scrollBehavior = 'auto'; scrollTo(0, y);
    if (!spot || op <= 0.001) { d.style.display = 'none'; return; }
    Object.assign(d.style, { display: 'block', left: spot.x + 'px', top: spot.y + 'px', width: spot.w + 'px', height: spot.h + 'px', opacity: String(op) });
  }, { y, spot, op, css: SPOT });
  const shot = async () => { await draw(); await page.screenshot({ path: `${dir}/${String(n++).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 90 }); };
  const hold = async (sec) => { await shot(); const src = `${dir}/${String(n - 1).padStart(4, '0')}.jpg`; for (let i = 1; i < Math.round(sec * FPS); i++) fs.copyFileSync(src, `${dir}/${String(n++).padStart(4, '0')}.jpg`); };
  const rectOf = async (sel, i = 0) => page.evaluate(([sel, i]) => { const all = document.querySelectorAll(sel); const el = i < 0 ? all[all.length + i] : all[i]; if (!el) return null; const q = el.getBoundingClientRect(); return { x: q.left + scrollX, y: q.top + scrollY, w: q.width, h: q.height }; }, [sel, i]);
  // move the scroll to `ty` (or keep it) and the spotlight to `sel` (or off) over `sec` seconds
  const move = async ({ to, sel, i = 0, sec = 0.8, pad = 0 }) => {
    const y0 = y, s0 = spot, o0 = op;
    const r = sel ? await rectOf(sel, i) : null;
    const ty = to === 'spot' && r ? Math.max(0, r.y - 140 - pad) : (typeof to === 'number' ? to : y0);
    const frames = Math.max(1, Math.round(sec * FPS));
    for (let k = 1; k <= frames; k++) {
      const t = ease(k / frames); y = y0 + (ty - y0) * t;
      if (s0 && r) { spot = { x: s0.x + (r.x - s0.x) * t, y: s0.y + (r.y - s0.y) * t, w: s0.w + (r.w - s0.w) * t, h: s0.h + (r.h - s0.h) * t }; op = 1; }
      else if (r) { spot = r; op = o0 + (1 - o0) * t; } else if (s0) { op = o0 * (1 - t); }
      await shot();
    }
    if (!r) spot = op > 0 ? spot : null;
  };
  const type = async (sel, text, cps = 26) => {
    await page.click(sel); const per = Math.max(1, Math.round(FPS / cps));
    for (const ch of text) { await page.keyboard.type(ch); await shot(); for (let i = 1; i < per; i++) await shot(); }
  };
  const press = async (sel, waitFor) => { await page.click(sel); if (waitFor) await page.waitForSelector(waitFor, { timeout: 15000 }); await page.waitForTimeout(400); };
  await script({ hold, move, type, press, rectOf, page, shot, setY: (v) => { y = v; } });
  // the loop: crossfade the last frames into the first
  const first = `${dir}/0000.jpg`, last = `${dir}/${String(n - 1).padStart(4, '0')}.jpg`;
  execFileSync('python3', ['-c', `
from PIL import Image
a=Image.open('${last}').convert('RGB'); b=Image.open('${first}').convert('RGB')
for k in range(1,19): Image.blend(a,b,k/18).save('${dir}/%04d.jpg' % (${n}+k-1), quality=90)`]);
  n += 18;
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', `${dir}/%04d.jpg`, '-vf', 'scale=1600:-2', '-c:v', 'libx264', '-preset', 'slow', '-crf', '26', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', `${OUT}/${name}.mp4`]);
  const poster = Math.min(n - 20, Math.round(n * 0.62));
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', `${dir}/${String(poster).padStart(4, '0')}.jpg`, '-vf', 'scale=1600:-2', '-q:v', '4', `${OUT}/${name}.jpg`]);
  if (name === 'app-today') execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', `${dir}/0000.jpg`, '-vf', 'scale=1600:-2', '-q:v', '3', `${OUT}/app-today-still.jpg`]);
  console.log(name, n, 'frames', (n / FPS).toFixed(1) + 's', (fs.statSync(`${OUT}/${name}.mp4`).size / 1024).toFixed(0) + ' KB');
}

const NORDEN = "Norden put fasteners up again and I only saw it when the bill came. Which suppliers went up on me, and on what?";
const CARBIDE = "Every machine shop I sell to uses carbide inserts. Which ones aren't buying them from me?";
// the list made from the gap just said, not one the product found by itself
const MADE = '.yr-ready[data-own-p^="g:"]';
const REELS = {
  // the owner names a gap in their own words, and it comes back ready
  'app-gaps': async ({ hold, move, type, press }) => {
    await hold(0.8);
    await move({ sel: '.yr-gap', i: 0, sec: 0.7 }); await hold(0.9);
    await move({ sel: '.yr-gap', i: 2, sec: 0.6 }); await hold(0.6);
    await move({ to: 'spot', sel: '[data-gap-form]', sec: 0.9 }); await hold(0.4);
    await type('[data-gap-words]', NORDEN, 30); await hold(0.5);
    await press('[data-gap-form] button[type="submit"], [data-gap-form] button', '.yr-gap.is-ready');
    await move({ to: 'spot', sel: '.yr-gap.is-ready', i: -1, sec: 0.9, pad: 80 }); await hold(1.4);
    await move({ to: 'spot', sel: MADE, i: -1, sec: 0.9, pad: 300 }); await hold(2.0);
    await move({ to: 0, sec: 0.9 }); await hold(0.4);
  },
  // the list it made waits for the owner; Keep makes it built and puts it on Today
  'app-build': async ({ hold, move, press, page }) => {
    await move({ to: 'spot', sel: MADE, i: -1, sec: 0.01, pad: 300 }); await hold(1.6);
    await move({ sel: `${MADE} [data-own-keep]`, i: -1, sec: 0.6 }); await hold(0.7);
    await press(`${MADE} [data-own-keep]`);
    await page.waitForTimeout(800);
    await move({ to: 0, sel: '.yr-gap.is-built', i: -1, sec: 1.0 }); await hold(1.8);
    await move({ to: 'spot', sel: '.yr-list:not(.yr-ready)', i: -1, sec: 1.0, pad: 440 }); await hold(2.0);
    await move({ sec: 0.6 }); await hold(0.4);
  },
  // a gap it finds by reading the books: who should be buying and never has
  'app-finds': async ({ hold, move, type, press }) => {
    await move({ to: 'spot', sel: '[data-gap-form]', sec: 0.01 }); await hold(0.6);
    await type('[data-gap-words]', CARBIDE, 30); await hold(0.4);
    await press('[data-gap-form] button', MADE);
    await move({ to: 'spot', sel: MADE, i: -1, sec: 1.0, pad: 300 }); await hold(3.0);
    await move({ sec: 0.6 }); await hold(0.3);
  },
  'app-today': async ({ hold, move }) => {
    await hold(1.0);
    await move({ sel: '.ow-draft-card', i: -1, sec: 0.8 }); await hold(1.8);
    await move({ to: 'spot', sel: 'section', i: -1, sec: 1.2, pad: -60 }); await hold(2.6);
    await move({ to: 0, sec: 1.0 }); await hold(0.4);
  },
  'app-tiein': async ({ hold, move, page }) => {
    await page.addStyleTag({ content: 'body{padding-bottom:600px} li:has(> [data-plan]), [data-plan], [data-plan] ~ * {display:none!important}' }); // the files alone: the test server has no card behind it
    await move({ to: 'spot', sel: '.wr-plate', i: 0, sec: 0.01, pad: -40 }); await move({ sec: 0.01 }); await hold(0.8);
    await move({ sel: '.wr-plate', i: 0, sec: 0.6 }); await hold(1.2);
    await move({ sel: '.wr-plate', i: 1, sec: 0.5 }); await hold(1.2);
    await move({ sel: '.wr-plate', i: 2, sec: 0.5 }); await hold(1.2);
    await move({ sec: 0.6 }); await hold(0.6);
  },
  // the map: from the whole business to one customer, down to the lines of the owner's own file it rests on
  'app-map': async ({ hold, move, press, setY }) => {
    const customers = '[href="#business?thing=customer"]', one = '[href^="#business?thing=customer&key="]';
    await hold(1.0);
    await move({ sel: customers, i: 0, sec: 0.7 }); await hold(0.6);
    await press(customers, one); setY(0); await move({ sec: 0.01 }); await hold(1.0);
    await move({ sel: one, i: 0, sec: 0.7 }); await hold(0.5);
    await press(one, '.ws-src, [data-src], table'); setY(0); await move({ sec: 0.01 }); await hold(1.6);
    await move({ to: 560, sec: 1.4 }); await hold(2.2);
  },
};
const PLAN = [['app-gaps', '#built'], ['app-build', '#built'], ['app-finds', '#built'], ['app-today', '#home'], ['app-tiein', '#wiring'], ['app-map', '#business']];
(async () => {
  const base = process.env.BASE || 'http://127.0.0.1:4173/';
  const pick = process.argv.slice(2);
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1.1112 });
  const page = await ctx.newPage();
  // no other company is named on the site (RULES.md): the invented owner's sentence says "Our software" on film
  await page.addInitScript(() => {
    const plain = () => { const w = document.createTreeWalker(document.documentElement, NodeFilter.SHOW_TEXT); while (w.nextNode()) if (w.currentNode.data.includes('QuickBooks')) w.currentNode.data = w.currentNode.data.replaceAll('QuickBooks', 'Our software'); };
    new MutationObserver(plain).observe(document, { childList: true, subtree: true, characterData: true });
  });
  await page.goto(base, { waitUntil: 'networkidle' });
  for (const [name, room] of PLAN) {
    if (pick.length && !pick.includes(name)) continue;
    await page.goto(base.replace(/\/$/, '') + '/app' + room, { waitUntil: 'networkidle' }).catch(() => {});
    await page.waitForTimeout(1200);
    await take(page, name, REELS[name]);
  }
  await b.close();
})();
