/**
 * A call's rosette as a PNG, for the push notification that carries it (docs/history/SPEC.md section 8,
 * task 7g-2): phones show a notification's picture only as a raster image, never as SVG. The strokes
 * come from lib/rosette.js rosetteStrokes, so the picture is the same rosette the app draws: ink
 * strands on paper, and the blue thread when the call landed. Pure Node (zlib), no image library.
 *
 *   rosettePng(fingerprint, { size, landed })  -> Buffer: a size x size PNG
 */
import { deflateSync } from "node:zlib";
import { rosetteStrokes } from "./rosette.js";

const PAPER = [0xf8, 0xf7, 0xf3], INK = [0x0a, 0x0e, 0x17], BLUE = [0x0b, 0x5f, 0xff];
const DRAWN_AT = 120;   // the strokes are laid out as the 120-point SVG is, then scaled to the picture

/** Distance from (px, py) to the segment (ax, ay)-(bx, by). */
function toSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const len = dx * dx + dy * dy;
  const t = len ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len)) : 0;
  const x = ax + t * dx - px, y = ay + t * dy - py;
  return Math.sqrt(x * x + y * y);
}

/** One closed stroke, antialiased: each pixel takes the stroke's colour by how much of it the line covers. */
function stroke(img, size, pts, scale, width, [r, g, b], alpha) {
  const cover = new Float32Array(size * size), touched = [];
  const half = (width * scale) / 2;
  for (let i = 1; i < pts.length; i++) {
    const ax = pts[i - 1][0] * scale, ay = pts[i - 1][1] * scale, bx = pts[i][0] * scale, by = pts[i][1] * scale;
    const x0 = Math.max(0, Math.floor(Math.min(ax, bx) - half - 1)), x1 = Math.min(size - 1, Math.ceil(Math.max(ax, bx) + half + 1));
    const y0 = Math.max(0, Math.floor(Math.min(ay, by) - half - 1)), y1 = Math.min(size - 1, Math.ceil(Math.max(ay, by) + half + 1));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        // a hairline thinner than a pixel covers it partly: its share is its width
        const c = Math.max(0, Math.min(1, half + 0.5 - toSegment(x + 0.5, y + 0.5, ax, ay, bx, by))) * Math.min(1, half * 2);
        const k = y * size + x;
        if (c > cover[k]) { if (!cover[k]) touched.push(k); cover[k] = c; }
      }
    }
  }
  for (const k of touched) {
    const a = cover[k] * alpha, o = k * 3;
    img[o] += (r - img[o]) * a; img[o + 1] += (g - img[o + 1]) * a; img[o + 2] += (b - img[o + 2]) * a;
  }
}

const CRC = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
const crc32 = (buf) => { let c = -1; for (const byte of buf) c = CRC[(c ^ byte) & 0xff] ^ (c >>> 8); return (c ^ -1) >>> 0; };
function chunk(type, data) {
  const len = Buffer.alloc(4), crc = Buffer.alloc(4), body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  len.writeUInt32BE(data.length);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

export function rosettePng(fingerprint, { size = 192, landed = false } = {}) {
  const { ink, thread, inkWidth, threadWidth } = rosetteStrokes(fingerprint, { size: DRAWN_AT, landed });
  const scale = size / DRAWN_AT;
  const img = new Float32Array(size * size * 3);
  for (let k = 0; k < size * size; k++) img.set(PAPER, k * 3);
  // the hairlines are drawn a little heavier than the SVG's, so a picture the size of a thumbnail still reads
  for (const pts of ink) stroke(img, size, pts, scale, inkWidth * 1.4, INK, 0.85);
  if (thread) stroke(img, size, thread, scale, threadWidth * 1.6, BLUE, 1);
  const raw = Buffer.alloc(size * (size * 3 + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 3 + 1)] = 0;   // no filter
    for (let x = 0; x < size * 3; x++) raw[y * (size * 3 + 1) + 1 + x] = Math.round(img[y * size * 3 + x]);
  }
  const head = Buffer.alloc(13);
  head.writeUInt32BE(size, 0); head.writeUInt32BE(size, 4);
  head[8] = 8; head[9] = 2;   // 8-bit RGB
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", head), chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}
