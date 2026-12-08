/**
 * Picks a comp's headline carry (pure; used by the chat comp card's BIS row).
 */
import { champById } from '../../data/gameData';
import type { BoardUnit, MetaComp } from '../../types/tft';
import { namedCarryId } from '../clustering/comp-named-carry';

/**
 * The comp's main carry for the BIS row. "Most items" alone picked Taric (a 3-item tank) for
 * "spellweaver-6-alune-ahri", so it is a score: items held, a non-tank role, and the champion's
 * name appearing in the comp id (later in the id = the headline carry, "alune-ahri" → Ahri).
 */
export function pickCarry(comp: MetaComp): BoardUnit | undefined {
  // The champion the comp is named after, like every other comp card (comp-named-carry)
  const named = namedCarryId(comp);
  const namedUnit = named ? comp.units.find((u) => u.champId === named && u.items.length > 0) : undefined;
  if (namedUnit) return namedUnit;
  const idParts = comp.id.split('-').filter((p) => p.length >= 3 && !/^\d+$/.test(p));
  let best: { unit: BoardUnit; score: number } | undefined;
  for (const unit of comp.units) {
    if (!unit.items.length) continue;
    const champ = champById.get(unit.champId);
    const key = (unit.champId.split('_').pop() ?? '').replace(/\d+$/, '').toLowerCase();
    const partIdx = idParts.findIndex((p) => key === p || key.startsWith(p) || p.startsWith(key));
    let score = unit.items.length * 2;
    if (champ && champ.role !== 'Tank') score += 3;
    if (partIdx >= 0) score += 2 + partIdx * 0.1;
    score += (champ?.cost ?? 0) * 0.01;
    if (!best || score > best.score) best = { unit, score };
  }
  return best?.unit;
}
