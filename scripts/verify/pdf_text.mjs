/**
 * The words on each page of a PDF this browser printed, for the checks that nothing is missing from paper. Chrome writes each line as numbers of
 * letters in a font, one byte or two each, and each font's own table says which letter a number is.
 *   pdfPages(buffer) -> [{ text, width, height }], the words of a page in the order they were drawn, sizes in points
 */
import { inflateSync } from "node:zlib";

export function pdfPages(buffer) {
  const raw = Buffer.from(buffer).toString("latin1"), objects = new Map();
  for (const m of raw.matchAll(/(?:^|[\r\n])(\d+) 0 obj\b([^]*?)endobj/g)) objects.set(Number(m[1]), m[2]);
  const stream = (o) => { const at = /stream\r?\n/.exec(o); if (!at) return ""; const body = Buffer.from(o.slice(at.index + at[0].length, o.lastIndexOf("endstream")), "latin1"); return /FlateDecode/.test(o.slice(0, at.index)) ? inflateSync(body, { finishFlush: 2 }).toString("latin1") : body.toString("latin1"); };
  const letters = new Map(), utf16 = (hex) => String.fromCharCode(...(hex.match(/.{4}/g) ?? []).map((x) => parseInt(x, 16)));
  const lettersOf = (id) => {
    if (letters.has(id)) return letters.get(id);
    const map = Object.assign(new Map(), { wide: /\/Subtype\s*\/Type0/.test(objects.get(id) ?? "") }), to = /\/ToUnicode (\d+) 0 R/.exec(objects.get(id) ?? ""), cmap = to ? stream(objects.get(Number(to[1]))) : "";
    for (const b of cmap.matchAll(/beginbfchar([^]*?)endbfchar/g)) for (const [, a, u] of b[1].matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g)) map.set(parseInt(a, 16), utf16(u));
    for (const b of cmap.matchAll(/beginbfrange([^]*?)endbfrange/g)) for (const [, a, z, u] of b[1].matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g)) for (let i = parseInt(a, 16), n = 0; i <= parseInt(z, 16); i += 1, n += 1) map.set(i, String.fromCharCode(parseInt(u, 16) + n));
    letters.set(id, map); return map;
  };
  const kids = (id) => { const o = objects.get(id) ?? ""; return /\/Type\s*\/Pages\b/.test(o) ? [...(/\/Kids\s*\[([^\]]*)\]/.exec(o)?.[1] ?? "").matchAll(/(\d+) 0 R/g)].flatMap((m) => kids(Number(m[1]))) : [o]; };
  const root = [...objects].find(([, o]) => /\/Type\s*\/Pages\b/.test(o) && !/\/Parent\b/.test(o))[0];
  return kids(root).map((o) => {
    const box = /\/MediaBox\s*\[([^\]]*)\]/.exec(o)[1].trim().split(/\s+/).map(Number), res = /\/Resources\s+(\d+) 0 R/.exec(o), where = res ? objects.get(Number(res[1])) : o, fonts = Object.fromEntries([...(/\/Font\s*<<([^]*?)>>/.exec(where)?.[1] ?? "").matchAll(/\/(\w+)\s+(\d+) 0 R/g)].map((m) => [m[1], Number(m[2])]));
    let text = "", font = null;
    const one = (hex) => { const l = font == null ? null : lettersOf(font); return l ? (hex.match(l.wide ? /.{4}/g : /../g) ?? []).map((x) => l.get(parseInt(x, 16)) ?? "").join("") : ""; }, plain = (s) => { const bytes = [...s.replace(/\\([0-7]{1,3}|[^])/g, (_, c) => (/^[0-7]/.test(c) ? String.fromCharCode(parseInt(c, 8)) : ({ n: "\n", r: "\r", t: "\t", b: "\b", f: "\f" })[c] ?? c))].map((c) => c.charCodeAt(0).toString(16).padStart(2, "0")).join(""); return one(bytes); };
    for (const c of /\/Contents\s*(?:\[([^\]]*)\]|(\d+) 0 R)/.exec(o)?.slice(1).filter(Boolean).flatMap((s) => (/R/.test(s) ? [...s.matchAll(/(\d+) 0 R/g)].map((m) => Number(m[1])) : [Number(s)])) ?? [])
      for (const m of stream(objects.get(c)).matchAll(/\/(\w+)\s+[\d.]+\s+Tf|\[((?:<[^>]*>|\((?:\\[^]|[^\\)])*\)|[^\]<(])*)\]\s*TJ|<([0-9a-fA-F]+)>\s*Tj|\(((?:\\[^]|[^\\)])*)\)\s*Tj|\bET\b/g)) {
        if (m[1]) font = fonts[m[1]] ?? null;
        else if (m[2] != null) text += [...m[2].matchAll(/<([0-9a-fA-F]*)>|\(((?:\\[^]|[^\\)])*)\)/g)].map((x) => (x[1] != null ? one(x[1]) : plain(x[2]))).join("");
        else if (m[3]) text += one(m[3]); else if (m[4] != null) text += plain(m[4]); else text += " ";
      }
    return { text: text.replace(/\s+/g, " ").trim(), width: box[2] - box[0], height: box[3] - box[1] };
  });
}
