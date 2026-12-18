// Films the site's B-roll (scripts/broll/reels.html) frame by frame and encodes each reel as a looping MP4 and a
// poster, into assets/broll/. Every reel is drawn by code on invented records and says "Illustration" in its corner.
//
//   node scripts/broll/record.mjs              every reel
//   node scripts/broll/record.mjs hero build   just these
//
// Needs Playwright's Chromium and ffmpeg. The frames are stepped by the reel's own clock, so a take is the same every
// time and the loop's last frame meets its first.
import { createRequire } from "node:module";
import { mkdirSync, rmSync, statSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const here = fileURLToPath(new URL(".", import.meta.url));
const out = fileURLToPath(new URL("../../assets/broll/", import.meta.url));
const ALL = ["hero", "intake", "model", "build", "record", "margin", "stock", "screen"];
const pick = process.argv.slice(2).filter((a) => ALL.includes(a));
const FPS = 30;

mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
for (const name of pick.length ? pick : ALL) {
  const page = await browser.newPage({ viewport: { width: 400, height: 300 } });
  await page.goto(`file://${here}reels.html?r=${name}`);
  await page.waitForFunction(() => window.READY === true, null, { timeout: 30000 });
  const { w, h, seconds } = await page.evaluate(() => ({ w: window.REEL.w, h: window.REEL.h, seconds: window.REEL.seconds }));
  const dir = `/tmp/broll-${name}`;
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const frames = Math.round(seconds * FPS);
  const { writeFileSync } = await import("node:fs");
  for (let i = 0; i < frames; i++) {
    const data = await page.evaluate((t) => { window.REEL.draw(t); return document.getElementById("c").toDataURL("image/jpeg", 0.92); }, i / FPS);
    writeFileSync(`${dir}/${String(i).padStart(4, "0")}.jpg`, Buffer.from(data.split(",")[1], "base64"));
  }
  const width = name === "hero" ? 1920 : 1600;
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-framerate", String(FPS), "-i", `${dir}/%04d.jpg`,
    "-vf", `scale=${width}:-2`, "-c:v", "libx264", "-preset", "slow", "-crf", name === "hero" ? "26" : "27",
    "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-an", `${out}${name}.mp4`]);
  // the poster: the frame a visitor sees before the video plays, or instead of it when motion is turned down
  const still = Math.round(Math.min(seconds * 0.6, seconds - 1.5) * FPS);
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", `${dir}/${String(still).padStart(4, "0")}.jpg`,
    "-vf", `scale=${width}:-2`, "-q:v", "5", `${out}${name}.jpg`]);
  console.log(`${name}: ${frames} frames, ${w}x${h}, ${(statSync(`${out}${name}.mp4`).size / 1e6).toFixed(2)} MB`);
  rmSync(dir, { recursive: true, force: true });
  await page.close();
}
await browser.close();
