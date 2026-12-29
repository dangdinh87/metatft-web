// Riot's Data Dragon as the TFT data scripts read it (fix-set19-from-riot.mjs, patch-check).
//
// Since 1 December 2026 the TFT files come from the Unreal client: ids are DA_…, one release holds the live set only,
// lines end in \r\n, text carries <tags> and <img id="…"/>, and some languages (id_ID) are gone. Releases are still
// numbered after League of Legends (16.24.1 is TFT 19.2, the next year starts at 17.1), so the number never says
// which TFT patch a release is: go by its publish date.
export const DDRAGON = 'https://ddragon.leagueoflegends.com';

const parts = (version) => version.split('.').map(Number);

/** Real releases ("16.24.1", not "lolpatch_7.20"), newest first */
export function ddragonReleases(versions) {
  return versions
    .filter((v) => /^\d+\.\d+\.\d+$/.test(v))
    .sort((a, b) => {
      const [x, y] = [parts(a), parts(b)];
      return y[0] - x[0] || y[1] - x[1] || y[2] - x[2];
    });
}

export async function fetchDdragonReleases() {
  const url = `${DDRAGON}/api/versions.json`;
  const res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`${url} → HTTP ${res.status}`);
  return ddragonReleases(await res.json());
}

/** Riot's text → the site's: \r\n paragraphs, tags and the tournament credit line dropped (as the build does). */
export function riotText(raw) {
  return String(raw || '')
    .replace(/\r\n/g, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/\n\n[^\n]*\b(19|20)\d{2}\s*$/, '') // "…\n\nSpace Gods Tactician's Crown, 2026"
    .replace(/[ \t]+\n/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

/**
 * What two versions of one text must share to say the same thing: letter case, spacing, a live counter
 * ("max: 0/3" is our "max 3") and the tournament credit line do not count.
 */
export function comparableText(raw) {
  return riotText(raw)
    .replace(/\n[^\n]*,\s*(19|20)\d{2}\s*$/, '')
    .replace(/:?\s*\b0\/(\d+)/g, ' $1')
    .replace(/’/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}
