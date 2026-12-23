/**
 * The closed frame's address answers only when asked for bare (docs/build/BUILDER.md, section 4). A piece can point its own frame at our address
 * with words after a "?", which no browser policy holds back. Such a request is refused here before a file is read, and nothing here keeps or
 * writes down what it said. Vercel runs this ahead of /built-frame and of no other address; the trial server (scripts/trial/serve.mjs) runs the same.
 */
export const config = { matcher: ["/built-frame", "/built-frame.html"] };

export default function middleware(request) {
  if (request.url.includes("?")) return new Response("Not here.", { status: 404, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex" } });
}
