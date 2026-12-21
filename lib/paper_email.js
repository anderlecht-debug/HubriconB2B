/**
 * An email saved as a file (.eml), opened: its words and what is attached (docs/build/PAPER.md). Only what the owner
 * sends is read; Hubricon reads no mailbox. Pure: no clock, no storage, no network.
 *   openEmail(bytes) -> { subject, from, date, text, attachments: [{ name, media, data (base64) }] }
 */
const latin = (bytes) => { let s = ""; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192)); return s; };
const bytesOf = (s) => Uint8Array.from(s, (c) => c.charCodeAt(0) & 255);
const decode = (bytes, charset) => { try { return new TextDecoder(charset || "utf-8").decode(bytes); } catch { return new TextDecoder("utf-8").decode(bytes); } };
const unquote = (s) => bytesOf(s.replace(/=\r?\n/g, "").replace(/=([0-9A-Fa-f]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))));
const unbase = (s) => { try { return bytesOf(atob(s.replace(/[^A-Za-z0-9+/]/g, ""))); } catch { return new Uint8Array(); } };

/** "=?utf-8?B?...?=" and "=?iso-8859-1?Q?...?=" in a header, as words. */
const words = (s) => String(s ?? "").replace(/\?=\s+=\?/g, "?==?").replace(/=\?([^?]+)\?([bq])\?([^?]*)\?=/gi, (_, cs, how, v) => decode(how.toLowerCase() === "b" ? unbase(v) : unquote(v.replace(/_/g, " ")), cs.split("*")[0]));

function split(raw) {
  const at = raw.search(/\r?\n\r?\n/);
  const head = at < 0 ? raw : raw.slice(0, at), body = at < 0 ? "" : raw.slice(at).replace(/^\r?\n\r?\n/, "");
  const headers = new Map();
  for (const l of head.replace(/\r?\n[ \t]+/g, " ").split(/\r?\n/)) { const m = l.match(/^([^:\s]+):\s*(.*)$/); if (m && !headers.has(m[1].toLowerCase())) headers.set(m[1].toLowerCase(), m[2]); }
  return { headers, body };
}
const param = (v, name) => {
  const m = String(v ?? "").match(new RegExp(`;\\s*${name}\\*?=(?:"([^"]*)"|([^;\\s]+))`, "i")), got = m?.[1] ?? m?.[2] ?? null;
  // RFC 2231: filename*=UTF-8''Bill%204471.pdf
  const ext = got?.match(/^[\w-]+'[\w-]*'(.*)$/);
  if (!ext) return got;
  try { return decodeURIComponent(ext[1]); } catch { return ext[1]; }
};
const plain = (html) => html.replace(/<(style|script)[\s\S]*?<\/\1>/gi, "").replace(/<\/(p|div|tr|h\d|li)>|<br\s*\/?>/gi, "\n").replace(/<\/t[dh]>/gi, "\t").replace(/<[^>]+>/g, "")
  .replace(/&nbsp;/gi, " ").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">").replace(/&quot;/gi, '"').replace(/&#(\d+);/g, (_, n) => (n < 1114112 ? String.fromCodePoint(n) : "")).replace(/&amp;/gi, "&").replace(/[ \t]*\n\s*\n+/g, "\n\n").trim();

function walk(raw, out, depth) {
  const { headers, body } = split(raw);
  const type = headers.get("content-type") ?? "text/plain", media = type.split(";")[0].trim().toLowerCase();
  const boundary = param(type, "boundary");
  if (media.startsWith("multipart/") && boundary && depth < 8) {
    const parts = `\n${body}`.split(new RegExp(`\\r?\\n--${boundary.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`)).slice(1);
    for (const p of parts) { if (p.startsWith("--")) break; walk(p.replace(/^[ \t]*\r?\n/, ""), out, depth + 1); }
    return headers;
  }
  const how = (headers.get("content-transfer-encoding") ?? "").trim().toLowerCase();
  const bytes = how === "base64" ? unbase(body) : how === "quoted-printable" ? unquote(body) : bytesOf(body);
  const place = headers.get("content-disposition") ?? "", name = words(param(place, "filename") ?? param(type, "name") ?? "");
  if (media === "message/rfc822" && depth < 8) { walk(latin(bytes), out, depth + 1); return headers; }
  if (/^attachment/i.test(place) || name || !media.startsWith("text/")) {
    // a logo in a signature is an image too: one shown inside the words and under 100 KB is not a paper
    if (media.startsWith("image/") && (/^inline/i.test(place) || headers.has("content-id")) && bytes.length < 100_000) return headers;
    if (bytes.length) out.attachments.push({ name: name || media, media, data: btoa(latin(bytes)) });
  } else if (media === "text/html") out.html.push(plain(decode(bytes, param(type, "charset"))));
  else out.text.push(decode(bytes, param(type, "charset")));
  return headers;
}

/** Without the mark some programs put before the first byte of a text file. */
export const unmarked = (bytes) => (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf ? bytes.subarray(3) : bytes);
export function openEmail(bytes) {
  const out = { text: [], html: [], attachments: [] };
  const h = walk(latin(unmarked(bytes)), out, 0), plainly = out.text.join("\n").trim(), drawn = out.html.join("\n").trim();
  // "This message needs a program that shows HTML" is a plain part too, and not the message
  const text = !plainly || (plainly.length < 200 && drawn.length > 2 * plainly.length) ? drawn : plainly;
  return { subject: words(h.get("subject")), from: words(h.get("from")), date: h.get("date") ?? null, text, attachments: out.attachments };
}
