#!/usr/bin/env node
/** node scripts/verify/look_report.mjs <run folder>...: what look.mjs measured in those runs, the widest-spread flaw first. Same element and rule: one line. */
import { existsSync, readFileSync } from "node:fs";
import { RULES } from "./look.mjs";
const by = new Map(), args = process.argv.slice(2), most = Number(args.find((a) => a.startsWith("--most="))?.slice(7) ?? 200); let screens = 0;
for (const dir of args.filter((a) => !a.startsWith("--"))) { if (!existsSync(`${dir}/result.json`)) continue; for (const r of JSON.parse(readFileSync(`${dir}/result.json`, "utf8")).results) { screens += r.pictures.length; for (const f of r.looks ?? []) { const k = `${f.rule}|${f.who}`; if (!by.has(k)) by.set(k, { ...f, at: new Set() }); by.get(k).at.add(`${r.id.replace("app/", "")}-${f.at}`); } } }
const all = [...by.values()].sort((a, b) => b.at.size - a.at.size), sum = (l) => l.reduce((n, f) => n + f.at.size, 0);
console.log(`${screens} pictures. ${all.length} different flaws, ${sum(all)} places.`);
for (const [rule, means] of Object.entries(RULES)) { const l = all.filter((f) => f.rule === rule); if (!l.length) continue; console.log(`\n${rule}: ${means}. ${l.length} different, ${sum(l)} places`); for (const f of l.slice(0, most)) console.log(`  ${f.at.size}x ${f.who} | "${f.text}" | ${f.more} | ${[...f.at][0]}`); }
