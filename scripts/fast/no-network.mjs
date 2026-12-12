// Loaded with --import into every Node test process (package.json "test", CI): a test that reaches past this
// machine fails, naming where it tried to go. The engine has had the same guard since 2026-09-04
// (engine/tests/conftest.py); on 2026-11-28 a test there reached out on a clean machine and only CI saw it.
// Loopback stays open: the still and route tests serve pages to themselves on 127.0.0.1.
import net from "node:net";
import { syncBuiltinESMExports } from "node:module";

const local = (host) => !host || host === "localhost" || host === "::1" || /^127\./.test(host) || host === "[::1]";
const refuse = (where) => { throw new Error(`a test tried to reach ${where}. Inject a fake (deps.fetch, a memory store) instead of the network.`); };

{
  const realFetch = globalThis.fetch;
  globalThis.fetch = function (input, init) {
    const url = new URL(typeof input === "string" || input instanceof URL ? input : input.url);
    if (!local(url.hostname)) refuse(url.href);
    return realFetch.call(this, input, init);
  };
  const realConnect = net.Socket.prototype.connect;
  net.Socket.prototype.connect = function (...args) {
    const o = typeof args[0] === "object" && args[0] !== null ? args[0] : { port: args[0], host: typeof args[1] === "string" ? args[1] : undefined };
    if (!o.path && !local(o.host)) refuse(`${o.host}:${o.port}`);
    return realConnect.apply(this, args);
  };
  syncBuiltinESMExports();
}
