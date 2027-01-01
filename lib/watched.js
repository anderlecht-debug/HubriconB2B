/**
 * A request answered while its work goes on (docs/build/TOGETHER.md): each stage is sent the moment the server finishes
 * it, one line of JSON at a time, and the last line is the answer the same request gives when nobody is watching. Nothing
 * is slowed down or sent ahead: a stage is told only by the code that finished it (lib/passage.js).
 *
 *   wantsToWatch(request)     did the page ask to see it go through? (x-watch: 1)
 *   streamed(work)            -> a Response. work(tell) does the work and returns the Response it would have given
 *     the lines: { stage, ... } for each, then { done: { status, body } }
 *
 * Where the host holds the lines back until the end, the page still gets every one of them, only all at once.
 */
export const WATCH = "x-watch";
export const wantsToWatch = (request) => request.headers.get(WATCH) === "1";

export function streamed(work) {
  const enc = new TextEncoder();
  let gone = false;
  const stream = new ReadableStream({
    async start(out) {
      const line = (x) => { if (!gone) try { out.enqueue(enc.encode(`${JSON.stringify(x)}\n`)); } catch { gone = true; } };
      // a few turns of the event loop after each, so the line has left before the next stage takes the machine
      const tell = async (x) => { line(x); for (let i = 0; i < 4 && !gone; i++) await new Promise((go) => setImmediate(go)); };
      let status = 500, body = { say: "Something went wrong on my side. Try again in a minute." };
      try { const res = await work(tell); status = res.status; body = await res.json(); } catch (err) { console.error("owner: watched:", err); }
      line({ done: { status, body } });
      if (!gone) try { out.close(); } catch { /* the page went away */ }
    },
    // the page was closed: the work goes on to its end, and nothing more is sent
    cancel() { gone = true; },
  });
  return new Response(stream, { status: 200, headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store, no-transform", "x-accel-buffering": "no", "x-content-type-options": "nosniff" } });
}
