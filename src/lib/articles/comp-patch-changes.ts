/**
 * The current patch's changes that touch one comp: its units, the traits its board activates, the items its units
 * hold and its Hero Augment. Pure; the rows come from GET /api/tft/patch-changes (patch-entity-changes.ts).
 */
import { calculateSynergies, champById, itemById } from '../../data/gameData';
import type { ActiveTrait, BoardUnit } from '../../types/tft';
import { compHeroAugment } from '../hero-augment';
import { orderTraits } from '../trait-order';
import type { PatchChangeRow } from './patch-entity-changes';

export interface CompPatchGroup {
  kind: PatchChangeRow['kind'];
  id: string;
  rows: PatchChangeRow[];
  /** Trait groups: the trait as this board has it (its crest shows the tier) */
  trait?: ActiveTrait;
}

export function compPatchChanges(units: readonly BoardUnit[], rows: readonly PatchChangeRow[]): CompPatchGroup[] {
  if (!rows.length) return [];
  const byEntity = new Map<string, PatchChangeRow[]>();
  for (const r of rows) byEntity.set(`${r.kind}|${r.id}`, [...(byEntity.get(`${r.kind}|${r.id}`) ?? []), r]);

  const out: CompPatchGroup[] = [];
  const seen = new Set<string>();
  const add = (kind: CompPatchGroup['kind'], id: string, keep: (r: PatchChangeRow) => boolean = () => true, trait?: ActiveTrait) => {
    const key = `${kind}|${id}`;
    if (seen.has(key)) return;
    seen.add(key);
    const kept = (byEntity.get(key) ?? []).filter(keep);
    if (kept.length) out.push({ kind, id, rows: kept, ...(trait ? { trait } : {}) });
  };

  const board = units.filter((u) => !champById.get(u.champId)?.isSummon);
  // Who holds the items first: that is who the comp is played through
  const byWeight = [...board].sort((a, b) => b.items.length - a.items.length || b.stars - a.stars);
  for (const u of byWeight) add('unit', u.champId, (r) => !r.star || u.stars >= r.star);
  const hero = compHeroAugment(board);
  if (hero) add('augment', hero.augment.apiName);
  for (const s of orderTraits(calculateSynergies([...board]))) if (s.style > 0) add('trait', s.trait.apiName, (r) => !r.min || s.count >= r.min, s);
  for (const u of byWeight) {
    for (const item of u.items) add('item', itemById.get(item)?.apiName ?? item, (r) => !r.radiant);
  }
  return out;
}

/** "325/375/525 AP" → "300/350/475 AP" reads better as "325/375/525 → 300/350/475 AP": the shared unit once */
export function withoutSharedUnit(from: string, to: string): string {
  const unit = /\d(\s[^\d→]+)$/.exec(to)?.[1];
  return unit && from.endsWith(unit) ? from.slice(0, -unit.length) : from;
}
