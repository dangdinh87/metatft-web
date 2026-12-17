import { champById, itemById, resolveCanonicalItemId } from '../../data/gameData';
import type { BoardUnit, MetaComp } from '../../types/tft';
import { compCoreRoles } from './ItemBagOptimizer';

/**
 * Suggested early / mid boards of a comp ("Gợi ý": built from the comp's own units, not observed in games —
 * Riot's match data only holds end-of-game boards). Shared by the comp page ("Đầu game / Giữa game") and the
 * tier-list drawer ("Đầu game" tab), so both always show the same board.
 */

/** Level a champion's unlock quest needs ("Req. Lvl 7 - …"), 0 when it has no level gate, -1 when it is not locked. */
function unlockLevelOf(champId: string): number {
  const c = champById.get(champId);
  if (!c?.unlockCondition) return -1;
  const m = /Lvl\s*(\d+)/i.exec(c.unlockConditionEn || '') || /Cấp\s*(\d+)/i.exec(c.unlockCondition);
  return m ? Number(m[1]) : 0;
}
/** Highest cost on an opener: 4-costs on a level-4/5 board were the reason the guessed early rows went (13/12/2026). */
const OPENER_MAX_COST = 3;
/** Stage 2 (Lv 4/5): cheap units that can be in the shop from the start. */
const fitsOpener = (champId: string) => {
  const c = champById.get(champId);
  return !!c && c.cost <= OPENER_MAX_COST && unlockLevelOf(champId) === -1;
};
/** Stage 3 (Lv 6/7): no unlocks gated at Lv 7 or higher, and no 7-cost or two-slot units. */
const fitsMidgame = (champId: string) => {
  const c = champById.get(champId);
  return !!c && unlockLevelOf(champId) < 7 && c.cost <= 5 && c.slots !== 2;
};
/** An emblem changes the holder's traits, so it never goes on a stand-in (13/12/2026: Xayah wore Ngộ Không's). */
const notEmblem = (itemId: string) => !/_Emblem/i.test(itemId);

/** Places a list of unit specs neatly onto a 4x7 grid according to attack range. */
function autoPositionStageUnits(specs: Array<{ champId: string; stars: 1 | 2 | 3; items: string[] }>): BoardUnit[] {
  const tankCols = [3, 2, 4, 1, 5, 0, 6];
  const midCols = [1, 5, 2, 4, 3, 0, 6];
  const backCols = [6, 0, 5, 1, 4, 2, 3];
  let tIdx = 0;
  let mIdx = 0;
  let bIdx = 0;
  const used = new Set<string>();
  const placed: BoardUnit[] = [];

  for (const sp of specs) {
    const ch = champById.get(sp.champId);
    if (!ch) continue;
    const range = ch.stats.range;
    let row = 0;
    let col = 3;

    if (range >= 3) {
      row = 3;
      col = backCols[bIdx % backCols.length];
      bIdx += 1;
    } else if (range === 2 || ch.role === 'ADFighter' || ch.role === 'APFighter') {
      row = 1;
      col = midCols[mIdx % midCols.length];
      mIdx += 1;
    } else {
      row = 0;
      col = tankCols[tIdx % tankCols.length];
      tIdx += 1;
    }

    while (used.has(`${row}-${col}`)) {
      col = (col + 1) % 7;
    }
    used.add(`${row}-${col}`);
    placed.push({ champId: sp.champId, row, col, stars: sp.stars, items: sp.items });
  }

  return placed;
}

/** Most units on the opener: a level-5 board. */
const OPENER_MAX_UNITS = 5;
/** Fewest units on an opener: a level-4 board. */
const OPENER_MIN_UNITS = 4;

/**
 * Opener (stage 2, level 4–5): the comp's cheapest early units, then its cheap final-board units, never above
 * 3 gold or locked. Items: a unit that holds items in the comp keeps its first one; the carry's first item (never an
 * emblem) goes to the carry when it is on the opener, else to the first unit that is not a tank.
 */
export function buildOpenerBoard(comp: MetaComp): BoardUnit[] {
  const { primaryCarry, primaryTank } = compCoreRoles(comp);
  const ownItems = (champId: string): string[] =>
    (comp.units.find((u) => u.champId === champId)?.items ?? [])
      .map(resolveCanonicalItemId)
      .filter((i) => itemById.has(i));
  const carryItem = ownItems(primaryCarry?.champId ?? '').filter(notEmblem)[0];
  const tankItem = ownItems(primaryTank?.champId ?? '').filter(notEmblem)[0];

  const ids: string[] = [];
  for (const cid of comp.earlyUnits) {
    if (fitsOpener(cid) && !ids.includes(cid)) ids.push(cid);
  }
  const cheapFromFinal = comp.units
    .filter((u) => fitsOpener(u.champId))
    .sort((a, b) => (champById.get(a.champId)?.cost ?? 3) - (champById.get(b.champId)?.cost ?? 3));
  for (const u of cheapFromFinal) {
    if (ids.length >= OPENER_MAX_UNITS) break;
    if (!ids.includes(u.champId)) ids.push(u.champId);
  }
  // Fewer than OPENER_MIN_UNITS cheap units in the comp (a reroll of a locked 1-cost, a board of 4-costs): fill with
  // 1–2 gold units that share the comp's traits, so every comp has an opener (owner 17/12/2026: "khi tạo ra 1 comp
  // thì phải đầy đủ các thông tin"). Most shared traits first, then cheapest.
  if (ids.length < OPENER_MIN_UNITS) {
    const compTraits = new Set(comp.units.flatMap((u) => champById.get(u.champId)?.traits ?? []));
    const shared = (c: { traits: string[] }) => c.traits.filter((t) => compTraits.has(t)).length;
    const fillers = [...champById.values()]
      .filter((c) => c.cost <= 2 && fitsOpener(c.apiName) && !ids.includes(c.apiName) && shared(c) > 0)
      .sort((a, b) => shared(b) - shared(a) || a.cost - b.cost || a.apiName.localeCompare(b.apiName));
    for (const c of fillers) {
      if (ids.length >= OPENER_MIN_UNITS) break;
      ids.push(c.apiName);
    }
  }
  const opener = ids.slice(0, OPENER_MAX_UNITS);

  const isTank = (cid: string) => {
    const ch = champById.get(cid);
    return ch?.role === 'Tank' || (ch?.stats.range ?? 1) === 1;
  };
  const carryHolder = opener.includes(primaryCarry?.champId ?? '')
    ? primaryCarry?.champId
    : opener.find((cid) => !isTank(cid));
  const tankHolder = opener.includes(primaryTank?.champId ?? '') ? primaryTank?.champId : opener.find(isTank);

  return autoPositionStageUnits(
    opener.map((cid) => {
      const own = ownItems(cid).slice(0, 1);
      const items =
        own.length > 0
          ? own
          : cid === carryHolder && carryItem
            ? [carryItem]
            : cid === tankHolder && tankItem
              ? [tankItem]
              : [];
      const cost = champById.get(cid)?.cost ?? 3;
      return { champId: cid, stars: (cost <= 2 ? 2 : 1) as 1 | 2 | 3, items };
    })
  );
}

/** Mid game (stage 3-2, level 6/7): the opener's first units plus the comp's 3/4-cost anchors. */
function buildMidBoard(comp: MetaComp, opener: BoardUnit[]): BoardUnit[] {
  const { primaryCarry, primaryTank } = compCoreRoles(comp);
  const carryItems = primaryCarry?.items.map(resolveCanonicalItemId).filter((i) => itemById.has(i)) ?? [];
  const tankItems = primaryTank?.items.map(resolveCanonicalItemId).filter((i) => itemById.has(i)) ?? [];

  const midIds: string[] = opener.slice(0, 4).map((u) => u.champId);
  const midPool = [...comp.units]
    .filter((u) => (champById.get(u.champId)?.cost ?? 5) <= 4 && fitsMidgame(u.champId))
    .sort((a, b) => (champById.get(a.champId)?.cost ?? 3) - (champById.get(b.champId)?.cost ?? 3));
  for (const u of midPool) {
    if (midIds.length >= 7) break;
    if (!midIds.includes(u.champId)) midIds.push(u.champId);
  }
  if (midIds.length < 6) {
    for (const u of comp.units) {
      if (midIds.length >= 6) break;
      if (!midIds.includes(u.champId) && fitsMidgame(u.champId)) midIds.push(u.champId);
    }
  }

  let carryItemGiven = false;
  let tankItemGiven = false;
  const specs = midIds.slice(0, 7).map((cid) => {
    const ch = champById.get(cid);
    const isCarryMatch = cid === primaryCarry?.champId;
    const isTankMatch = cid === primaryTank?.champId;
    const isTankRole = ch?.role === 'Tank' || (ch?.stats.range ?? 1) === 1;

    let items: string[] = [];
    if ((isCarryMatch || (!isTankRole && !carryItemGiven)) && !carryItemGiven && carryItems.length > 0) {
      // A stand-in holds the carry's items, never its emblem
      items = (isCarryMatch ? carryItems : carryItems.filter(notEmblem)).slice(0, 2);
      carryItemGiven = true;
    } else if ((isTankMatch || (isTankRole && !tankItemGiven)) && !tankItemGiven && tankItems.length > 0) {
      items = (isTankMatch ? tankItems : tankItems.filter(notEmblem)).slice(0, 2);
      tankItemGiven = true;
    }
    return { champId: cid, stars: (ch && ch.cost <= 2 ? 2 : 1) as 1 | 2 | 3, items };
  });
  return autoPositionStageUnits(specs);
}

export function buildThreeStageBoards(comp: MetaComp): { stage2: BoardUnit[]; stage3: BoardUnit[]; final: BoardUnit[] } {
  const stage2 = buildOpenerBoard(comp);
  return { stage2, stage3: buildMidBoard(comp, stage2), final: comp.units };
}

/** The level a reroll comp rolls at ("Slow Roll 6" → 6), or null for other playstyles. */
export function rerollLevelOf(comp: MetaComp): number | null {
  const m = /^Slow Roll (\d+)$/.exec(comp.playstyle);
  return m ? Number(m[1]) : null;
}

/**
 * Board while a reroll comp rolls at its level (owner 16/12/2026, Ngoại Đạo Qiyana "Cấp 6 → 9": "reroll cấp 6 mà
 * ko biết cấp 6 chơi gì ???"), for when too few ranked games end at that level to show real boards. Taken from the
 * comp's own board, on its own hexes with its own items: every 3★ (reroll) unit, then units that hold items, then
 * the cheapest — at most `level` units, nothing locked past that level, no two-slot unit, nothing above 3 gold
 * unless the board would be short.
 */
export function buildRerollBoard(comp: MetaComp, level: number): BoardUnit[] {
  const usable = comp.units.filter((u) => {
    const c = champById.get(u.champId);
    const lock = unlockLevelOf(u.champId);
    return !!c && c.slots !== 2 && (lock === -1 || lock <= level);
  });
  const cost = (u: BoardUnit) => champById.get(u.champId)?.cost ?? 5;
  const byCost = (a: BoardUnit, b: BoardUnit) => cost(a) - cost(b);
  const reroll = usable.filter((u) => u.stars === 3);
  const others = usable.filter((u) => u.stars !== 3);
  const cheap = others.filter((u) => cost(u) <= OPENER_MAX_COST);
  const picked = [
    ...reroll,
    ...cheap.filter((u) => u.items.length > 0).sort((a, b) => b.items.length - a.items.length || byCost(a, b)),
    ...cheap.filter((u) => u.items.length === 0).sort(byCost),
    // Only when the cheap units cannot fill the board
    ...others.filter((u) => cost(u) > OPENER_MAX_COST).sort(byCost),
  ].slice(0, level);
  return picked.map((u) => ({
    ...u,
    // Not 3★ yet at this level unless it is the reroll target; a 4-cost would be a lone copy
    stars: u.stars === 3 ? 3 : ((cost(u) > OPENER_MAX_COST ? 1 : Math.min(u.stars, 2)) as 1 | 2 | 3),
  }));
}
