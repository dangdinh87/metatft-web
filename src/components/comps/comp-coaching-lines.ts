/**
 * The comp's "Điều kiện chốt bài" and coaching notes, as every surface shows them (tier list row, peek
 * card, drawer, detail page): conditions read off the comp's own board, template lines kept only when they
 * name nothing but the comp's units. See src/lib/comp-commit-conditions.ts for the why (20/12/2026).
 */
import { champById } from '../../data/gameData';
import type { MetaComp } from '../../types/tft';
import {
  commitConditionLines,
  commitConditionUnits,
  compUnitIds,
  notesNamingOnlyCompUnits,
  type CommitLookups,
  type CommitUnit,
} from '../../lib/comp-commit-conditions';

/** Lines the clustering engine / EN fallback write for every comp: they say nothing about this one. */
const GENERIC_WHEN_TO_PLAY = [
  /^Đội hình nổi lên từ/i,
  /^Khởi đầu thuận lợi với mảnh đồ chuẩn/i,
  /^Open with strong components for/i,
  /^Low lobby contention on/i,
  /^Comp found in ranked games/i,
  /^Open with components for/i,
  /^Few players contest/i,
  /^Your augments fit the/i,
  /^Có mảnh trang bị hợp cho chủ lực/i,
];

export function meaningfulWhenToPlay(lines: readonly string[]): string[] {
  return lines.map((l) => l.trim()).filter((l) => l && !GENERIC_WHEN_TO_PLAY.some((re) => re.test(l)));
}

/** "Renata Glasc 3★" / "Xayah 2★": a template condition line, superseded by the board's own */
const STAR_CONDITION_RE = /\s[123]★\s*$/;

function unitNames(): Array<{ id: string; names: string[] }> {
  return [...champById.values()].map((c) => ({ id: c.apiName, names: [c.name, c.nameEn ?? ''].filter(Boolean) }));
}

type Named = Pick<MetaComp, 'units' | 'name' | 'nameEn'>;

function commitLookups(comp: Named, nameOf: (id: string) => string): CommitLookups {
  const title = `${comp.name} ${comp.nameEn ?? ''}`;
  const headlineIds = comp.units
    .map((u) => u.champId)
    .filter((id) => {
      const c = champById.get(id);
      return !!c && (title.includes(c.name) || (!!c.nameEn && title.includes(c.nameEn)));
    });
  return { costOf: (id) => champById.get(id)?.cost ?? 0, nameOf, headlineIds };
}

/** The units, with their stars, to have before committing: what the "Chốt bài khi" lines are written from */
export function compCommitUnits(comp: Named): CommitUnit[] {
  return commitConditionUnits(comp.units, commitLookups(comp, (id) => id));
}

/**
 * @param useEn names in the English fields (every non-vi locale: entity-locale writes its names there)
 */
export function compCoachingLines(
  comp: MetaComp,
  whenToPlay: readonly string[],
  guide: readonly string[],
  useEn: boolean
): { whenToPlay: string[]; guide: string[] } {
  if (!comp.units?.length) return { whenToPlay: [...whenToPlay], guide: [...guide] };
  const nameOf = (id: string) => {
    const c = champById.get(id);
    return c ? (useEn ? c.nameEn || c.name : c.name) : id;
  };
  const conditions = commitConditionLines(comp.units, commitLookups(comp, nameOf));
  const all = unitNames();
  const ids = compUnitIds(comp);
  const keptTemplate = notesNamingOnlyCompUnits(
    meaningfulWhenToPlay(whenToPlay).filter((l) => !STAR_CONDITION_RE.test(l)),
    all,
    ids
  );
  return {
    whenToPlay: [...conditions, ...keptTemplate.filter((l) => !conditions.includes(l))],
    guide: notesNamingOnlyCompUnits(guide, all, ids),
  };
}
