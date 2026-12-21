#!/usr/bin/env node
// Try a live connection before it is kept (docs/build/LIVE.md): reads it once, says what it would bring, keeps nothing.
//   node scripts/live.mjs folder <settings.json>      node scripts/live.mjs database <settings.json>
// The settings file holds a login: keep it outside this repository and delete it afterwards. Its shape is in
// lib/live_folder.js and lib/live_database.js.
import { readFileSync } from "node:fs";
import { memoryStore } from "../lib/agent_store.js";
import { memoryLiveStore, seal } from "../lib/live_store.js";
import { readLive } from "../lib/live_run.js";
import { readAnyFile } from "../lib/owner_route.js";

const [kind, file] = process.argv.slice(2);
if (!["folder", "database"].includes(kind) || !file) {
  console.error("node scripts/live.mjs <folder|database> <settings.json>");
  process.exit(2);
}
const key = Buffer.alloc(32, 1).toString("base64url"), conn = { id: "try", client_id: "try", kind, name: `your ${kind === "folder" ? "drop folder" : "database"}` };
const store = memoryStore(), live = memoryLiveStore([{ ...conn, sealed: seal(key, conn, JSON.parse(readFileSync(file, "utf8"))) }]);
const [r] = await readLive({ store, live, key, read: readAnyFile });
for (const [k, n] of Object.entries(r.changed)) console.log(`${k}: ${n.added.toLocaleString("en-US")} lines read`);
if (r.said) console.log(r.said);
if (r.ok && !Object.keys(r.changed).length && !r.said) console.log("It connects, and there is nothing in it to read yet.");
process.exit(r.ok ? 0 : 1);
