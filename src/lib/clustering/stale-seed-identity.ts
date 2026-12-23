/**
 * A seeded comp whose name no longer describes its boards. 'Encore Ezreal' (23/12/2026) is the most played row of
 * VN2, and none of its repeated boards field Ezreal: players moved the seed's shell to Ahri / Yuumi / Garen
 * (MetaTFT lists it as Jazz Ahri, Fast 8, and the Ezreal reroll apart with 0.2% of boards). The lineup follows the
 * boards (real-board.ts); this drops what the seed still says about the champion that left: the reroll label, the
 * opener and the level plan. The name itself is redone by comp-name-tidy from the comp's real carry.
 */
import { champById } from '../../data/gameData';
import type { MetaComp, PlaystyleTag } from '../../types/tft';
import { FAST9_MIN_SHARE } from './comp-signals';

/** Champion names in the comp's name, and those of them on its board (by name: K/DA Akali and Akali share one) */
function namedChampions(comp: Pick<MetaComp, 'name' | 'units'>): { named: string[]; onBoard: string[] } {
  const label = ` ${comp.name.toLocaleLowerCase('vi')} `;
  const named = [...new Set([...champById.values()].map((c) => c.name))].filter((n) => label.includes(` ${n.toLocaleLowerCase('vi')} `));
  const board = new Set(comp.units.map((u) => champById.get(u.champId)?.name));
  return { named, onBoard: named.filter((n) => board.has(n)) };
}

/** The name has champions and not one of them is on the comp's board */
export function namesOnlyAbsentUnits(comp: Pick<MetaComp, 'name' | 'units'>): boolean {
  const { named, onBoard } = namedChampions(comp);
  return named.length > 0 && onBoard.length === 0;
}

/** Some champion of the name is not on the board ("Cổ Phong Xayah Nunu & Willump" without Nunu): name it again */
export function namesAbsentUnit(comp: Pick<MetaComp, 'name' | 'units'>): boolean {
  const { named, onBoard } = namedChampions(comp);
  return onBoard.length < named.length;
}

const isSlowRoll = (p: string) => /^Slow Roll/.test(p);

export function dropStaleSeedIdentity(comp: MetaComp): MetaComp {
  if (!namesOnlyAbsentUnits(comp)) return comp;
  const onBoard = new Set(comp.units.map((u) => u.champId));
  const rerolls = comp.units.some((u) => u.stars === 3 && (champById.get(u.champId)?.cost ?? 9) <= 3);
  const share9 = (comp.levelBoards ?? []).filter((l) => l.level >= 9).reduce((n, l) => n + l.share, 0) / 100;
  const playstyle: PlaystyleTag =
    isSlowRoll(comp.playstyle) && !rerolls ? (share9 >= FAST9_MIN_SHARE ? 'Fast 9' : 'Fast 8') : comp.playstyle;
  return {
    ...comp,
    playstyle,
    ...(playstyle !== comp.playstyle ? { difficulty: 'Trung bình' as const } : {}),
    tags: comp.tags.map((t) => (t === comp.playstyle ? playstyle : t)),
    earlyUnits: comp.earlyUnits.filter((id) => onBoard.has(id)),
    // The plan and item lines were written for the seed: an empty guide falls back to the playstyle's plan
    guide: [],
  };
}
