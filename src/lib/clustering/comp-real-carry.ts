import { champById, itemById, resolveCanonicalItemId } from '../../data/gameData';
import type { BoardUnit, MetaComp } from '../../types/tft';
import { slotsTaken } from '../three-slot-items';
import { namedUnitIds } from './comp-named-carry';

/**
 * Who really carries a comp, from ranked games: the unit players BUILD AS A DAMAGE DEALER.
 *
 * 08/12/2026 Định: "cần phải biết cách đúng chủ lực chứ". "Most items held" picked tanks (Zac with
 * three armour pieces headlined "Dũng Sĩ Graves", where Vayne holds Guinsoo/Kraken/Last Whisper in 463
 * games and Graves two items in 108). A carry is now ranked on:
 *  1. games where the unit carried a full build with ≥2 damage items (bisDeltas: real 3-item builds);
 *  2. damage items it holds in the shown lineup;
 *  3. role (marksman / caster before fighter before tank), then cost.
 * Damage item = not a tank item: tank items are the known list plus any craftable built only from
 * Chain Vest / Negatron Cloak / Giant's Belt. Emblems count for neither.
 */

export const PURE_TANK_ITEM_IDS = new Set([
  'TFT_Item_WarmogsArmor',
  'TFT_Item_GargoyleStoneplate',
  'TFT_Item_BrambleVest',
  'TFT_Item_DragonsClaw',
  'TFT_Item_Redemption',
  'TFT_Item_RedBuff',
  'TFT_Item_FrozenHeart',
  'TFT_Item_SpectralGauntlet',
  'TFT_Item_NightHarvester',
  'TFT_Item_Crownguard',
]);

const DEFENSIVE_COMPONENTS = new Set(['TFT_Item_ChainVest', 'TFT_Item_NegatronCloak', 'TFT_Item_GiantsBelt']);

/** Build needs this many damage items to count as a carry build */
const CARRY_BUILD_MIN_DAMAGE = 2;

export function isTankItem(rawId: string): boolean {
  const id = resolveCanonicalItemId(rawId);
  if (PURE_TANK_ITEM_IDS.has(id)) return true;
  const comp = itemById.get(id)?.composition ?? [];
  return comp.length === 2 && comp.every((c) => DEFENSIVE_COMPONENTS.has(c));
}

export function isDamageItem(rawId: string): boolean {
  const id = resolveCanonicalItemId(rawId);
  if (/Emblem/i.test(id)) return false;
  return !isTankItem(id);
}

const damageCount = (items: readonly string[]) => items.filter(isDamageItem).length;

function roleRank(champId: string): number {
  const role = champById.get(champId)?.role;
  if (role === 'ADCarry' || role === 'APCaster') return 2;
  if (role === 'ADFighter' || role === 'APFighter') return 1;
  return 0;
}

/** Games in which this unit was built as a carry (full builds with ≥2 damage items) */
export function carryBuildGames(comp: Pick<MetaComp, 'bisDeltas'>, champId: string): number {
  const builds = comp.bisDeltas?.[champId] ?? [];
  return builds.reduce((n, b) => n + (damageCount(b.items) >= CARRY_BUILD_MIN_DAMAGE ? b.games : 0), 0);
}

/** Lineup units ordered most-carry first; units with no carry evidence at all are left out */
export function rankCarries(comp: Pick<MetaComp, 'units' | 'bisDeltas'>): BoardUnit[] {
  const scored = (comp.units ?? []).map((u) => ({
    u,
    games: carryBuildGames(comp, u.champId),
    dmg: damageCount(u.items),
    role: roleRank(u.champId),
    cost: champById.get(u.champId)?.cost ?? 0,
  }));
  return scored
    .filter((s) => s.games > 0 || s.dmg >= CARRY_BUILD_MIN_DAMAGE)
    .sort((a, b) => b.games - a.games || b.dmg - a.dmg || b.role - a.role || b.cost - a.cost)
    .map((s) => s.u);
}

/** The comp's real carry, or undefined when no unit is built as one */
export function realCarryId(comp: Pick<MetaComp, 'units' | 'bisDeltas'>): string | undefined {
  return rankCarries(comp)[0]?.champId;
}

/** A carry named in the comp keeps the name unless the real one has this many carry builds… */
const RENAME_MIN_GAMES = 20;
/** …and at least this many times the named one's (small samples swing; flagship names stay) */
const RENAME_MIN_RATIO = 2;

/**
 * The champion the comp should be named after and shown with.
 *  - the named champion with the most carry builds keeps it, unless
 *  - another unit has ≥20 carry builds and ≥2× as many (Vayne 463 vs Graves 108), or
 *  - no named champion is ever built as a carry (Zac with three armour pieces) and someone else has
 *    ≥20 carry builds.
 * Undefined = not enough evidence: the name decides.
 */
export function headlineCarryId(comp: Pick<MetaComp, 'name' | 'nameEn' | 'units' | 'bisDeltas'>): string | undefined {
  // Only a unit that carries on the SHOWN lineup (3★ or ≥ 2 items) may lead the name, so the name matches the
  // board players read. "Heartsteel Ahri" GLOBAL 17/12/2026: Ahri had the most carry builds over all games (276)
  // but sat on 54% of the boards and held nothing on the shown one, where Alune, Yone and Aphelios hold the items.
  // No built-up unit with carry evidence → every ranked unit, as before.
  const shown = new Set(
    (comp.units ?? []).filter((u) => u.stars === 3 || (u.items?.length ?? 0) >= 2).map((u) => u.champId)
  );
  const all = rankCarries(comp);
  const ranked = all.some((u) => shown.has(u.champId)) ? all.filter((u) => shown.has(u.champId)) : all;
  const top = ranked[0]?.champId;
  if (!top) return undefined;
  const evidence = new Set(ranked.map((u) => u.champId));
  const named = namedUnitIds(comp).filter((id) => evidence.has(id));
  const topGames = carryBuildGames(comp, top);
  // A named champion nobody builds as a carry still keeps the name on a tiny sample
  if (named.length === 0) return topGames >= RENAME_MIN_GAMES ? top : undefined;
  const bestNamed = [...named].sort((a, b) => carryBuildGames(comp, b) - carryBuildGames(comp, a))[0];
  if (bestNamed === top) return top;
  // A named cheap unit shown at 3 stars is the rerolled carry: it keeps the name even when a 4-cost holds more
  // damage builds (its own items are often mana / utility, not counted). "Encore Heartsteel Ezreal" (Ezreal 3★ on
  // 82% of the boards) was renamed "Encore Ahri" on 51 Ahri builds vs 9 (owner 15/12/2026: "đội hình ez reroll")
  const namedUnit = (comp.units ?? []).find((u) => u.champId === bestNamed);
  if (namedUnit && namedUnit.stars === 3 && (champById.get(bestNamed)?.cost ?? 9) <= 3) return bestNamed;
  return topGames >= RENAME_MIN_GAMES && topGames >= RENAME_MIN_RATIO * carryBuildGames(comp, bestNamed)
    ? top
    : bestNamed;
}

/** Carries named in the "Chủ lực" line */
const CARRIES_SHOWN = 3;

/**
 * Carry ids in "Chủ lực" order: the headline carry, then the most carry builds. Only units holding a build on the row
 * readers see: 11 of 26 VN2 rows (30/12/2026) named a unit shown without items (Cổ Điển Jhin: "Jhin, Vladimir, Mel" with
 * an empty Mel). A row with no holder at all keeps every ranked unit.
 */
export function shownCarryIds(comp: Pick<MetaComp, 'units' | 'bisDeltas'>, lead?: string): string[] {
  const ranked = rankCarries(comp);
  const holding = ranked.filter((u) => slotsTaken(u.items) >= 2);
  const ids = (holding.length > 0 ? holding : ranked).map((u) => u.champId);
  const leads = lead !== undefined && (holding.length === 0 || ids.includes(lead));
  return (leads ? [lead, ...ids.filter((id) => id !== lead)] : ids).slice(0, CARRIES_SHOWN);
}

/** "Chủ lực: A, B, C" / "Carries: …" from the real carries (tanks holding armour are not carries) */
export function realCarriesLine(comp: Pick<MetaComp, 'units' | 'bisDeltas'>, lead?: string): { vi: string; en: string } | null {
  const top = shownCarryIds(comp, lead).map((id) => champById.get(id)).filter((c) => c !== undefined);
  if (top.length === 0) return null;
  return {
    vi: `Chủ lực: ${top.map((c) => c.name).join(', ')}`,
    en: `Carries: ${top.map((c) => c.nameEn || c.name).join(', ')}`,
  };
}
