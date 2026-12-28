import { champById, tftData } from '../../data/gameData';
import { META_COMPS } from '../../data/metaComps';
import { namedCarryId } from '../../lib/clustering/comp-named-carry';
import { heroCompBaseId, HERO_COMP_ID_PREFIX, isHeroCompId, traitKeyOf } from '../../lib/hero-comp-id';
import type { Champion, MetaComp, Trait } from '../../types/tft';

export interface CompFace {
  id: string;
  name: string;
  champId: string;
  /** The site has a guide page for it */
  hasPage: boolean;
}

const champKey = (apiName: string) => apiName.replace(/^(DA_\d+_|DA_)/i, '').replace(/\d+(_[A-Z]+)?$/i, '').toLowerCase();

/**
 * Name and picture of a stored comp id. Seeded comps have both; a comp found in ranked games is named after what its
 * id is made of: "live-kda-evelynn" → "K/DA Evelynn", "live-hero-annie--ionicspark" → "Annie". Null = unknown.
 */
export function compFace(id: string, locName: (x: Champion | Trait | MetaComp | undefined) => string): CompFace | null {
  const comp = META_COMPS.find((c) => c.id === id);
  if (comp) {
    const face = namedCarryId(comp) ?? [...comp.units].sort((a, b) => (b.items?.length ?? 0) - (a.items?.length ?? 0))[0]?.champId;
    return face && champById.get(face) ? { id, name: locName(comp), champId: face, hasPage: true } : null;
  }
  const hero = isHeroCompId(id);
  const key = hero ? heroCompBaseId(id).slice(HERO_COMP_ID_PREFIX.length) : id.slice(id.lastIndexOf('-') + 1);
  const champ = tftData.champions.find((c) => champKey(c.apiName) === key);
  if (!champ) return null;
  const traitKey = hero ? '' : id.replace(/^live-/, '').slice(0, -key.length - 1);
  const trait = traitKey ? tftData.traits.find((t) => traitKeyOf(t.apiName) === traitKey) : undefined;
  return { id, name: [trait && locName(trait), locName(champ)].filter(Boolean).join(' '), champId: champ.apiName, hasPage: false };
}
