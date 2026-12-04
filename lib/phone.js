/**
 * A US phone number, as the caller, the Meet and the booking read it. Its own file so a page that only
 * books a Meet (/start, /book, through lib/meet.js) does not load the whole caller (lib/caller.js) to read one.
 *
 *   digits(s)      the ten digits, a leading 1 dropped, or null
 *   shownPhone(s)  (214) 555-0100, or what was given when it is not ten digits
 *   telHref(s)     tel:+12145550100, or null
 */
export const digits = (s) => {
  let d = String(s ?? "").replace(/\D/g, "");
  if (d.length === 11 && d[0] === "1") d = d.slice(1);
  return d.length === 10 ? d : null;
};
export const shownPhone = (s) => { const d = digits(s); return d ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : String(s ?? ""); };
export const telHref = (s) => { const d = digits(s); return d ? `tel:+1${d}` : null; };
