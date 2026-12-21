/**
 * Where a live connection may reach (docs/build/LIVE.md). The address comes from a customer, so it is looked up once,
 * refused when any answer is inside a private network (ours, a cloud's own metadata address, this machine), and the
 * connection is made to the very address that was checked, so a name that changes its answer afterwards gains nothing.
 */
import { lookup } from "node:dns/promises";
import net from "node:net";

const inside = new net.BlockList();
for (const [a, n] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 3]]) inside.addSubnet(a, n, "ipv4");
// IPv6: only the public range (2000::/3) is reachable, less the ranges that carry an IPv4 address inside them
const open6 = new net.BlockList();
open6.addSubnet("2000::", 3, "ipv6");
const carries4 = new net.BlockList();
for (const [a, n] of [["2001::", 32], ["2002::", 16], ["2001:db8::", 32]]) carries4.addSubnet(a, n, "ipv6");

export const isPublic = (ip) => (net.isIP(ip) === 4 ? !inside.check(ip, "ipv4") : net.isIP(ip) === 6 && open6.check(ip, "ipv6") && !carries4.check(ip, "ipv6"));

/** A connection that cannot be read, in words the owner can act on. one: it is about one file, and the rest can be read. */
export class LiveError extends Error { constructor(say, { one = false } = {}) { super(say); this.name = "LiveError"; this.one = one; } }

/** The address to connect to: { address, family }. */
export async function publicAddress(host, { find = (h) => lookup(h, { all: true }) } = {}) {
  // never said back unless it is a plain name: a whole connection address pasted here has a password in it
  if (!/^[a-z0-9.-]{1,253}$/i.test(String(host))) throw new LiveError("That isn't a server's name. I need the name alone, such as db.example.com.");
  let all;
  try { all = await find(host); } catch { throw new LiveError(`I can't find ${host}. Check the address.`); }
  if (!all.length) throw new LiveError(`I can't find ${host}. Check the address.`);
  if (all.some((a) => !isPublic(a.address))) throw new LiveError(`${host} is inside a private network, so I can't reach it from here.`);
  return all.find((a) => a.family === 4) ?? all[0];
}
