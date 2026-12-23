// The page an owner waits on for their call (lib/join.js): their call's time on their own clock, and a look every few
// seconds for the room. When the call stands differently from what the page says, the same address is opened again: it
// goes on to the room when there is one, and says the new thing when there isn't.
import { whenOf } from "/lib/join.js";

const { join: state, id } = document.body.dataset, when = document.querySelector("[data-at]"), said = document.querySelector("[data-said]");
try {
  const { at, tz } = when?.dataset ?? {}, here = Intl.DateTimeFormat().resolvedOptions().timeZone;
  if (at && here && here !== tz) { const w = whenOf(at, here), [line, zone] = when.querySelectorAll("span"); line.textContent = w.said; zone.textContent = w.zone; }
} catch { /* the time stands as it was sent, with its zone beside it */ }

if (id) {
  // near its time every few seconds; days ahead, once a minute and only while the page is being looked at
  const every = state === "early" ? 60e3 : 8e3;
  let asking = false;
  const look = async () => {
    if (asking) return;
    asking = true;
    try {
      const r = await fetch(`/api/book?join=${id}&check=1`, { cache: "no-store" }), is = (await r.json()).state;
      if (is && is !== state && is !== "failed") location.replace(`/join/${id}`);
    } catch { /* the next look asks again */ }
    asking = false;
  };
  setInterval(() => { if (state !== "early" || document.visibilityState === "visible") look(); }, every);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") look(); });
  said.textContent = "You can leave this page open. It checks by itself, and takes you in when the room opens.";
}
