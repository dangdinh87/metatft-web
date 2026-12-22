/**
 * The tier list's comps for one server × rank: the live payload merged with the bundled guides. Emblem Lab reads the
 * same list, so both pages rank the same comps (an owner-picked comp included) with the same boards.
 */
import { HIDDEN_COMP_IDS, META_COMPS, withCuratedDefinition } from '../../data/metaComps';
import type { MetaComp } from '../../types/tft';

export function mergeStaticAndLiveComps(liveComps: MetaComp[]): MetaComp[] {
  if (!liveComps || liveComps.length === 0) return META_COMPS;
  const staticById = new Map(META_COMPS.map((c) => [c.id, c]));

  // A payload cached in the browser can still hold a comp the owner has since hidden
  const merged = liveComps.filter((lc) => !HIDDEN_COMP_IDS.has(lc.id)).map((lc) => {
    const base = staticById.get(lc.id);
    if (!base) return lc;
    return withCuratedDefinition({
      ...base,
      ...lc,
      nameEn: lc.nameEn || base.nameEn,
      subtitleEn: lc.subtitleEn || base.subtitleEn,
      earlyUnits: lc.earlyUnits?.length ? lc.earlyUnits : base.earlyUnits,
      carouselPriority: lc.carouselPriority?.length ? lc.carouselPriority : base.carouselPriority,
      bestAugments: lc.bestAugments?.length ? lc.bestAugments : base.bestAugments,
      whenToPlay: lc.whenToPlay?.length ? lc.whenToPlay : base.whenToPlay,
      guide: lc.guide?.length ? lc.guide : base.guide,
    });
  });
  // Owner-picked comps are always listed, even when the live payload predates them or matched no board
  const seen = new Set(merged.map((c) => c.id));
  for (const sc of META_COMPS) {
    if (sc.curated && !seen.has(sc.id)) merged.unshift({ ...sc, gamesSampled: 0 });
  }
  return merged;
}
