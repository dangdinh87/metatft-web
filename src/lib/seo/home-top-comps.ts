import { calculateSynergies, champById, itemById, resolveCanonicalItemId } from '../../data/gameData';
import { defaultBoardUnits } from '../../components/comps/comp-default-board';
import { unitsNamedInTitle } from '../../components/comps/comp-lineup';
import type { ActiveTrait, BoardUnit, Champion, MetaComp, TftItem } from '../../types/tft';
import { namedCarryId } from '../clustering/comp-named-carry';
import { holdRollLevel, parseLevelPlan, rollLevelOfPlaystyle } from '../comp-level-plan';
import { isFullBuild } from '../three-slot-items';
import { orderTraits } from '../trait-order';

/**
 * "Đội hình ĐTCL Mùa 19 mạnh nhất": the top comps of the tier list spelled out in words, who is in them, who holds what
 * and how to level. One source for the server HTML (page-seo) and the page (HomeMetaGuide). Vietnamese only.
 *
 * Why (01/01/2027): the home page is the comp list, but on a phone, the version Google ranks, a comp was a name, four
 * numbers and pictures: champion names came up 51 times in its text against 149 on metatft.me and 160 on metatft.gg's
 * list, both on page one for "đội hình ĐTCL mùa 19" / "tft mùa 19" where this site is absent.
 */
export interface TopCompHolder {
  champ: Champion;
  items: Array<{ item: TftItem; count: number }>;
}

export interface TopComp {
  comp: MetaComp;
  /** The board its row in the tier list shows (a reroll comp: level 7–8, not 9), in the same order */
  units: Array<{ unit: BoardUnit; champ: Champion }>;
  /** The traits that make the comp, at most five */
  crests: ActiveTrait[];
  /** The same in words: "4 Ngoại Đạo, 2 Dũng Sĩ" */
  traits: string;
  /** Units with a full build only: a build of one or two items reads as a mistake */
  holders: TopCompHolder[];
  /** "Reroll ở cấp 6, độ khó trung bình. Giữ trên 50 vàng …" */
  plan: string;
}

export const HOME_TOP_COMPS = 12;

/**
 * The lineup of a comp's row, in the row's order (sortUnitsCarryFirst, then splitCoreFlexUnits: the carry, who holds the
 * most, the dearest; units players swap out come last). Those two live in a file the Worker cannot load.
 */
function lineup(comp: MetaComp) {
  const board = defaultBoardUnits(comp);
  const named = unitsNamedInTitle(comp, board);
  const carry = namedCarryId(comp);
  const core = new Set((comp.coreUnits ?? []).map((u) => u.champId));
  const swapped = (id: string) => core.size > 0 && !core.has(id) && !named.has(id);
  return board
    .map((unit) => ({ unit, champ: champById.get(unit.champId) }))
    .filter((u): u is { unit: BoardUnit; champ: Champion } => Boolean(u.champ))
    .sort(
      (a, b) =>
        Number(swapped(a.unit.champId)) - Number(swapped(b.unit.champId)) ||
        Number(b.unit.champId === carry) - Number(a.unit.champId === carry) ||
        b.unit.items.length - a.unit.items.length ||
        b.champ.cost - a.champ.cost
    );
}

function countItems(ids: readonly string[]): TopCompHolder['items'] {
  const out: TopCompHolder['items'] = [];
  for (const id of ids) {
    const item = itemById.get(resolveCanonicalItemId(id));
    if (!item) continue;
    const same = out.find((x) => x.item.apiName === item.apiName);
    if (same) same.count += 1;
    else out.push({ item, count: 1 });
  }
  return out;
}

const DIFFICULTY: Record<MetaComp['difficulty'], string> = { 'Dễ': 'dễ chơi', 'Trung bình': 'độ khó trung bình', 'Khó': 'khó chơi' };

function levelPlan(comp: MetaComp): string {
  const roll = rollLevelOfPlaystyle(comp.playstyle);
  const fast = Number(/^Fast (\d+)$/.exec(comp.playstyle)?.[1]) || null;
  const how = roll
    ? ' Giữ trên 50 vàng, roll tới khi chủ lực lên 3 sao rồi mới lên cấp tiếp.'
    : fast
      ? ` Giữ vàng để lên cấp ${fast} sớm rồi mới roll tìm tướng đắt.`
      : '';
  const steps = holdRollLevel(parseLevelPlan(comp.guide), comp.playstyle);
  // A Fast 9 guide dates its levels up to 8 ("rồi Cấp 9"): the level the comp is named after is still said
  const then = fast && steps.length && steps[steps.length - 1].lv < fast ? `, rồi lên cấp ${fast} khi đủ vàng` : '';
  const when = steps.length ? ` Mốc lên cấp: ${steps.map((s) => `cấp ${s.lv} ở vòng ${s.stage}`).join(', ')}${then}.` : '';
  // The words of the row's badges: "Slow Roll 6" is only the name in the data
  const style = roll ? `Reroll ở cấp ${roll}` : comp.playstyle === 'Standard' ? 'Lối chơi tiêu chuẩn' : comp.playstyle;
  return `${style}, ${DIFFICULTY[comp.difficulty]}.${how}${when}`;
}

export function homeTopComps(ranked: readonly MetaComp[]): TopComp[] {
  // A comp without its lineup has nothing to spell out
  return ranked.filter((c) => (c.units?.length ?? 0) > 0).slice(0, HOME_TOP_COMPS).map((comp) => {
    const units = lineup(comp);
    // A trait only one champion has is always on and says nothing about the comp
    const crests = orderTraits(calculateSynergies(units.map((u) => u.unit)), comp.name)
      .filter((t) => t.style > 0 && !(t.style === 4 && t.count <= 1))
      .slice(0, 5);
    return {
      comp,
      units,
      crests,
      // No-break space: a count must not end a line away from its trait
      traits: crests.map((t) => `${t.count}\u00a0${t.trait.name}`).join(', '),
      holders: units
        .filter(({ unit }) => isFullBuild(unit.items))
        .map(({ unit, champ }) => ({ champ, items: countItems(unit.items) })),
      plan: levelPlan(comp),
    };
  });
}

/** Names of a comp's lineup in the same order, for the one-line list of every comp in the server HTML */
export function lineupNames(comp: MetaComp, nameOf: (c: Champion) => string): string {
  return lineup(comp)
    .map(({ champ }) => nameOf(champ))
    .join(', ');
}
