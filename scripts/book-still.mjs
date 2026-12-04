#!/usr/bin/env node
// The booking page's still frames (task 10a, docs/build/SPEC.md section 14.3), for Hagen's look: /book as
// a visitor sees it after picking the first open time and dropping Henderson Supply's invented invoice
// export, on a desktop and a phone. The repo is served on a local port for the length of the shots; the
// page is book.html itself, with a few lines added that choose the file and the time the way a visitor would.
//   node scripts/book-still.mjs        (needs Edge or Chrome installed)
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { existsSync, mkdirSync } from "node:fs";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".csv": "text/csv", ".svg": "image/svg+xml", ".png": "image/png" };
const FILE = "/scripts/fixtures/henderson/MADE-UP-henderson-invoice-lines.csv";
const VISITOR = `<script type="module">
// what a visitor does: drop the file, then pick the first stone
const text = await (await fetch(${JSON.stringify(FILE)})).text();
const dt = new DataTransfer(); dt.items.add(new File([text], "invoices.csv", { type: "text/csv" }));
const input = document.querySelector("#bk-file"); input.files = dt.files; input.dispatchEvent(new Event("change"));
setTimeout(() => [...document.querySelectorAll(".au-stone")].at(-1)?.dispatchEvent(new MouseEvent("click", { bubbles: true })), 300);
</script>`;

export const SHOTS = [
  { name: "desktop", width: 1440, height: 2300 },
  { name: "phone", width: 390, height: 3000 },
];

function serve() {
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, "http://x");
    let p = decodeURIComponent(url.pathname);
    if (p === "/book" || p === "/book.html") {
      // headless Chrome keeps a window at least ~500px wide, so a phone shot pins the page to its width
      const w = Number(url.searchParams.get("w"));
      const pin = w ? `<style>html, body { width: ${w}px; overflow-x: hidden; }</style>` : "";
      const html = (await readFile(path.join(root, "book.html"), "utf8")).replace("</head>", `${pin}</head>`).replace("</body>", `${VISITOR}\n</body>`);
      res.writeHead(200, { "content-type": "text/html" });
      return res.end(html);
    }
    const file = path.join(root, p);
    if (!file.startsWith(root) || !existsSync(file)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { "content-type": TYPES[path.extname(file)] ?? "application/octet-stream" });
    res.end(await readFile(file));
  });
  return new Promise((ok) => server.listen(0, "127.0.0.1", () => ok(server)));
}

function browser() {
  const tries = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"];
  return tries.find((p) => existsSync(p)) ?? null;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const exe = browser();
  if (!exe) { console.error("book-still: no Chrome or Edge found."); process.exit(1); }
  const server = await serve();
  const base = `http://127.0.0.1:${server.address().port}`;
  const out = path.join(root, "docs", "review");
  mkdirSync(out, { recursive: true });
  try {
    for (const s of SHOTS) {
      const shot = path.join(out, `book-${s.name}.png`);
      await promisify(execFile)(exe, ["--headless=new", "--disable-gpu", "--hide-scrollbars", `--window-size=${s.width},${s.height}`, "--force-device-scale-factor=1",
        "--virtual-time-budget=8000", `--screenshot=${shot}`, `${base}/book${s.width < 500 ? `?w=${s.width}` : ""}`]);
      console.log(`${s.name}: ${path.relative(root, shot)}`);
    }
  } finally { server.close(); }
}
