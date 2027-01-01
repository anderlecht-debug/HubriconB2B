/**
 * How a draft looked, on its way from the owner's open screen to their own Claude (docs/build/BUILDER.md, section 6). The pictures are made in the
 * draft's closed frame (assets/built-picture.js) and pass through here for one answer of software_check: kept only while that answer is waited for,
 * and taken away as they are handed over.
 *
 *   picturesIn(xs)               what a screen sent, down to what really is a picture of the size it says, under words of ours: [{ of, src, width, height }]
 *   shownOf(pictures, from, tokens)  -> { shown: [{ says, type, data }], first, last, all }    as many as one answer has room for, one at the least
 */
import { crc32, inflateSync } from "node:zlib";

export const SEEN = { answer: 24_000, waits: 90_000, most: 16, chars: 3_000_000, tokens: 13_000 };
const PICTURE = /^data:(image\/(?:png|jpeg));base64,((?:iVBORw0KGgo|\/9j\/)[A-Za-z0-9+/]+={0,2})$/, side = (v) => (Number.isInteger(v) && v > 0 && v <= 4000 ? v : null);

/** Whether these are the letters of a PNG as a browser writes one: every part whole, and its dots as many as its size takes. */
function isPng(b, width, height) {
  const dots = []; let head = null, at = 8; if (b.toString("hex", 0, 8) !== "89504e470d0a1a0a") return false;
  while (at + 12 <= b.length) {
    const n = b.readUInt32BE(at), type = b.toString("latin1", at + 4, at + 8), end = at + 12 + n; if (end > b.length || crc32(b.subarray(at + 4, end - 4)) !== b.readUInt32BE(end - 4)) return false;
    const d = b.subarray(at + 8, end - 4); if (!head !== (type === "IHDR")) return false;
    if (type === "IHDR") { head = n === 13 && { w: d.readUInt32BE(0), h: d.readUInt32BE(4), each: { 2: 3, 6: 4 }[d[9]] }; if (!head?.each || d[8] !== 8 || d[12] !== 0 || head.w !== width || head.h !== height) return false; }
    if (type === "IDAT") dots.push(d); at = end;
    if (type === "IEND") { const room = (width * head.each + 1) * height; try { return at === b.length && inflateSync(Buffer.concat(dots), { maxOutputLength: room + 1 }).length === room; } catch { return false; } }
  }
  return false;
}
/** The same of a JPEG: its parts in order, its size, and dots enough for that size up to its end. */
function isJpeg(b, width, height) {
  const has = new Set(); let at = 2, size = null, dots = 0; if (b[0] !== 0xff || b[1] !== 0xd8) return false;
  while (at + 4 <= b.length || b[at + 1] === 0xd9) {
    if (b[at] !== 0xff) return false; const m = b[at + 1]; if (m === 0xd9) return at + 2 === b.length && size !== null && has.has(0xda) && dots * 256 >= width * height;
    const n = b.readUInt16BE(at + 2); if (n < 2 || at + 2 + n > b.length) return false;
    if (m >= 0xc0 && m <= 0xc2) { if (n < 8 || size || b[at + 4] !== 8 || b.readUInt16BE(at + 5) !== height || b.readUInt16BE(at + 7) !== width) return false; size = [width, height]; }
    if (m === 0xda && !(size && has.has(0xdb) && has.has(0xc4))) return false;
    has.add(m); at += 2 + n;
    if (m === 0xda) { const from = at; while (at + 1 < b.length && !(b[at] === 0xff && b[at + 1] !== 0 && !(b[at + 1] >= 0xd0 && b[at + 1] <= 0xd7))) at += 1; dots += at - from; }
  }
  return false;
}
const isPicture = (src, width, height) => { const [, type, data] = PICTURE.exec(src) ?? []; if (!type) return false; const b = Buffer.from(data, "base64"); return (type === "image/png" ? isPng : isJpeg)(b, width, height); };
/** What our own page calls a picture (assets/built-frame.js). A look goes by its number: its name is the piece's own words, and stands with the looks. */
const OF = /^(?:the screen(?:, [\d,]{1,6} px wide(?:, further down \(\d\))?| as (?:owner|manager|sales|office|warehouse) sees it| when look \d{1,2} ended)?|on paper(?:, one it prints|, all of it, as the browser prints it)?, sheet \d{1,3} of \d{1,3})$/;
export function picturesIn(xs) {
  const out = []; let chars = 0;
  for (const p of (Array.isArray(xs) ? xs : []).slice(0, SEEN.most)) {
    if (!p || typeof p.src !== "string" || (chars += p.src.length) > SEEN.chars || !side(p.width) || !side(p.height) || !isPicture(p.src, p.width, p.height)) continue;
    out.push({ of: OF.test(p.of) ? p.of : "a part of it", src: p.src, width: p.width, height: p.height });
  }
  return out;
}
/** One answer to an assistant holds 25,000 tokens, words and pictures together (code.claude.com/docs/en/mcp), and a picture is about its width by its height over 750. */
export function shownOf(pictures, from = 1, tokens = SEEN.tokens) {
  const shown = []; let left = Math.min(tokens, SEEN.tokens), i = Math.max(1, from) - 1; const first = i + 1;
  for (; i < pictures.length; i += 1) {
    const p = pictures[i], cost = (p.width * p.height) / 750; if (shown.length && cost > left) break; left -= cost;
    const [, type, data] = PICTURE.exec(p.src); shown.push({ says: `Picture ${i + 1} of ${pictures.length}: ${p.of}`, type, data });
  }
  return { shown, first, last: i, all: pictures.length };
}
