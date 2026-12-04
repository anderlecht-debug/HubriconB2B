#!/usr/bin/env node
// The demo's sample screens (docs/build/SPEC.md section 14.4, task 9c): Henderson Supply's owner app, made up
// on a fixed day by scripts/owner-still.mjs, written once to assets/demo-henderson.json. The Forest's demo
// (#demo=<Meet>) reads it and puts the prospect's company name, first name and city in it (lib/meet.js
// personalise), under a SAMPLE DATA tag. Deployed code never imports scripts/, so the screens are kept as a
// file; lib/meet.test.mjs fails when the file is stale.
//   node scripts/demo-view.mjs
import { writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { hendersonViews } from "./owner-still.mjs";

export const DEMO_FILE = path.join(path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), "assets", "demo-henderson.json");

export async function demoView() {
  return JSON.stringify((await hendersonViews()).live) + "\n";
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  writeFileSync(DEMO_FILE, await demoView());
  console.log(path.relative(process.cwd(), DEMO_FILE));
}
