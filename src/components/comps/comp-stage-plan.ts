/**
 * "Lên cấp" of an open comp's quick start: one column per level with the round, the gold to hold, a few words of advice
 * and the units that matter there. It replaces two blocks that said the same thing twice, the leveling line and the
 * paragraphs of "Cách chơi từng giai đoạn" (owner 01/01/2027, next to metatft.com: "sao mình làm gớm z ?").
 *  - rounds, gold and notes come from the leveling plan (comp-detail-data.ts getLevelSteps);
 *  - the first level opens with the units of the "Đầu game" tab's first board;
 *  - the level the comp rolls at names the units and stars to have (the commit conditions);
 *  - each level past it names who joins there.
 * Bài dị keep their own hand-written steps (offbeat-opening-steps.tsx): here only level, round and gold.
 */
import { calculateSynergies, champById } from '../../data/gameData';
import type { Language } from '../../lib/i18n/LanguageContext';
import { capAdditionsFromLevelBoards, type LevelStepTemplate } from '../../lib/comp-guide-facts';
import { spendLevelOfPlaystyle } from '../../lib/comp-level-plan';
import { orderTraits } from '../../lib/trait-order';
import type { MetaComp } from '../../types/tft';
import { compCommitUnits } from './comp-coaching-lines';
import { getLevelSteps, levelStepTemplate, suggestLv9CapUnits } from './comp-detail-data';
import { compNamedUnits, rollingBoard } from './comp-lineup';
import { buildLevelTabs } from './comp-stage-boards';

export interface PlanUnit {
  champId: string;
  /** Shown with its stars when that is what to have */
  stars?: 1 | 2 | 3;
}

export interface PlanLevel {
  levels: number[];
  /** Round the level is reached ("3-2"); none for a level only the comp's boards reach (10) */
  round?: string;
  gold?: string;
  notes: string[];
  /** Who matters here: the opening board, the units to have before leaving this level, the ones that join at it */
  groups: PlanGroup[];
}

export interface PlanGroup {
  kind: 'open' | 'need' | 'add';
  units: PlanUnit[];
}

/**
 * Who joins at each level. From the board at the level the comp rolls at, one level at a time, when that road leads to
 * the comp's lineup: a Fast 8 comp shown with 9 units never said its 9th comes at level 9 (Cổ Điển Jhin: Smeech), and a
 * reroll at 6 not who its 7th and 8th are. Else only the units past the lineup.
 */
function unitsByLevel(comp: MetaComp, lang: Language): Map<number, PlanUnit[]> {
  const rolling = rollingBoard(comp);
  const road = rolling ? capAdditionsFromLevelBoards(rolling.units, comp.levelBoards, compNamedUnits(comp), 9) : [];
  const onRoad = new Set([...(rolling?.units ?? []), ...road.map((a) => a.champId)]);
  const added = comp.units.every((u) => onRoad.has(u.champId))
    ? road
    : suggestLv9CapUnits(comp, orderTraits(calculateSynergies(comp.units), comp.name), lang).map(({ champ, level }) => ({ champId: champ.apiName, level }));
  const out = new Map<number, PlanUnit[]>();
  for (const { champId, level } of added) if (level) out.set(level, [...(out.get(level) ?? []), { champId }]);
  return new Map([...out].sort((a, b) => a[0] - b[0]));
}

export function buildLevelPlan(comp: MetaComp, lang: Language): PlanLevel[] {
  const steps: LevelStepTemplate[] = [...getLevelSteps(comp)];
  if (steps.length === 0) return [];
  const stageOf = (round: string) => Number(round.split('-')[0]);
  if (!comp.offbeat) {
    // A comp's own plan can stop at its roll level (stage 3 for a reroll at 7): the stages after it come from the usual
    // plan of the playstyle, never one that goes back to a lower level, nor one already past a level the comp reaches later
    const covered = new Set(steps.map((s) => stageOf(s.stage)));
    const own = [...steps];
    const reachedBy = (n: number) => Math.max(0, ...own.filter((s) => stageOf(s.stage) < n).flatMap((s) => s.levels));
    const nextAfter = (n: number) => Math.min(Infinity, ...own.filter((s) => stageOf(s.stage) > n).flatMap((s) => s.levels));
    for (const s of levelStepTemplate(comp.playstyle)) {
      const stage = stageOf(s.stage);
      const top = Math.max(...s.levels);
      if (covered.has(stage) || top < reachedBy(stage) || top > nextAfter(stage)) continue;
      // "Cấp 7–8" after a plan already at 7 is level 8
      const ahead = s.levels.filter((l) => l > reachedBy(stage));
      steps.push({ ...s, levels: ahead.length > 0 ? ahead : [top] });
    }
    steps.sort((a, b) => a.stage.localeCompare(b.stage));
  }

  // One column a level: a reroll that stays at 7 for a whole stage is one column with both of its notes
  const plan: PlanLevel[] = [];
  const said = new Set<string>();
  for (const s of steps) {
    const last = plan[plan.length - 1];
    const same = last?.levels.join() === s.levels.join();
    const column = same ? last : { levels: [...s.levels], round: s.stage, gold: s.gold, notes: [], groups: [] };
    if (!same) plan.push(column);
    if (!comp.offbeat && s.note && !said.has(s.note)) {
      said.add(s.note);
      column.notes.push(s.note);
    }
  }
  if (comp.offbeat) return plan;

  const known = (list: PlanUnit[]) => list.filter((u) => champById.has(u.champId));
  const opener = known((buildLevelTabs(comp).early[0]?.units ?? []).map((u) => ({ champId: u.champId })));
  if (opener.length > 0) plan[0].groups.push({ kind: 'open', units: opener });

  // Named when the rolling starts, not once it is over
  const need = known(compCommitUnits(comp).map((u) => ({ champId: u.champId, stars: u.stars as PlanUnit['stars'] })));
  const spendAt = plan.find((c) => c.levels.includes(spendLevelOfPlaystyle(comp.playstyle))) ?? plan[plan.length - 1];
  if (need.length > 0) spendAt.groups.push({ kind: 'need', units: need });

  for (const [level, added] of unitsByLevel(comp, lang)) {
    const units = known(added);
    if (units.length === 0) continue;
    let column = plan.find((c) => c.levels.includes(level));
    if (!column) plan.push((column = { levels: [level], notes: [], groups: [] }));
    const joined = column.groups.find((g) => g.kind === 'add');
    if (joined) joined.units.push(...units);
    else column.groups.push({ kind: 'add', units });
  }
  return plan.sort((a, b) => a.levels[0] - b.levels[0] || a.levels.length - b.levels.length);
}

/** Every unit the plan names */
export function plannedUnits(comp: MetaComp, lang: Language): string[] {
  return comp.offbeat ? [] : [...new Set(buildLevelPlan(comp, lang).flatMap((c) => c.groups.flatMap((g) => g.units.map((u) => u.champId))))];
}
