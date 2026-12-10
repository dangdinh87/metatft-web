/**
 * Content-Security-Policy-Report-Only for page HTML (audit P3-5).
 *
 * The enforced CSP (SECURITY_HEADERS in worker/index.ts) has no script-src. This is the script allow-list
 * the site would enforce, sent report-only first so a violation shows in the browser console (and in any
 * report collector added later) without breaking anything:
 *
 * - 'self': the app bundle and its lazy chunks (/assets/*);
 * - one sha256 per inline script of the page template (index.html: Google Analytics bootstrap, season
 *   art picker, splash progress), hashed from the deployed template itself, so an edit there can't drift
 *   from the policy;
 * - https://*.googletagmanager.com: gtag.js, which the GA bootstrap loads after the page's load event.
 *
 * Hashes come from the template (the shell from the asset store), never from the rendered page: the SSR
 * body carries data from D1, and hashing it would allow-list whatever script ended up in it. JSON-LD blocks
 * are data, not scripts, and CSP does not apply to them.
 */

const GTAG_ORIGIN = 'https://*.googletagmanager.com';
const INLINE_SCRIPT_RE = /<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi;
/** `type` values a browser runs as script; anything else (application/ld+json) is a data block */
const SCRIPT_TYPE_RE = /^(?:module|(?:text|application)\/(?:java|ecma)script)$/i;

async function sha256Base64(text: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
  let bin = '';
  for (const b of digest) bin += String.fromCharCode(b);
  return btoa(bin);
}

/** CSP source expressions ('sha256-…') for every inline classic/module script in `html`. */
export async function inlineScriptHashes(html: string): Promise<string[]> {
  const out: string[] = [];
  for (const m of html.matchAll(INLINE_SCRIPT_RE)) {
    const attrs = m[1] ?? '';
    if (/\ssrc\s*=/i.test(attrs)) continue;
    const type = /\stype\s*=\s*["']?([^"'\s>]+)/i.exec(attrs)?.[1];
    if (type && !SCRIPT_TYPE_RE.test(type)) continue;
    const hash = `'sha256-${await sha256Base64(m[2] ?? '')}'`;
    if (!out.includes(hash)) out.push(hash);
  }
  return out;
}

/** The report-only policy for pages built from `shellHtml` (the index.html template). */
export async function cspReportOnlyPolicy(shellHtml: string): Promise<string> {
  const hashes = await inlineScriptHashes(shellHtml);
  return [`script-src 'self' ${[...hashes, GTAG_ORIGIN].join(' ')}`, "object-src 'none'", "base-uri 'self'"].join('; ');
}

// One policy per template (the shell's ETag changes with every build), so hashing runs once per isolate
const policyByTemplate = new Map<string, string>();

export async function cspReportOnlyFor(templateTag: string, shellHtml: string): Promise<string> {
  if (!templateTag) return cspReportOnlyPolicy(shellHtml);
  const hit = policyByTemplate.get(templateTag);
  if (hit) return hit;
  const policy = await cspReportOnlyPolicy(shellHtml);
  if (policyByTemplate.size > 8) policyByTemplate.clear();
  policyByTemplate.set(templateTag, policy);
  return policy;
}
