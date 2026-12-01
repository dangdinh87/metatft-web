/**
 * Make seeded Set 19 comp guides agree with the Set 19 rules they are shown next to.
 *
 * The PBE comp source ignores two things players run into on day one:
 *   - 32 champions are unlock-only (a quest puts them in your shop), so they cannot be part of an
 *     opener or be the "play this when you hit X" signal;
 *   - a board of N slots needs player level N (Baron Nashor takes 2 slots), and a Fast 9 plan needs a
 *     level 9 step, but many leveling guides stop at Lv 7 or 8.
 * Nothing here invents numbers: units come from each comp's own board, levels from its slot count.
 */

/** Board slots a comp uses (two-slot units such as Baron Nashor count twice). */
export function boardSlots(comp, champByKey) {
  return comp.units.reduce((n, u) => n + (champByKey.get(u.champId)?.slots ?? 1), 0);
}

const isLocked = (champByKey, id) => Boolean(champByKey.get(id)?.unlockCondition);

/** Level the plan has to reach: enough slots for the final board, and 9 for a Fast 9 plan. */
function targetLevel(comp, champByKey) {
  const fromPlan = comp.playstyle === 'Fast 9' ? 9 : comp.playstyle === 'Fast 8' ? 8 : 0;
  return Math.min(10, Math.max(boardSlots(comp, champByKey), fromPlan));
}

/** "Lên cấp: Cấp 4 @ 2-1, …, Cấp 7 @ 3-5" + ", rồi Cấp 8, Cấp 9" when the guide stops short. */
function extendLevelLine(line, target, lang) {
  const re = lang === 'en' ? /Lv (\d+)/g : /Cấp (\d+)/g;
  const levels = [...line.matchAll(re)].map((m) => Number(m[1]));
  if (!levels.length) return line;
  const top = Math.max(...levels);
  if (top >= target) return line;
  const missing = [];
  for (let l = top + 1; l <= target; l++) missing.push(lang === 'en' ? `Lv ${l}` : `Cấp ${l}`);
  return `${line}${lang === 'en' ? ', then ' : ', rồi '}${missing.join(', ')}`;
}

const LEVEL_LINE = { vi: /^Lên cấp:/, en: /^Leveling:/ };

/** "Jinx 2★" → is Jinx unlock-only? Matches the Vietnamese or English champion name. */
function signalIsLocked(signal, champByKey) {
  const name = signal.replace(/\s*\d★$/, '').trim();
  for (const c of champByKey.values()) {
    if ((c.name === name || c.nameEn === name) && c.unlockCondition) return true;
  }
  return false;
}

/** Fallback signal: the board's most-itemized unit you can buy from the start. */
function fallbackSignal(comp, champByKey, lang) {
  const u = [...comp.units]
    .filter((x) => !isLocked(champByKey, x.champId) && champByKey.has(x.champId))
    .sort((a, b) => b.items.length - a.items.length || b.stars - a.stars)[0];
  if (!u) return null;
  const c = champByKey.get(u.champId);
  return `${lang === 'en' ? c.nameEn : c.name} ${Math.max(2, u.stars)}★`;
}

function fixSignals(list, comp, champByKey, lang) {
  const kept = (list || []).filter((s) => !signalIsLocked(s, champByKey));
  if (kept.length) return kept;
  const fb = fallbackSignal(comp, champByKey, lang);
  return fb ? [fb] : [];
}

/**
 * Same core as the Annie/Briar Ionic Spark comps labelled Standard: a 10-slot Jinx + Gwen board
 * is not a Slow Roll 5 reroll.
 */
const PLAYSTYLE_FIXES = { 's19-ionicspark19-annie19-briar19': 'Standard' };

/**
 * Returns a fixed copy of one seeded comp (Vietnamese fields) and, when given, its English coaching entry.
 * @param {object} comp seeded comp (meta-comps-set19.json entry)
 * @param {Map<string, object>} champByKey Set 19 champions by apiName
 * @param {object} [coachingEn] matching entry of meta-comps-set19-coaching-en.json
 */
export function sanitizeSet19Comp(comp, champByKey, coachingEn) {
  const out = { ...comp };
  const fixedStyle = PLAYSTYLE_FIXES[comp.id];
  if (fixedStyle && out.playstyle !== fixedStyle) {
    const old = out.playstyle;
    out.playstyle = fixedStyle;
    out.tags = (out.tags || []).map((t) => (t === old ? fixedStyle : t));
  }
  out.earlyUnits = (comp.earlyUnits || []).filter((id) => !isLocked(champByKey, id));
  out.whenToPlay = fixSignals(comp.whenToPlay, out, champByKey, 'vi');
  const target = targetLevel(out, champByKey);
  out.guide = (comp.guide || []).map((l) => (LEVEL_LINE.vi.test(l) ? extendLevelLine(l, target, 'vi') : l));

  let en = coachingEn;
  if (coachingEn) {
    en = { ...coachingEn };
    if (fixedStyle) en.tags = (en.tags || []).map((t) => (t === comp.playstyle ? fixedStyle : t));
    en.whenToPlay = fixSignals(coachingEn.whenToPlay, out, champByKey, 'en');
    en.guide = (coachingEn.guide || []).map((l) => (LEVEL_LINE.en.test(l) ? extendLevelLine(l, target, 'en') : l));
  }
  return { comp: out, coachingEn: en };
}
