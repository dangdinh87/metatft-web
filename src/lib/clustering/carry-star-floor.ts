/**
 * A comp's carries stand at 2★ on its row (owner 24/12/2026, Cổ Phong Xayah Dr. Mundo, board cost 77: "vàng ở đây
 * ước lượng 2, nếu tướng carry cũng phải lên 2 sao chứ").
 *
 * The row's stars are the most common ones over every board of the comp, level 7–8 boards included, and 1★ wins
 * as soon as more than half of them hold the unit at 1★ (observed-lineup observedUnitStars). A 5-cost carry bought
 * late therefore read 1★ (Lee Sin 51.6% 1★ / 48.4% 2★, Miss Fortune 57.8% / 41.7%) while the 4-cost frontline read
 * 2★: the row and its gold priced a board whose carries are not finished. The boards with the carry at 2★ are the
 * ones the comp wins with (Lee Sin avg place 2.44 at 2★ vs 4.25 at 1★). VN2 24/12/2026: 17 carries on 44 comps.
 *
 * Carries = the comp's "Chủ lực" line (comp-real-carry realCarriesLine: the headline carry, then the most carry
 * builds), and only while they hold items on the row. A carry the comp rarely upgrades stays 1★ (2★+ on fewer than
 * CARRY_TWO_STAR_MIN_RATE % of its boards: Heartsteel Sett's Aphelios 13.8%): that board is not one players make.
 * Pure: no I/O.
 */
import type { MetaComp } from '../../types/tft';
import { headlineCarryId, rankCarries } from './comp-real-carry';

/** A 1★ carry is shown 2★ when at least this share (%) of the comp's boards field it at 2★ or 3★ */
export const CARRY_TWO_STAR_MIN_RATE = 25;
/** Carries in the "Chủ lực" line */
const CARRIES_SHOWN = 3;

/** Share (%) of the comp's boards fielding the unit at 2★ or more; undefined without star data */
function twoStarPlusRate(comp: MetaComp, champId: string): number | undefined {
  const rates = comp.starRates?.[champId];
  if (!rates?.length) return undefined;
  return rates.reduce((n, r) => n + (r.stars >= 2 ? r.rate : 0), 0);
}

/** The comp's carry ids, in "Chủ lực" order */
export function shownCarryIds(comp: MetaComp): string[] {
  const lead = headlineCarryId(comp);
  const ranked = rankCarries(comp).map((u) => u.champId);
  return (lead ? [lead, ...ranked.filter((id) => id !== lead)] : ranked).slice(0, CARRIES_SHOWN);
}

/** The comp with its 1★ carries at 2★ (see above); the same object when nothing changes */
export function carriesAtTwoStars(comp: MetaComp): MetaComp {
  // Hand-made comps (owner's curated / bài dị) and PBE guides keep their board as written
  if (comp.curated || comp.offbeat || comp.pbeBlended) return comp;
  const carries = new Set(shownCarryIds(comp));
  let changed = false;
  const units = comp.units.map((u) => {
    if (u.stars !== 1 || !carries.has(u.champId) || u.items.length === 0) return u;
    const rate = twoStarPlusRate(comp, u.champId);
    if (rate === undefined || rate < CARRY_TWO_STAR_MIN_RATE) return u;
    changed = true;
    return { ...u, stars: 2 as const };
  });
  return changed ? { ...comp, units } : comp;
}
