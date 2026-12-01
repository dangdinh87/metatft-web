/**
 * Recompute ability numbers whose shown values were computed with 1-star Health at every star level.
 *
 * The provisional Set 19 source ships each ability calculation twice: a rendered `displayValue`
 * ("435/510/660") and the `formula` it came from ("10% × Health + 325/400/550 × AP"). For terms that
 * scale with the unit's max Health, the rendered 2★/3★ values used the 1★ Health stat, so e.g. Galio's
 * 3★ shield showed 660 instead of ~906. A unit's Health grows ×1.8 per star (1★ ×1, 2★ ×1.8, 3★ ×3.24).
 *
 * Only formulas made of these terms are recomputed, everything else is left untouched:
 *   - "P% × Health"                 → P% of the unit's Health at that star level
 *   - "A/B/C × AP" or "A/B/C × AD"  → the base value as-is (same convention as the source's display)
 *   - "A/B/C"                       → flat value
 * Values that already match the formula are not rewritten, so the source text stays as close as possible.
 */

const STAR_HEALTH_MULT = [1, 1.8, 3.24];

const perStar = (vals) => (vals.length === 1 ? [vals[0], vals[0], vals[0]] : vals.slice(0, 3));
const fmt = (n) => (n >= 100 ? String(Math.round(n)) : String(Math.round(n * 10) / 10));

/** Recomputed per-star values for one calculation, or null when its formula has an unsupported term. */
function recompute(calc, baseHealth) {
  const terms = (calc.formula || [])
    .map((f) => String(f.text || '').trim().replace(/^\+\s*/, '').trim())
    .filter(Boolean);
  if (!terms.length) return null;
  const total = [0, 0, 0];
  let scalesWithHealth = false;
  for (const term of terms) {
    const m = term.match(/^([\d.]+%?(?:\/[\d.]+%?)*)\s*(?:×\s*%i:(\w+)%)?$/);
    if (!m) return null;
    const isPct = m[1].endsWith('%');
    const vals = perStar(m[1].split('/').map((v) => parseFloat(v)));
    if (vals.length < 3 || vals.some(Number.isNaN)) return null;
    const stat = m[2];
    if (stat === 'scaleHealth' && isPct) {
      if (!baseHealth) return null;
      scalesWithHealth = true;
      vals.forEach((v, i) => (total[i] += (v / 100) * baseHealth * STAR_HEALTH_MULT[i]));
    } else if (!isPct && (!stat || stat === 'scaleAP' || stat === 'scaleAD')) {
      vals.forEach((v, i) => (total[i] += v));
    } else {
      return null;
    }
  }
  // Only Health-scaled formulas (and plain AP/AD bases) are trusted; the latter fixes values like
  // Nunu's passive, where the source rendered post-cast numbers instead of the formula's base.
  return { total, scalesWithHealth };
}

/**
 * Map of wrong display string → corrected string for one unit's ability.
 * @param {object} ability source ability ({ calculations })
 * @param {number} baseHealth the unit's 1★ max Health
 */
export function starScaledFixes(ability, baseHealth) {
  const fixes = new Map();
  for (const calc of Object.values(ability?.calculations || {})) {
    const shown = String(calc.displayValue || '');
    if (!/^[\d.]+(\/[\d.]+)*$/.test(shown)) continue;
    const r = recompute(calc, baseHealth);
    if (!r) continue;
    const shownVals = perStar(shown.split('/').map(Number));
    if (shownVals.every((v, i) => Math.abs(v - r.total[i]) <= 0.6)) continue;
    fixes.set(shown, r.total.map(fmt).join('/'));
  }
  return fixes;
}

/** Apply `starScaledFixes` output to a text, matching whole numbers only ("49" never hits "149"). */
export function applyStarScaledFixes(text, fixes) {
  if (!text || !fixes.size) return text;
  let out = text;
  for (const [from, to] of fixes) {
    const esc = from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    out = out.replace(new RegExp(`(?<![\\d./])${esc}(?![\\d/]|\\.\\d)`, 'g'), to);
  }
  return out;
}
