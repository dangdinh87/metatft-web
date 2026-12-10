/**
 * One client, as rate limits and per-visitor hashes count it (audit P2-16, P3-1).
 *
 * IPv4: the address itself. IPv6: its /64 prefix. A subscriber or device is usually handed a whole /64
 * (SLAAC; privacy addresses rotate inside it), so keying by the full address let one person count as
 * thousands: `curl -6` with a fresh address per request walked past every per-IP limit and liked the
 * same /bai-di comp again. IPv4-mapped IPv6 (::ffff:1.2.3.4) is the IPv4 address.
 *
 * Shared by the Worker (worker/index.ts) and the dev API through src/lib/offbeat/offbeat-likes.ts.
 */
export function clientIpKey(ip: string | null | undefined): string {
  const raw = String(ip ?? '').trim();
  if (!raw) return 'unknown';
  if (!raw.includes(':')) return raw;
  // "[2001:db8::1]", zone ids ("fe80::1%en0")
  const addr = raw.replace(/^\[/, '').replace(/\].*$/, '').replace(/%.*$/, '').toLowerCase();
  const groups = expandIpv6(addr);
  if (!groups) return addr;
  const n = groups.map((g) => parseInt(g, 16));
  if (n.slice(0, 5).every((v) => v === 0) && n[5] === 0xffff) {
    return [n[6] >> 8, n[6] & 255, n[7] >> 8, n[7] & 255].join('.');
  }
  return `${n
    .slice(0, 4)
    .map((v) => v.toString(16))
    .join(':')}::/64`;
}

/** The eight 16-bit groups of an IPv6 address, null when it is not one. */
function expandIpv6(addr: string): string[] | null {
  const halves = addr.split('::');
  if (halves.length > 2) return null;
  const part = (s: string) => (s ? s.split(':') : []);
  let head = part(halves[0]);
  let tail = halves.length === 2 ? part(halves[1]) : [];
  // An embedded IPv4 tail ("::ffff:192.0.2.1") is two groups
  const last = (halves.length === 2 ? tail : head).at(-1);
  if (last && /^(?:\d{1,3}\.){3}\d{1,3}$/.test(last)) {
    const [a, b, c, d] = last.split('.').map(Number);
    if ([a, b, c, d].some((v) => v > 255)) return null;
    const v4 = [((a << 8) | b).toString(16), ((c << 8) | d).toString(16)];
    if (halves.length === 2) tail = [...tail.slice(0, -1), ...v4];
    else head = [...head.slice(0, -1), ...v4];
  }
  const missing = 8 - head.length - tail.length;
  if (halves.length === 1 ? missing !== 0 : missing < 1) return null;
  const groups = [...head, ...Array<string>(halves.length === 2 ? missing : 0).fill('0'), ...tail];
  return groups.length === 8 && groups.every((g) => /^[0-9a-f]{1,4}$/.test(g)) ? groups : null;
}
