/**
 * Names a file uses and never defines. JavaScript says so only when the line runs, so one missed import stands until somebody opens the
 * screen it is on (a page holding a list an owner's AI made did, for a day). This reads the files instead: `node --test scripts/fast/names.test.mjs`.
 *
 *   namesMissing(js)     [{ name, line }]: used, and neither imported, declared nor built in
 *
 * A file whose text is laid after another's before it runs says what it takes from there: a comment "global a, b" at its top.
 *
 * Its limit: a name declared anywhere in a file counts for the whole file, so one used outside the function it belongs to is not found.
 */
const WORDS = new Set("await break case catch class const continue debugger default delete do else export extends finally for function if import in instanceof let new null of return static super switch this throw true false try typeof undefined var void while with yield async get set as from arguments".split(" "));
const BROWSER = "onmessage postMessage Worker window document location history navigator localStorage sessionStorage self top parent getComputedStyle requestAnimationFrame cancelAnimationFrame matchMedia scrollTo scrollBy innerWidth innerHeight Element HTMLElement HTMLInputElement HTMLFormElement HTMLDialogElement HTMLSelectElement HTMLTextAreaElement SVGElement Node Image FileReader DOMParser XMLSerializer IntersectionObserver ResizeObserver MutationObserver PublicKeyCredential Notification EventSource confirm alert prompt open close print addEventListener removeEventListener dispatchEvent CSS caches clients registration skipWaiting InputEvent KeyboardEvent MouseEvent PointerEvent SubmitEvent DataTransfer Audio devicePixelRatio scrollX scrollY createImageBitmap RadioNodeList screen visualViewport NodeFilter NodeList HTMLCollection DOMMatrix DOMRect SVGGraphicsElement CSSStyleSheet CSSStyleRule ClipboardEvent require module exports";
const KNOWN = new Set([...Object.getOwnPropertyNames(globalThis), ...BROWSER.split(" ")]);
const NOT_A_METHOD = new Set(["if", "for", "while", "switch", "with", "catch", "function", "return", "await", "typeof"]);
const NAME = /[\p{ID_Start}$_#][\p{ID_Continue}$\u200c\u200d]*/uy, NUMBER = /(?:0[xob][\da-f_]+|\d[\d_]*\.?[\d_]*(?:e[+-]?\d+)?|\.\d+)n?/iy;

/** The file as its words and signs, with no comment, string or pattern in it: [{ t: "name" | "sign" | "value", v, at }]. */
function tokensOf(js) {
  const out = [];
  let i = 0;
  const put = (t, v, at = i) => out.push({ t, v, at });
  // after a value a slash divides; anywhere else it opens a pattern
  const divides = () => { const p = out.at(-1); return p && (p.t === "value" || (p.t === "name" && (!WORDS.has(p.v) || ["this", "super", "null", "true", "false"].includes(p.v))) || p.v === ")" || p.v === "]" || p.v === "}"); };
  function read(end) {
    while (i < js.length) {
      const c = js[i];
      if (/\s/.test(c)) { i++; continue; }
      if (js.startsWith("//", i) || (i === 0 && js.startsWith("#!"))) { i = js.indexOf("\n", i); if (i < 0) i = js.length; continue; }
      if (js.startsWith("/*", i)) { i = js.indexOf("*/", i) + 2; continue; }
      if (c === '"' || c === "'") { const at = i++; while (js[i] !== c) i += js[i] === "\\" ? 2 : 1; i++; put("value", "", at); continue; }
      if (c === "`") {
        const at = i++;
        put("sign", "(", at);
        while (js[i] !== "`") { if (js[i] === "\\") i += 2; else if (js.startsWith("${", i)) { i += 2; put("sign", "("); read("}"); put("sign", ")"); } else i++; }
        i++; put("sign", ")");
        continue;
      }
      if (c === "/" && !divides()) { const at = i++; for (let set = false; set || js[i] !== "/"; i++) { if (js[i] === "\\") i++; else if (js[i] === "[") set = true; else if (js[i] === "]") set = false; } i++; while (/[a-z]/.test(js[i] ?? "")) i++; put("value", "", at); continue; }
      NAME.lastIndex = NUMBER.lastIndex = i;
      const n = NAME.exec(js);
      if (n) { put("name", n[0]); i = NAME.lastIndex; continue; }
      const d = NUMBER.exec(js);
      if (d) { put("value", ""); i = NUMBER.lastIndex; continue; }
      if (c === end) { i++; return; }
      const sign = ["...", "=>", "?."].find((x) => js.startsWith(x, i) && !(x === "?." && /\d/.test(js[i + 2]))) ?? c;
      put("sign", sign); i += sign.length;
      if (c === "{") { read("}"); put("sign", "}"); }
    }
  }
  read(null);
  return out;
}

export function namesMissing(js) {
  const ts = tokensOf(js), pair = new Map(), open = [], bound = new Set([...js.matchAll(/\/\* global ([\w$, ]+)\*\//g)].flatMap((m) => m[1].split(/[\s,]+/))), notUse = new Set();
  ts.forEach((x, k) => { if (x.t !== "sign") return; if ("([{".includes(x.v)) open.push(k); else if (")]}".includes(x.v)) { const o = open.pop(); pair.set(k, o); pair.set(o, k); } });
  const is = (k, v) => ts[k]?.v === v && ts[k].t !== "value", take = (a, b) => { for (let k = a; k <= b; k++) if (ts[k].t === "name" && !WORDS.has(ts[k].v)) bound.add(ts[k].v); };
  const pattern = (k) => { if (is(k, "{") || is(k, "[")) { take(k, pair.get(k)); return pair.get(k) + 1; } if (ts[k]?.t === "name") bound.add(ts[k].v); return k + 1; };
  ts.forEach((x, k) => {
    if (x.v === "=>") { if (is(k - 1, ")")) take(pair.get(k - 1), k - 1); else take(k - 1, k - 1); }
    if (x.t !== "name" || is(k - 1, ".") || is(k - 1, "?.")) return;
    if (x.v === "import" && !is(k + 1, "(") && !is(k + 1, ".")) { let e = k + 1; while (e < ts.length && !is(e, "from") && ts[e].t !== "value") e++; take(k + 1, e - 1); }
    else if (x.v === "export" && is(k + 1, "{") && is(pair.get(k + 1) + 1, "from")) take(k + 1, pair.get(k + 1));
    else if (["const", "let", "var"].includes(x.v)) { let e = pattern(k + 1); if (is(e, "of") || is(e, "in")) return; while (e < ts.length) { if (is(e, ";") || is(e, ")") || is(e, "]") || is(e, "}")) break; if (is(e, ",")) e = pattern(e + 1); else e = "([{".includes(ts[e].v || " ") && ts[e].t === "sign" ? pair.get(e) + 1 : e + 1; } }
    else if (x.v === "function" || x.v === "class") { let n = k + 1; if (is(n, "*")) n++; if (ts[n]?.t === "name" && !WORDS.has(ts[n].v)) bound.add(ts[n++].v); if (is(n, "(")) take(n, pair.get(n)); }
    else if (x.v === "catch" && is(k + 1, "(")) take(k + 1, pair.get(k + 1));
    else if (is(k + 1, "(") && is(pair.get(k + 1) + 1, "{") && !NOT_A_METHOD.has(x.v)) { take(k + 1, pair.get(k + 1)); notUse.add(k); }
  });
  const out = new Map();
  ts.forEach((x, k) => {
    if (x.t !== "name" || WORDS.has(x.v) || x.v[0] === "#" || bound.has(x.v) || KNOWN.has(x.v) || out.has(x.v) || notUse.has(k) || is(k - 1, ".") || is(k - 1, "?.") || is(k - 1, "as")) return;
    if (is(k + 1, ":") && (is(k - 1, "{") || is(k - 1, ",") || is(k - 1, ";") || is(k - 1, "}"))) return;   // the name of a value in an object, or of a loop
    if ((is(k - 1, "break") || is(k - 1, "continue")) && is(k + 1, ";")) return;
    out.set(x.v, js.slice(0, x.at).split("\n").length);
  });
  return [...out].map(([name, line]) => ({ name, line }));
}
